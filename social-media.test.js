import { describe, expect, test, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  DEF_DATES,
  HOLIDAYS,
  buildBaseItems,
  mergeItems,
  areDatesInOrder,
  getCountdownText,
  resolveSocialAccess,
  canEditItemStatus,
  parseAssignees,
  getItemAssignees,
  formatAssignees,
  getKnownAssignees,
  itemsToCsv
} from './registration/js/social-calendar-data.js';
import { initSocialMediaApp } from './registration/js/social-media-ui.js';

const socialHtml = fs.readFileSync(path.resolve(__dirname, './registration/html/social-media.html'), 'utf8');
const adminHtml = fs.readFileSync(path.resolve(__dirname, './registration/html/admin.html'), 'utf8');
const robotsTxt = fs.readFileSync(path.resolve(__dirname, './robots.txt'), 'utf8');

function createMockAdapter({ user = null, socialDoc = {}, adminDoc = {}, initialDates = DEF_DATES, initialItems = {} } = {}) {
  let authCallback = null;
  let datesCallback = null;
  let itemsCallback = null;

  const adapter = {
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
      access: resolveSocialAccess(email, socialDoc, adminDoc),
      teamConfig: socialDoc
    })),
    store: {
      subscribeDates: vi.fn((onData) => {
        datesCallback = onData;
        return () => {};
      }),
      subscribeItems: vi.fn((onData) => {
        itemsCallback = onData;
        return () => {};
      }),
      saveDates: vi.fn(async () => {}),
      saveItem: vi.fn(async () => {}),
      saveTeamConfig: vi.fn(async () => {})
    },
    emitAuth: async (u) => {
      if (authCallback) await authCallback(u);
    },
    emitInitialData: () => {
      if (datesCallback) datesCallback(initialDates);
      if (itemsCallback) itemsCallback(initialItems);
    }
  };

  return adapter;
}

describe('NYDC 2.0 Social Media Calendar Data & RBAC', () => {
  test('generates all 40 holidays and expected Dec 2026 to Aug 2027 schedule phases', () => {
    expect(HOLIDAYS).toHaveLength(40);
    const items = buildBaseItems(DEF_DATES);
    expect(items.length).toBeGreaterThan(100);

    const months = new Set(items.map((x) => x.date.slice(0, 7)));
    expect(months.has('2026-12')).toBe(true);
    expect(months.has('2027-01')).toBe(true);
    expect(months.has('2027-07')).toBe(true);
    expect(months.has('2027-08')).toBe(true);

    const christmas = items.find((x) => x.id === 'h-12-25');
    expect(christmas.date).toBe('2026-12-25');
    expect(christmas.type).toBe('Post');
    expect(items.some((x) => x.date.startsWith('2026-12') && x.id.startsWith('dec26-'))).toBe(true);

    const revealLineup = items.find((x) => x.id === 'rv4');
    expect(revealLineup.date).toBe('2027-01-30');
    expect(revealLineup.type).toBe('Reel');

    const majorHoliday = items.find((x) => x.id === 'h-01-26');
    expect(majorHoliday.type).toBe('Post');
    const minorHoliday = items.find((x) => x.id === 'h-01-13');
    expect(minorHoliday.type).toBe('Story');
  });

  test('shifts milestone dates dynamically and validates date order', () => {
    const shifted = { ...DEF_DATES, venue: '2027-04-15' };
    const items = buildBaseItems(shifted);
    expect(items.find((x) => x.id === 'vn6').date).toBe('2027-04-15');
    expect(areDatesInOrder(DEF_DATES)).toBe(true);
    expect(areDatesInOrder({ ...DEF_DATES, reveal: '2027-05-01' })).toBe(false);
  });

  test('merges overrides, adds custom items, and excludes deleted items', () => {
    const saved = {
      rv4: { id: 'rv4', intern: 'Aryan Kumar', status: 'Completed' },
      rv0: { id: 'rv0', deleted: true },
      'c-1': { id: 'c-1', custom: true, date: '2027-01-05', type: 'Reel', title: 'Founder message', intern: 'Saumya Prasad', status: 'Not completed' }
    };
    const merged = mergeItems(DEF_DATES, saved);
    expect(merged.find((x) => x.id === 'rv4').intern).toBe('Aryan Kumar');
    expect(merged.find((x) => x.id === 'rv4').status).toBe('Completed');
    expect(merged.find((x) => x.id === 'rv0')).toBeUndefined();
    expect(merged.find((x) => x.id === 'c-1').title).toBe('Founder message');
  });

  test('formats countdown text and escapes CSV values safely', () => {
    expect(getCountdownText('2027-07-31', Date.parse('2027-07-21T00:00:00Z'))).toBe('10 days to go');
    expect(getCountdownText('2027-07-31', Date.parse('2027-07-31T00:00:00Z'))).toBe('Event is live');
    expect(getCountdownText('2027-07-31', Date.parse('2027-08-05T00:00:00Z'))).toBe('Event complete');

    const csv = itemsToCsv([
      { date: '2027-01-02', type: 'Post', title: 'Hello, "NYDC"', intern: 'Saumya Prasad', status: 'Not completed', notes: 'Line 1\nLine 2', updatedBy: 'head@nydc.com' }
    ]);
    expect(csv).toContain('"Hello, ""NYDC"""');
    expect(csv).toContain('"Line 1\nLine 2"');
  });

  test('enforces strict RBAC hierarchy across founder, SM head, admin, member, and outsider', () => {
    const socialDoc = {
      founderEmails: ['karan@nydc.com'],
      headEmails: ['saumya@nydc.com'],
      members: [
        { email: 'aryan@nydc.com', name: 'Aryan Kumar' },
        { email: 'saumya@nydc.com', name: 'Saumya Prasad' }
      ]
    };
    const adminDoc = { emails: ['it-admin@nydc.com'] };

    const founder = resolveSocialAccess('KARAN@nydc.com', socialDoc, adminDoc);
    expect(founder.authorized).toBe(true);
    expect(founder.role).toBe('founder');
    expect(founder.isEditor).toBe(true);
    expect(founder.canManageAccess).toBe(true);

    // Higher role wins when email is listed in both headEmails and members
    const head = resolveSocialAccess('saumya@nydc.com', socialDoc, adminDoc);
    expect(head.role).toBe('sm_head');
    expect(head.displayName).toBe('Saumya Prasad');
    expect(head.isEditor).toBe(true);

    const admin = resolveSocialAccess('it-admin@nydc.com', socialDoc, adminDoc);
    expect(admin.role).toBe('admin');
    expect(admin.isEditor).toBe(true);

    const member = resolveSocialAccess('aryan@nydc.com', socialDoc, adminDoc);
    expect(member.role).toBe('sm_member');
    expect(member.isEditor).toBe(false);
    expect(member.canManageAccess).toBe(false);

    const outsider = resolveSocialAccess('random@example.com', socialDoc, adminDoc);
    expect(outsider.authorized).toBe(false);

    // Status update permissions
    expect(canEditItemStatus(founder, { intern: 'Aryan Kumar' })).toBe(true);
    expect(canEditItemStatus(head, { intern: '' })).toBe(true);
    expect(canEditItemStatus(member, { intern: 'Aryan Kumar' })).toBe(true);
    expect(canEditItemStatus(member, { intern: 'aryan@nydc.com' })).toBe(true);
    expect(canEditItemStatus(member, { intern: 'Yuvraj Veltoori' })).toBe(false);
    expect(canEditItemStatus(member, { intern: '' })).toBe(false);

    // Multi-member task assignment compatibility
    expect(parseAssignees('Aryan Kumar, Riya Verma, aryan kumar')).toEqual(['Aryan Kumar', 'Riya Verma']);
    expect(getItemAssignees({ assignees: ['Aryan Kumar', 'Riya Verma'], intern: 'Aryan Kumar' })).toEqual(['Aryan Kumar', 'Riya Verma']);
    expect(getItemAssignees({ intern: 'Aryan Kumar, Riya Verma' })).toEqual(['Aryan Kumar', 'Riya Verma']);
    expect(formatAssignees(['Aryan Kumar', 'Riya Verma'])).toBe('Aryan Kumar, Riya Verma');
    expect(canEditItemStatus(member, { assignees: ['Riya Verma', 'Aryan Kumar'] })).toBe(true);
    expect(canEditItemStatus(member, { assignees: ['Riya Verma', 'Yuvraj Veltoori'] })).toBe(false);
    expect(getKnownAssignees([{ assignees: ['Riya Verma', 'Aryan Kumar'] }], null)).toEqual(['Aryan Kumar', 'Riya Verma']);
  });
});

describe('NYDC 2.0 Social Media Portal Page & UI Controller', () => {
  let appInstance = null;

  beforeEach(() => {
    document.documentElement.innerHTML = socialHtml;
  });

  afterEach(() => {
    if (appInstance) appInstance.destroy();
    appInstance = null;
  });

  test('renders semantic assets, noindex metadata, admin link, and robots disallow', () => {
    expect(document.title).toContain('Social Media Portal');
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toContain('noindex');
    const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute('href'));
    expect(links).toContain('../css/registration.css');
    expect(links).toContain('../css/social-media.css');
    expect(document.querySelector('script[src="../js/social-media.js"]')).not.toBeNull();
    expect(adminHtml).toContain('href="social-media.html"');
    expect(robotsTxt).toContain('Disallow: /registration/html/social-media.html');
  });

  test('toggles login password visibility and denies unauthorized accounts', async () => {
    const adapter = createMockAdapter({
      socialDoc: { founderEmails: ['karan@nydc.com'] }
    });
    appInstance = initSocialMediaApp(adapter);

    const pwInput = document.getElementById('sm-password');
    const toggle = document.getElementById('sm-pw-toggle');
    expect(pwInput.type).toBe('password');
    toggle.click();
    expect(pwInput.type).toBe('text');

    await adapter.emitAuth({ email: 'outsider@example.com' });
    expect(adapter.auth.signOut).toHaveBeenCalledTimes(1);
    expect(document.getElementById('login-error').textContent).toContain('Access denied');
    expect(document.getElementById('sm-dashboard').style.display).toBe('none');
  });

  test('enforces read-only schedule & self-assigned status updates for SM team members', async () => {
    const adapter = createMockAdapter({
      socialDoc: {
        headEmails: ['saumya@nydc.com'],
        members: [{ email: 'aryan@nydc.com', name: 'Aryan Kumar' }]
      },
      initialItems: {
        rv4: { id: 'rv4', intern: 'Aryan Kumar', status: 'Not completed', notes: '' },
        'h-01-01': { id: 'h-01-01', intern: 'Yuvraj Veltoori', status: 'Not completed' }
      }
    });
    appInstance = initSocialMediaApp(adapter);

    await adapter.emitAuth({ email: 'aryan@nydc.com' });
    adapter.emitInitialData();

    // Opens on December 2026 by default; switch to January 2027 for rv4 / h-01-01 checks
    expect(document.getElementById('title').textContent).toContain('December 2026');
    const janTab = Array.from(document.querySelectorAll('.sm-month-btn')).find((b) => b.textContent.includes('January 2027'));
    expect(janTab).not.toBeNull();
    janTab.click();

    expect(document.getElementById('sm-dashboard').style.display).toBe('block');
    expect(document.getElementById('role-badge').textContent).toBe('Team Member');
    expect(document.getElementById('manage-team-btn').style.display).toBe('none');
    expect(document.getElementById('dates-mode-pill').style.display).toBe('inline-flex');
    expect(document.getElementById('k-reveal').disabled).toBe(true);
    expect(document.querySelectorAll('.sm-add-btn')).toHaveLength(0);

    // Unassigned / other member's item -> strictly view-only
    document.querySelector('[data-item-id="h-01-01"]').click();
    expect(document.getElementById('eT').disabled).toBe(true);
    expect(document.getElementById('eS').disabled).toBe(true);
    expect(document.getElementById('dlg-save-btn').style.display).toBe('none');
    expect(document.getElementById('dlg-del-btn').style.display).toBe('none');

    // Own assigned item -> status & notes enabled, title/date/assignee locked, delete hidden
    document.querySelector('[data-item-id="rv4"]').click();
    expect(document.getElementById('eT').disabled).toBe(true);
    expect(document.getElementById('eI').disabled).toBe(true);
    expect(document.getElementById('eS').disabled).toBe(false);
    expect(document.getElementById('eN').disabled).toBe(false);
    expect(document.getElementById('dlg-del-btn').style.display).toBe('none');

    document.getElementById('eS').value = 'Completed';
    document.getElementById('eN').value = 'https://drive.google.com/example';
    document.getElementById('dlg-form').dispatchEvent(new Event('submit', { cancelable: true }));

    await vi.waitFor(() => {
      expect(adapter.store.saveItem).toHaveBeenCalledTimes(1);
    });
    const [savedId, savedPayload] = adapter.store.saveItem.mock.calls[0];
    expect(savedId).toBe('rv4');
    expect(savedPayload.status).toBe('Completed');
    expect(savedPayload.notes).toBe('https://drive.google.com/example');
    expect(savedPayload.deleted).toBeUndefined();

    // My Tasks filter narrows grid strictly to Aryan's items
    const allCount = document.querySelectorAll('.sm-item').length;
    document.getElementById('my-tasks-btn').click();
    const myCount = document.querySelectorAll('.sm-item').length;
    expect(myCount).toBe(1);
    expect(myCount).toBeLessThan(allCount);
  });

  test('allows SM Dept. Head / Founder to edit key dates, add/assign/remove items, filter, and manage team access', async () => {
    const adapter = createMockAdapter({
      socialDoc: {
        founderEmails: ['karan@nydc.com'],
        headEmails: ['saumya@nydc.com'],
        members: [{ email: 'aryan@nydc.com', name: 'Aryan Kumar' }]
      }
    });
    appInstance = initSocialMediaApp(adapter);

    await adapter.emitAuth({ email: 'saumya@nydc.com' });
    adapter.emitInitialData();

    const janTab = Array.from(document.querySelectorAll('.sm-month-btn')).find((b) => b.textContent.includes('January 2027'));
    janTab.click();

    expect(document.getElementById('role-badge').textContent).toBe('SM Dept. Head');
    expect(document.getElementById('manage-team-btn').style.display).toBe('inline-flex');
    expect(document.getElementById('k-reveal').disabled).toBe(false);
    expect(document.querySelectorAll('.sm-add-btn').length).toBeGreaterThan(20);

    // Edit key date -> saves and flags out-of-order warning
    const revealInp = document.getElementById('k-reveal');
    revealInp.value = '2027-06-01';
    revealInp.dispatchEvent(new Event('change'));
    expect(adapter.store.saveDates).toHaveBeenCalledWith(expect.objectContaining({ reveal: '2027-06-01' }));
    expect(document.getElementById('warn').textContent).toContain('out of order');

    // Add a custom content item & assign to Aryan
    document.querySelector('.sm-add-btn[aria-label="Add content on 2027-01-05"]').click();
    expect(document.getElementById('dlg-heading').textContent).toBe('Add Content Item');
    document.getElementById('eT').value = 'New Year Promo Reel';
    document.getElementById('eY').value = 'Reel';
    document.getElementById('eI').value = 'Aryan Kumar';
    document.getElementById('eS').value = 'Delayed';
    document.getElementById('dlg-form').dispatchEvent(new Event('submit', { cancelable: true }));

    await vi.waitFor(() => {
      expect(adapter.store.saveItem).toHaveBeenCalledTimes(1);
    });
    const [newId, newPayload] = adapter.store.saveItem.mock.calls[0];
    expect(newPayload.custom).toBe(true);
    expect(newPayload.title).toBe('New Year Promo Reel');
    expect(newPayload.intern).toBe('Aryan Kumar');
    expect(newPayload.status).toBe('Delayed');
    expect(document.querySelector(`[data-item-id="${newId}"]`)).not.toBeNull();

    // Filter by status Delayed + search
    document.getElementById('fs').value = 'Delayed';
    document.getElementById('fs').dispatchEvent(new Event('input'));
    expect(document.querySelectorAll('.sm-item')).toHaveLength(1);

    // Reset filter and open Manage Team modal
    document.getElementById('fs').value = '';
    document.getElementById('fs').dispatchEvent(new Event('input'));

    document.getElementById('manage-team-btn').click();
    document.getElementById('cfg-founders').value = 'karan@nydc.com, cofounder@nydc.com';
    document.getElementById('team-form').dispatchEvent(new Event('submit', { cancelable: true }));

    await vi.waitFor(() => {
      expect(adapter.store.saveTeamConfig).toHaveBeenCalledTimes(1);
    });
    expect(adapter.store.saveTeamConfig.mock.calls[0][0].founderEmails).toEqual([
      'karan@nydc.com',
      'cofounder@nydc.com'
    ]);
  });

  test('creates new Firebase Auth team account with validation and handles existing emails', async () => {
    const adapter = createMockAdapter({
      socialDoc: {
        headEmails: ['saumya@nydc.com'],
        members: [{ email: 'aryan@nydc.com', name: 'Aryan Kumar' }]
      }
    });
    appInstance = initSocialMediaApp(adapter);

    await adapter.emitAuth({ email: 'saumya@nydc.com' });
    adapter.emitInitialData();

    document.getElementById('manage-team-btn').click();

    // Short password rejected client-side
    document.getElementById('new-member-name').value = 'Riya Verma';
    document.getElementById('new-member-email').value = 'riya@nydc.com';
    document.getElementById('new-member-password').value = '123';
    document.getElementById('create-member-btn').click();
    expect(adapter.auth.createMemberAccount).not.toHaveBeenCalled();
    expect(document.getElementById('create-member-status').textContent).toContain('at least 6 characters');

    // Valid new account -> calls createMemberAccount + saves Firestore access list + clears inputs
    document.getElementById('new-member-password').value = 'nydc2027pass';
    document.getElementById('create-member-btn').click();
    await vi.waitFor(() => {
      expect(adapter.auth.createMemberAccount).toHaveBeenCalledWith('riya@nydc.com', 'nydc2027pass');
      expect(adapter.store.saveTeamConfig).toHaveBeenCalledTimes(1);
    });
    expect(adapter.store.saveTeamConfig.mock.calls[0][0].memberEmails).toEqual([
      'aryan@nydc.com',
      'riya@nydc.com'
    ]);
    expect(document.getElementById('new-member-email').value).toBe('');
    expect(document.getElementById('create-member-status').textContent).toContain('Account created');

    // Existing email -> still grants portal access and shows warning notice
    adapter.auth.createMemberAccount.mockResolvedValueOnce({ created: false, alreadyExists: true });
    document.getElementById('new-member-name').value = 'Yuvraj Veltoori';
    document.getElementById('new-member-email').value = 'yuvraj@nydc.com';
    document.getElementById('new-member-password').value = 'nydc2027pass';
    document.getElementById('create-member-btn').click();
    await vi.waitFor(() => {
      expect(adapter.store.saveTeamConfig).toHaveBeenCalledTimes(2);
    });
    expect(document.getElementById('create-member-status').textContent).toContain('already existed');

    // Reset PW button sends reset email
    const resetBtn = document.querySelector('.sm-member-row button');
    resetBtn.click();
    await vi.waitFor(() => {
      expect(adapter.auth.sendPasswordReset).toHaveBeenCalledWith('aryan@nydc.com');
    });
  });

  test('assigns a single task to multiple members via picker pills, Add button, and filters by each', async () => {
    const adapter = createMockAdapter({
      socialDoc: {
        headEmails: ['saumya@nydc.com'],
        members: [
          { email: 'aryan@nydc.com', name: 'Aryan Kumar' },
          { email: 'riya@nydc.com', name: 'Riya Verma' }
        ]
      }
    });
    appInstance = initSocialMediaApp(adapter);

    await adapter.emitAuth({ email: 'saumya@nydc.com' });
    adapter.emitInitialData();

    document.querySelector('.sm-add-btn[aria-label="Add content on 2026-12-18"]').click();
    document.getElementById('eT').value = 'Shared Promo Shoot';
    document.getElementById('eY').value = 'Reel';

    // Select both Aryan and Riya via quick toggle pills
    const pills = Array.from(document.querySelectorAll('.sm-picker-pill'));
    pills.find((p) => p.textContent === 'Aryan Kumar').click();
    pills.find((p) => p.textContent === 'Riya Verma').click();
    expect(document.getElementById('eI-count').textContent).toBe('2 selected');

    // Add a third custom member via input + Add button, then remove via chip ×
    document.getElementById('eI').value = 'Yuvraj Veltoori';
    document.getElementById('eI-add-btn').click();
    expect(document.getElementById('eI-count').textContent).toBe('3 selected');
    document.querySelector('.sm-chip-remove[aria-label="Remove Yuvraj Veltoori"]').click();
    expect(document.getElementById('eI-count').textContent).toBe('2 selected');

    document.getElementById('dlg-form').dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => {
      expect(adapter.store.saveItem).toHaveBeenCalledTimes(1);
    });
    const [, saved] = adapter.store.saveItem.mock.calls[0];
    expect(saved.assignees).toEqual(['Aryan Kumar', 'Riya Verma']);
    expect(saved.intern).toBe('Aryan Kumar, Riya Verma');

    // Filter individually by Riya Verma -> finds the shared task
    const fi = document.getElementById('fi');
    fi.value = 'Riya Verma';
    fi.dispatchEvent(new Event('input'));
    expect(document.querySelectorAll('.sm-item')).toHaveLength(1);
    expect(document.querySelector('.sm-item').textContent).toContain('Aryan Kumar, Riya Verma');
  });
});
