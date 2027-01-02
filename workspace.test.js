import { describe, expect, test, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_DEPARTMENTS,
  normalizeWorkspaceConfig,
  buildMergedRoster,
  resolveWorkspaceAccess,
  canActorManageMember,
  getAllowedRolesToAssign,
  getVisibleDepartments,
  getVisibleMembers,
  getQuickPortalLinks,
  computeWorkspaceStats,
  slugifyDeptId,
  getMemberInitials
} from './registration/js/workspace-data.js';
import { initWorkspaceApp } from './registration/js/workspace-ui.js';

const workspaceHtml = fs.readFileSync(path.resolve(__dirname, './registration/html/workspace.html'), 'utf8');
const adminHtml = fs.readFileSync(path.resolve(__dirname, './registration/html/admin.html'), 'utf8');
const socialHtml = fs.readFileSync(path.resolve(__dirname, './registration/html/social-media.html'), 'utf8');
const robotsTxt = fs.readFileSync(path.resolve(__dirname, './robots.txt'), 'utf8');

function createMockAdapter({
  user = null,
  workspaceDoc = null,
  adminDoc = null,
  socialDoc = null
} = {}) {
  let authCallback = null;
  let workspaceCallback = null;
  let storedWorkspace = workspaceDoc;

  return {
    auth: {
      signIn: vi.fn(async () => ({ user })),
      signOut: vi.fn(async () => {
        if (authCallback) await authCallback(null);
      }),
      onAuthChange: vi.fn((cb) => {
        authCallback = cb;
        return () => {};
      }),
      createMemberAccount: vi.fn(async () => ({ created: true, alreadyExists: false })),
      sendPasswordReset: vi.fn(async () => {})
    },
    resolveAccess: vi.fn(async (email) => ({
      access: resolveWorkspaceAccess(email, storedWorkspace, adminDoc, socialDoc),
      workspaceDoc: storedWorkspace,
      adminDoc,
      socialDoc
    })),
    store: {
      subscribeWorkspaceConfig: vi.fn((onData) => {
        workspaceCallback = onData;
        return () => {};
      }),
      saveWorkspaceConfig: vi.fn(async (payload) => {
        storedWorkspace = payload;
        if (workspaceCallback) workspaceCallback(payload);
      })
    },
    emitAuth: async (u) => {
      if (authCallback) await authCallback(u);
    }
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('NYDC 2.0 Workspace Data & RBAC', () => {
  test('includes the 5 default NYDC departments and merges custom ones cleanly', () => {
    expect(DEFAULT_DEPARTMENTS.map((d) => d.id)).toEqual(['core', 'it', 'hr', 'sm', 'pr']);
    const cfg = normalizeWorkspaceConfig({
      departments: [
        { id: 'sponsors', name: 'Sponsorships', shortName: 'Sponsors', icon: '💼', accent: '#f59e0b', description: 'Partners' }
      ]
    });
    expect(cfg.departments).toHaveLength(6);
    expect(cfg.departments.find((d) => d.id === 'sponsors')?.name).toBe('Sponsorships');
    expect(slugifyDeptId('Logistics & Events!')).toBe('logistics_events');
  });

  test('resolves RBAC hierarchy and bridges legacy admin & social_media docs', () => {
    const wsDoc = {
      founderEmails: ['karan@nydc.com'],
      coreEmails: ['asmit@nydc.com'],
      members: [
        { email: 'anushka@nydc.com', name: 'Anushka', role: 'dept_head', deptIds: ['pr'], status: 'active' },
        { email: 'inactive@nydc.com', name: 'Former', role: 'member', deptIds: ['hr'], status: 'inactive' },
        { email: 'vanee@nydc.com', name: 'Vanee', role: 'member', deptIds: ['hr'], status: 'active' }
      ]
    };
    const adminDoc = { emails: ['rakshit@nydc.com'] };
    const socialDoc = {
      headEmails: ['saumya@nydc.com'],
      members: [{ email: 'aryan@nydc.com', name: 'Aryan Kumar' }]
    };

    expect(resolveWorkspaceAccess('karan@nydc.com', wsDoc, adminDoc, socialDoc)).toMatchObject({
      authorized: true, role: 'founder', canSuperviseAll: true, canManageAllAccess: true, canManageDepartments: true
    });
    expect(resolveWorkspaceAccess('rakshit@nydc.com', wsDoc, adminDoc, socialDoc)).toMatchObject({
      authorized: true, role: 'admin', canSuperviseAll: true, canManageAllAccess: true
    });
    expect(resolveWorkspaceAccess('asmit@nydc.com', wsDoc, adminDoc, socialDoc)).toMatchObject({
      authorized: true, role: 'core', canSuperviseAll: true, canManageAllAccess: false, canManageDepartments: true
    });
    expect(resolveWorkspaceAccess('saumya@nydc.com', wsDoc, adminDoc, socialDoc)).toMatchObject({
      authorized: true, role: 'dept_head', deptIds: ['sm'], canAssignTasks: true, canScheduleMeetings: true
    });
    expect(resolveWorkspaceAccess('aryan@nydc.com', wsDoc, adminDoc, socialDoc)).toMatchObject({
      authorized: true, role: 'member', displayName: 'Aryan Kumar', deptIds: ['sm'], canAssignTasks: false
    });
    expect(resolveWorkspaceAccess('inactive@nydc.com', wsDoc, adminDoc, socialDoc).authorized).toBe(false);
    expect(resolveWorkspaceAccess('stranger@gmail.com', wsDoc, adminDoc, socialDoc).authorized).toBe(false);
  });

  test('enforces actor role management and visibility rules', () => {
    const wsDoc = {
      founderEmails: ['karan@nydc.com'],
      coreEmails: ['core@nydc.com'],
      members: [
        { email: 'hrhead@nydc.com', name: 'HR Head', role: 'dept_head', deptIds: ['hr'], status: 'active' },
        { email: 'hrmem@nydc.com', name: 'HR Mem', role: 'member', deptIds: ['hr'], status: 'active' },
        { email: 'prmem@nydc.com', name: 'PR Mem', role: 'member', deptIds: ['pr'], status: 'active' }
      ]
    };

    const founder = resolveWorkspaceAccess('karan@nydc.com', wsDoc, {}, {});
    const core = resolveWorkspaceAccess('core@nydc.com', wsDoc, {}, {});
    const hrHead = resolveWorkspaceAccess('hrhead@nydc.com', wsDoc, {}, {});
    const hrMem = resolveWorkspaceAccess('hrmem@nydc.com', wsDoc, {}, {});

    expect(canActorManageMember(founder, 'admin', ['it'])).toBe(true);
    expect(canActorManageMember(core, 'dept_head', ['pr'])).toBe(true);
    expect(canActorManageMember(core, 'founder', ['core'])).toBe(false);
    expect(canActorManageMember(hrHead, 'member', ['hr'])).toBe(true);
    expect(canActorManageMember(hrHead, 'member', ['pr'])).toBe(false);
    expect(canActorManageMember(hrHead, 'dept_head', ['hr'])).toBe(false);
    expect(canActorManageMember(hrMem, 'member', ['hr'])).toBe(false);

    expect(getAllowedRolesToAssign(hrHead)).toEqual(['member']);
    expect(getVisibleDepartments(hrHead, DEFAULT_DEPARTMENTS).map((d) => d.id)).toEqual(['hr']);
    const roster = buildMergedRoster(wsDoc, {}, {});
    expect(getVisibleMembers(hrHead, roster).map((m) => m.email)).toEqual(['hrhead@nydc.com', 'hrmem@nydc.com']);
    expect(getVisibleMembers(hrMem, roster).map((m) => m.email)).toEqual(['hrhead@nydc.com', 'hrmem@nydc.com']);
    expect(getQuickPortalLinks(hrHead).map((l) => l.id)).not.toContain('hr');
    expect(getQuickPortalLinks(hrHead).map((l) => l.id)).not.toContain('pr');
    expect(getQuickPortalLinks(hrHead).map((l) => l.id)).not.toContain('admin');
    expect(getQuickPortalLinks(founder).map((l) => l.id)).toContain('social-media');
    expect(computeWorkspaceStats(roster, DEFAULT_DEPARTMENTS).totalMembers).toBe(5);
    expect(getMemberInitials('Aryan Kumar', 'aryan@nydc.com')).toBe('AK');
  });
});

describe('NYDC 2.0 Workspace UI & Integration', () => {
  beforeEach(() => {
    document.open();
    document.write(workspaceHtml);
    document.close();
  });

  test('disallows workspace.html in robots.txt and links it from admin & social-media portals', () => {
    expect(robotsTxt).toContain('Disallow: /registration/html/workspace.html');
    expect(adminHtml).toContain('href="workspace.html"');
    expect(socialHtml).toContain('href="workspace.html"');
  });

  test('denies and signs out unauthorized user', async () => {
    const adapter = createMockAdapter({ workspaceDoc: { members: [] } });
    initWorkspaceApp(adapter);
    await adapter.emitAuth({ email: 'outsider@gmail.com' });
    await flush();

    expect(adapter.auth.signOut).toHaveBeenCalledTimes(1);
    expect(document.getElementById('login-section').style.display).toBe('block');
    expect(document.getElementById('ws-dashboard').style.display).toBe('none');
    expect(document.getElementById('ws-login-error').textContent).toMatch(/access denied/i);
  });

  test('member sees scoped personal workspace without management controls', async () => {
    const adapter = createMockAdapter({
      workspaceDoc: {
        members: [
          { email: 'navya@nydc.com', name: 'Navya Jindal', role: 'member', deptIds: ['hr'], status: 'active' },
          { email: 'pr@nydc.com', name: 'PR Lead', role: 'dept_head', deptIds: ['pr'], status: 'active' }
        ]
      }
    });
    initWorkspaceApp(adapter);
    await adapter.emitAuth({ email: 'navya@nydc.com' });
    await flush();

    expect(document.getElementById('ws-dashboard').style.display).toBe('block');
    expect(document.getElementById('ws-role-badge').textContent).toBe('Team Member');
    expect(document.getElementById('ws-add-member-btn').style.display).toBe('none');
    expect(document.getElementById('ws-add-dept-btn').style.display).toBe('none');
    expect(document.querySelectorAll('#ws-overview-depts .ws-dept-card')).toHaveLength(1);
    expect(document.querySelectorAll('#ws-roster-tbody tr')).toHaveLength(1);
  });

  test('founder can add a department and provision a new member without signing out', async () => {
    const adapter = createMockAdapter({
      workspaceDoc: {
        founderEmails: ['karan@nydc.com'],
        members: [
          { email: 'karan@nydc.com', name: 'Karan Dwivedi', role: 'founder', deptIds: ['core'], status: 'active' }
        ]
      }
    });
    initWorkspaceApp(adapter);
    await adapter.emitAuth({ email: 'karan@nydc.com' });
    await flush();

    expect(document.getElementById('ws-add-member-btn').style.display).toBe('inline-flex');
    expect(document.getElementById('ws-add-dept-btn').style.display).toBe('inline-flex');
    expect(document.querySelectorAll('#ws-overview-depts .ws-dept-card')).toHaveLength(5);

    // Add custom department
    document.getElementById('ws-add-dept-btn').click();
    document.getElementById('d-name').value = 'Sponsorships & Finance';
    document.getElementById('d-short').value = 'Sponsors';
    document.getElementById('d-icon').value = '💼';
    document.getElementById('d-desc').value = 'Brand partnerships and budgets.';
    document.getElementById('dept-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    expect(adapter.store.saveWorkspaceConfig).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('#ws-overview-depts .ws-dept-card')).toHaveLength(6);

    // Provision a member
    document.getElementById('ws-add-member-btn').click();
    document.getElementById('m-name').value = 'Rhea Verma';
    document.getElementById('m-email').value = 'rhea@nydc.com';
    document.getElementById('m-role').value = 'dept_head';
    document.getElementById('m-title').value = 'Sponsorship Head';
    document.getElementById('m-password').value = 'Nydc@2027';
    const sponsorsCb = document.querySelector('#m-depts-grid input[value="sponsors"]');
    expect(sponsorsCb).not.toBeNull();
    sponsorsCb.checked = true;
    document.getElementById('member-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();

    expect(adapter.auth.createMemberAccount).toHaveBeenCalledWith('rhea@nydc.com', 'Nydc@2027');
    expect(adapter.store.saveWorkspaceConfig).toHaveBeenCalledTimes(2);
    expect(document.querySelectorAll('#ws-roster-tbody tr')).toHaveLength(2);
  });
});
