/**
 * NYDC 2.0 Public Relations Department Portal — Pure Data, Outreach CRM & RBAC Helpers
 * Zero DOM or CDN dependencies so it runs identically in browser and Vitest.
 */
import { FALLBACK_ADMIN_EMAILS, normalizeEmail, normalizeEmailList } from './workspace-data.js';
import { getTodayIso } from './workspace-tasks-data.js';

export const PR_CATEGORIES = ['school', 'sponsor', 'media', 'speaker', 'delegation', 'other'];

export const PR_CATEGORY_LABELS = {
  school: 'School / College',
  sponsor: 'Sponsor / Brand',
  media: 'Media Partner',
  speaker: 'Speaker / Guest',
  delegation: 'Delegation',
  other: 'Other'
};

export const PR_STAGES = ['lead', 'contacted', 'followup', 'confirmed', 'declined'];

export const PR_STAGE_LABELS = {
  lead: 'Lead',
  contacted: 'Contacted',
  followup: 'Follow-up',
  confirmed: 'Confirmed',
  declined: 'Declined'
};

export const PR_PRIORITIES = ['low', 'normal', 'high', 'urgent'];

export const PR_PRIORITY_LABELS = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent'
};

export const PR_ROLE_LABELS = {
  founder: 'Founder',
  admin: 'Admin',
  core: 'Core Member',
  pr_head: 'PR Head',
  pr_member: 'PR Member'
};

export function normalizePrConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const founderEmails = normalizeEmailList(src.founderEmails);
  const headEmails = normalizeEmailList(src.headEmails);
  const membersMap = new Map();

  if (Array.isArray(src.members)) {
    for (const m of src.members) {
      const email = normalizeEmail(typeof m === 'string' ? m : m?.email);
      if (!email) continue;
      const name = typeof m === 'object' && m?.name ? String(m.name).trim() : '';
      membersMap.set(email, { email, name });
    }
  }
  for (const list of [src.memberEmails, src.emails]) {
    for (const email of normalizeEmailList(list)) {
      if (!membersMap.has(email)) {
        membersMap.set(email, { email, name: '' });
      }
    }
  }

  const members = Array.from(membersMap.values());
  return {
    founderEmails,
    headEmails,
    memberEmails: members.map((m) => m.email),
    members
  };
}

/**
 * Resolves PR portal access from settings/pr, settings/workspace, and settings/admins.
 * Founders, Admins, Core Members, and PR Heads get full editor + team-management access.
 * PR Team Members can view leads and update stage/notes/follow-up on leads assigned to them.
 */
export function resolvePrAccess(
  email,
  prDoc,
  workspaceDoc,
  adminDoc,
  fallbackAdmin = FALLBACK_ADMIN_EMAILS
) {
  const cleanEmail = normalizeEmail(email);
  const denied = {
    authorized: false,
    role: null,
    roleLabel: '',
    displayName: '',
    email: cleanEmail,
    isEditor: false,
    canManageAccess: false
  };
  if (!cleanEmail) return denied;

  const prCfg = normalizePrConfig(prDoc);
  const adminEmails = normalizeEmailList(adminDoc?.emails);
  const fallbackList = Array.isArray(fallbackAdmin)
    ? normalizeEmailList(fallbackAdmin)
    : normalizeEmailList([fallbackAdmin]);
  const wsMembers = Array.isArray(workspaceDoc?.members) ? workspaceDoc.members : [];
  const wsMember = wsMembers.find((m) => normalizeEmail(m?.email) === cleanEmail);
  const prMember = prCfg.members.find((m) => m.email === cleanEmail);

  if (wsMember && String(wsMember.status || 'active').toLowerCase() === 'inactive') {
    return denied;
  }

  const displayName = prMember?.name || String(wsMember?.name || '').trim();
  const wsFounders = normalizeEmailList(workspaceDoc?.founderEmails);
  const wsCore = normalizeEmailList(workspaceDoc?.coreEmails);
  const wsDepts = Array.isArray(wsMember?.deptIds) ? wsMember.deptIds.map((d) => String(d).toLowerCase()) : [];

  if (prCfg.founderEmails.includes(cleanEmail) || wsFounders.includes(cleanEmail) || wsMember?.role === 'founder') {
    return {
      authorized: true,
      role: 'founder',
      roleLabel: PR_ROLE_LABELS.founder,
      displayName: displayName || 'Founder',
      email: cleanEmail,
      isEditor: true,
      canManageAccess: true
    };
  }

  if (adminEmails.includes(cleanEmail) || fallbackList.includes(cleanEmail) || wsMember?.role === 'admin') {
    return {
      authorized: true,
      role: 'admin',
      roleLabel: PR_ROLE_LABELS.admin,
      displayName: displayName || 'Admin',
      email: cleanEmail,
      isEditor: true,
      canManageAccess: true
    };
  }

  if (wsCore.includes(cleanEmail) || wsMember?.role === 'core') {
    return {
      authorized: true,
      role: 'core',
      roleLabel: PR_ROLE_LABELS.core,
      displayName: displayName || cleanEmail,
      email: cleanEmail,
      isEditor: true,
      canManageAccess: false
    };
  }

  if (prCfg.headEmails.includes(cleanEmail) || (wsMember?.role === 'dept_head' && wsDepts.includes('pr'))) {
    return {
      authorized: true,
      role: 'pr_head',
      roleLabel: PR_ROLE_LABELS.pr_head,
      displayName: displayName || 'PR Head',
      email: cleanEmail,
      isEditor: true,
      canManageAccess: true
    };
  }

  if (prCfg.memberEmails.includes(cleanEmail) || (wsMember && wsDepts.includes('pr'))) {
    return {
      authorized: true,
      role: 'pr_member',
      roleLabel: PR_ROLE_LABELS.pr_member,
      displayName: displayName || cleanEmail,
      email: cleanEmail,
      isEditor: false,
      canManageAccess: false
    };
  }

  return denied;
}

export function generateLeadId() {
  return `pr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function normalizeLeadRecord(raw, idFallback = '') {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || idFallback || '').trim();
  if (!id) return null;

  const rawCat = String(raw.category || 'school').trim().toLowerCase();
  const category = PR_CATEGORIES.includes(rawCat) ? rawCat : 'other';

  const rawStage = String(raw.stage || 'lead').trim().toLowerCase();
  const stage = PR_STAGES.includes(rawStage) ? rawStage : 'lead';

  const rawPriority = String(raw.priority || 'normal').trim().toLowerCase();
  const priority = PR_PRIORITIES.includes(rawPriority) ? rawPriority : 'normal';

  return {
    id,
    orgName: String(raw.orgName || '').trim(),
    category,
    stage,
    priority,
    contactName: String(raw.contactName || '').trim(),
    contactEmail: normalizeEmail(raw.contactEmail),
    contactPhone: String(raw.contactPhone || '').trim(),
    assignedEmail: normalizeEmail(raw.assignedEmail),
    assignedName: String(raw.assignedName || '').trim(),
    followUpDate: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.followUpDate || '')) ? String(raw.followUpDate) : '',
    valueNote: String(raw.valueNote || '').trim(),
    notes: String(raw.notes || '').trim(),
    createdBy: normalizeEmail(raw.createdBy),
    createdAt: String(raw.createdAt || ''),
    updatedAt: String(raw.updatedAt || ''),
    updatedBy: normalizeEmail(raw.updatedBy)
  };
}

export function isLeadAssignedToUser(lead, access) {
  if (!lead || !access || !access.authorized) return false;
  if (lead.assignedEmail && lead.assignedEmail === normalizeEmail(access.email)) return true;
  const name = String(access.displayName || '').trim().toLowerCase();
  return Boolean(name) && Boolean(lead.assignedName) && lead.assignedName.toLowerCase() === name;
}

export function canEditLeadStatus(access, lead) {
  if (!access || !access.authorized || !lead) return false;
  if (access.isEditor) return true;
  return isLeadAssignedToUser(lead, access);
}

export function isFollowUpOverdue(lead, todayIso = getTodayIso()) {
  if (!lead || !lead.followUpDate) return false;
  if (lead.stage === 'confirmed' || lead.stage === 'declined') return false;
  return lead.followUpDate < todayIso;
}

export function sortLeads(leads = [], todayIso = getTodayIso()) {
  const stageOrder = { followup: 0, contacted: 1, lead: 2, confirmed: 3, declined: 4 };
  const prioWeight = { urgent: 4, high: 3, normal: 2, low: 1 };
  return [...leads].sort((a, b) => {
    const aOver = isFollowUpOverdue(a, todayIso) ? 0 : 1;
    const bOver = isFollowUpOverdue(b, todayIso) ? 0 : 1;
    if (aOver !== bOver) return aOver - bOver;

    if (stageOrder[a.stage] !== stageOrder[b.stage]) {
      return stageOrder[a.stage] - stageOrder[b.stage];
    }

    if (a.followUpDate && b.followUpDate && a.followUpDate !== b.followUpDate) {
      return a.followUpDate.localeCompare(b.followUpDate);
    }

    return (prioWeight[b.priority] || 0) - (prioWeight[a.priority] || 0);
  });
}

export function computePrStats(leads = [], todayIso = getTodayIso()) {
  const stats = {
    total: 0,
    active: 0,
    confirmed: 0,
    overdueFollowUps: 0,
    declined: 0,
    byStage: { lead: 0, contacted: 0, followup: 0, confirmed: 0, declined: 0 },
    byCategory: {}
  };
  for (const l of leads) {
    stats.total += 1;
    stats.byStage[l.stage] = (stats.byStage[l.stage] || 0) + 1;
    stats.byCategory[l.category] = (stats.byCategory[l.category] || 0) + 1;
    if (l.stage === 'confirmed') stats.confirmed += 1;
    else if (l.stage === 'declined') stats.declined += 1;
    else stats.active += 1;
    if (isFollowUpOverdue(l, todayIso)) stats.overdueFollowUps += 1;
  }
  stats.conversionPct = stats.total > 0 ? Math.round((stats.confirmed / stats.total) * 100) : 0;
  return stats;
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) return '"' + str.replace(/"/g, '""') + '"';
  return str;
}

export function leadsToCsv(leads = []) {
  const headers = [
    'Organization',
    'Category',
    'Stage',
    'Priority',
    'Contact Name',
    'Contact Email',
    'Contact Phone',
    'Assigned To',
    'Follow-up Date',
    'Est. Value / Delegates',
    'Notes'
  ];
  const rows = [headers.map(escapeCsvCell).join(',')];
  for (const l of sortLeads(leads)) {
    rows.push(
      [
        l.orgName,
        PR_CATEGORY_LABELS[l.category] || l.category,
        PR_STAGE_LABELS[l.stage] || l.stage,
        PR_PRIORITY_LABELS[l.priority] || l.priority,
        l.contactName,
        l.contactEmail,
        l.contactPhone,
        l.assignedName || l.assignedEmail || 'Unassigned',
        l.followUpDate,
        l.valueNote,
        l.notes
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}
