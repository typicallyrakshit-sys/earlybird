/**
 * NYDC 2.0 Unified Workspace — Pure Data, Org Structure & RBAC Helpers
 * Zero DOM or CDN dependencies so it runs identically in browser and Vitest.
 */

export const FALLBACK_ADMIN_EMAIL = 'dhamindhankher2010@gmail.com';
export const FALLBACK_ADMIN_EMAILS = [
  'dhamindhankher2010@gmail.com',
  'typicallyrakshit@gmail.com'
];

export const DEFAULT_DEPARTMENTS = [
  {
    id: 'core',
    name: 'Executive Leadership & Core',
    shortName: 'Core',
    icon: '🏛️',
    accent: '#e5152f',
    description: 'Founders, chief advisors, and strategic directors steering NYDC 2.0.'
  },
  {
    id: 'it',
    name: 'IT & Tech',
    shortName: 'IT',
    icon: '💻',
    accent: '#38bdf8',
    description: 'Platform engineering, dashboards, web systems, and live meeting tech.'
  },
  {
    id: 'hr',
    name: 'Human Resources',
    shortName: 'HR',
    icon: '👥',
    accent: '#a78bfa',
    description: 'Recruitment, team culture, campus ambassadors, and member operations.'
  },
  {
    id: 'sm',
    name: 'Social Media & Content',
    shortName: 'Social Media',
    icon: '🎨',
    accent: '#f59e0b',
    description: 'Reels, posts, stories, design identity, and the NYDC 2.0 content calendar.'
  },
  {
    id: 'pr',
    name: 'Public Relations',
    shortName: 'PR',
    icon: '📢',
    accent: '#22c55e',
    description: 'Outreach, educational institutions, media partners, and delegations.'
  }
];

export const ROLE_RANK = {
  founder: 5,
  admin: 4,
  core: 3,
  dept_head: 2,
  member: 1
};

export const ROLE_LABELS = {
  founder: 'Founder',
  admin: 'Admin',
  core: 'Core Member',
  dept_head: 'Dept. Head',
  member: 'Team Member'
};

export const ASSIGNABLE_ROLES = ['founder', 'admin', 'core', 'dept_head', 'member'];

export const MEMBER_STATUSES = ['active', 'inactive'];

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function normalizeEmailList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const email = normalizeEmail(typeof item === 'string' ? item : item?.email);
    if (email && !seen.has(email)) {
      seen.add(email);
      out.push(email);
    }
  }
  return out;
}

export function slugifyDeptId(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
}

export function normalizeDeptIdList(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const id = slugifyDeptId(raw);
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function normalizeDepartments(rawDepartments) {
  const byId = new Map();
  for (const dept of DEFAULT_DEPARTMENTS) {
    byId.set(dept.id, { ...dept, isDefault: true });
  }
  if (Array.isArray(rawDepartments)) {
    for (const raw of rawDepartments) {
      if (!raw || typeof raw !== 'object') continue;
      const id = slugifyDeptId(raw.id || raw.name);
      if (!id) continue;
      const existing = byId.get(id);
      byId.set(id, {
        id,
        name: String(raw.name || existing?.name || id).trim(),
        shortName: String(raw.shortName || raw.name || existing?.shortName || id).trim(),
        icon: String(raw.icon || existing?.icon || '🧩').trim(),
        accent: /^#[0-9a-fA-F]{6}$/.test(String(raw.accent || '').trim())
          ? String(raw.accent).trim()
          : existing?.accent || '#e5152f',
        description: String(raw.description || existing?.description || '').trim(),
        isDefault: Boolean(existing?.isDefault)
      });
    }
  }
  return Array.from(byId.values());
}

export function normalizeMemberRecord(raw) {
  if (!raw) return null;
  const email = normalizeEmail(typeof raw === 'string' ? raw : raw.email);
  if (!email) return null;

  const rawRole = typeof raw === 'object' ? String(raw.role || '').trim().toLowerCase() : 'member';
  const role = ROLE_RANK[rawRole] ? rawRole : 'member';
  const rawStatus = typeof raw === 'object' ? String(raw.status || 'active').trim().toLowerCase() : 'active';
  const status = MEMBER_STATUSES.includes(rawStatus) ? rawStatus : 'active';
  const deptIds = typeof raw === 'object' ? normalizeDeptIdList(raw.deptIds || (raw.deptId ? [raw.deptId] : [])) : [];

  return {
    email,
    name: typeof raw === 'object' && raw.name ? String(raw.name).trim() : '',
    role,
    title: typeof raw === 'object' && raw.title ? String(raw.title).trim() : '',
    deptIds: role === 'core' && deptIds.length === 0 ? ['core'] : deptIds,
    status,
    addedAt: typeof raw === 'object' && raw.addedAt ? String(raw.addedAt) : ''
  };
}

export function normalizeWorkspaceConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const departments = normalizeDepartments(src.departments);
  const founderEmails = normalizeEmailList(src.founderEmails);
  const coreEmails = normalizeEmailList(src.coreEmails);

  const membersMap = new Map();
  if (Array.isArray(src.members)) {
    for (const item of src.members) {
      const normalized = normalizeMemberRecord(item);
      if (normalized) membersMap.set(normalized.email, normalized);
    }
  }

  for (const email of founderEmails) {
    const existing = membersMap.get(email);
    if (!existing) {
      membersMap.set(email, {
        email,
        name: '',
        role: 'founder',
        title: 'Founder',
        deptIds: ['core'],
        status: 'active',
        addedAt: ''
      });
    } else if (existing.role !== 'founder') {
      membersMap.set(email, { ...existing, role: 'founder' });
    }
  }

  for (const email of coreEmails) {
    const existing = membersMap.get(email);
    if (!existing) {
      membersMap.set(email, {
        email,
        name: '',
        role: 'core',
        title: 'Core Member',
        deptIds: ['core'],
        status: 'active',
        addedAt: ''
      });
    } else if (ROLE_RANK[existing.role] < ROLE_RANK.core) {
      membersMap.set(email, { ...existing, role: 'core' });
    }
  }

  return {
    departments,
    founderEmails,
    coreEmails,
    members: Array.from(membersMap.values()).sort((a, b) => {
      const rankDiff = (ROLE_RANK[b.role] || 0) - (ROLE_RANK[a.role] || 0);
      if (rankDiff !== 0) return rankDiff;
      return (a.name || a.email).localeCompare(b.name || b.email);
    })
  };
}

/**
 * Merges workspace members with legacy settings/social_media and settings/admins
 * so existing NYDC staff appear seamlessly in the roster without manual re-entry.
 */
export function buildMergedRoster(workspaceDoc, adminDoc, socialDoc) {
  const config = normalizeWorkspaceConfig(workspaceDoc);
  const byEmail = new Map(config.members.map((m) => [m.email, { ...m }]));

  const socialFounders = normalizeEmailList(socialDoc?.founderEmails);
  for (const email of socialFounders) {
    const existing = byEmail.get(email);
    if (!existing) {
      byEmail.set(email, {
        email,
        name: '',
        role: 'founder',
        title: 'Founder',
        deptIds: ['core'],
        status: 'active',
        addedAt: '',
        source: 'social_media'
      });
    } else if (existing.role !== 'founder') {
      byEmail.set(email, { ...existing, role: 'founder' });
    }
  }

  const adminEmails = normalizeEmailList(adminDoc?.emails);
  for (const email of adminEmails) {
    const existing = byEmail.get(email);
    if (!existing) {
      byEmail.set(email, {
        email,
        name: '',
        role: 'admin',
        title: 'Site Admin',
        deptIds: ['it'],
        status: 'active',
        addedAt: '',
        source: 'admins'
      });
    } else if (ROLE_RANK[existing.role] < ROLE_RANK.admin) {
      byEmail.set(email, { ...existing, role: 'admin' });
    }
  }

  const socialMembersByEmail = new Map();
  if (Array.isArray(socialDoc?.members)) {
    for (const m of socialDoc.members) {
      const email = normalizeEmail(typeof m === 'string' ? m : m?.email);
      if (email) {
        socialMembersByEmail.set(email, typeof m === 'object' && m?.name ? String(m.name).trim() : '');
      }
    }
  }

  for (const email of normalizeEmailList(socialDoc?.headEmails)) {
    const existing = byEmail.get(email);
    const smName = socialMembersByEmail.get(email) || '';
    if (!existing) {
      byEmail.set(email, {
        email,
        name: smName,
        role: 'dept_head',
        title: 'SM Dept. Head',
        deptIds: ['sm'],
        status: 'active',
        addedAt: '',
        source: 'social_media'
      });
    } else {
      const nextDepts = normalizeDeptIdList([...existing.deptIds, 'sm']);
      const nextRole = ROLE_RANK[existing.role] < ROLE_RANK.dept_head ? 'dept_head' : existing.role;
      byEmail.set(email, {
        ...existing,
        name: existing.name || smName,
        role: nextRole,
        deptIds: nextDepts
      });
    }
  }

  for (const email of normalizeEmailList([...(socialDoc?.memberEmails || []), ...socialMembersByEmail.keys()])) {
    const existing = byEmail.get(email);
    const smName = socialMembersByEmail.get(email) || '';
    if (!existing) {
      byEmail.set(email, {
        email,
        name: smName,
        role: 'member',
        title: 'Social Media Member',
        deptIds: ['sm'],
        status: 'active',
        addedAt: '',
        source: 'social_media'
      });
    } else if (!existing.deptIds.includes('sm') && existing.source === 'social_media') {
      byEmail.set(email, {
        ...existing,
        name: existing.name || smName,
        deptIds: normalizeDeptIdList([...existing.deptIds, 'sm'])
      });
    }
  }

  return Array.from(byEmail.values()).sort((a, b) => {
    const rankDiff = (ROLE_RANK[b.role] || 0) - (ROLE_RANK[a.role] || 0);
    if (rankDiff !== 0) return rankDiff;
    return (a.name || a.email).localeCompare(b.name || b.email);
  });
}

function buildCapabilities(role, deptIds, isAuthorized) {
  if (!isAuthorized || !role) {
    return {
      canSuperviseAll: false,
      canManageAllAccess: false,
      canManageDepartments: false,
      canAssignTasks: false,
      canScheduleMeetings: false,
      manageableDeptIds: []
    };
  }
  const isExec = role === 'founder' || role === 'admin';
  const isCore = role === 'core';
  const isHead = role === 'dept_head';

  return {
    canSuperviseAll: isExec || isCore,
    canManageAllAccess: isExec,
    canManageDepartments: isExec || isCore,
    canAssignTasks: isExec || isCore || isHead,
    canScheduleMeetings: isExec || isCore || isHead,
    manageableDeptIds: isExec || isCore ? ['*'] : isHead ? [...deptIds] : []
  };
}

/**
 * Resolves a signed-in user's workspace access strictly from Firestore settings docs.
 * Bridges legacy settings/admins and settings/social_media so nobody loses access.
 */
export function resolveWorkspaceAccess(
  email,
  workspaceDoc,
  adminDoc,
  socialDoc,
  fallbackAdmin = FALLBACK_ADMIN_EMAILS
) {
  const cleanEmail = normalizeEmail(email);
  const denied = {
    authorized: false,
    role: null,
    roleLabel: '',
    displayName: '',
    title: '',
    email: cleanEmail,
    deptIds: [],
    status: 'inactive',
    ...buildCapabilities(null, [], false)
  };
  if (!cleanEmail) return denied;

  const config = normalizeWorkspaceConfig(workspaceDoc);
  const adminEmails = normalizeEmailList(adminDoc?.emails);
  const socialFounders = normalizeEmailList(socialDoc?.founderEmails);
  const socialHeads = normalizeEmailList(socialDoc?.headEmails);
  const socialMembers = Array.isArray(socialDoc?.members)
    ? socialDoc.members.map((m) =>
        typeof m === 'string'
          ? { email: normalizeEmail(m), name: '' }
          : { email: normalizeEmail(m?.email), name: String(m?.name || '').trim() }
      )
    : [];
  const socialMemberRecord = socialMembers.find((m) => m.email === cleanEmail);
  const socialMemberEmails = normalizeEmailList([
    ...(socialDoc?.memberEmails || []),
    ...socialMembers.map((m) => m.email)
  ]);
  const fallbackList = Array.isArray(fallbackAdmin)
    ? normalizeEmailList(fallbackAdmin)
    : normalizeEmailList([fallbackAdmin]);

  const memberRecord = config.members.find((m) => m.email === cleanEmail);
  if (memberRecord && memberRecord.status === 'inactive' && !fallbackList.includes(cleanEmail)) {
    return denied;
  }

  let role = null;
  let deptIds = memberRecord ? [...memberRecord.deptIds] : [];
  let displayName = memberRecord?.name || socialMemberRecord?.name || '';
  let title = memberRecord?.title || '';

  if (config.founderEmails.includes(cleanEmail) || socialFounders.includes(cleanEmail) || memberRecord?.role === 'founder') {
    role = 'founder';
    if (!deptIds.includes('core')) deptIds = normalizeDeptIdList(['core', ...deptIds]);
    if (!displayName) displayName = 'Founder';
    if (!title) title = 'Founder & CEO';
  } else if (
    adminEmails.includes(cleanEmail) ||
    fallbackList.includes(cleanEmail) ||
    memberRecord?.role === 'admin'
  ) {
    role = 'admin';
    if (deptIds.length === 0) deptIds = ['it'];
    if (!displayName) displayName = 'Admin';
    if (!title) title = 'Platform Admin';
  } else if (config.coreEmails.includes(cleanEmail) || memberRecord?.role === 'core') {
    role = 'core';
    if (!deptIds.includes('core')) deptIds = normalizeDeptIdList(['core', ...deptIds]);
    if (!displayName) displayName = cleanEmail;
    if (!title) title = 'Core Member';
  } else if (memberRecord?.role === 'dept_head' || socialHeads.includes(cleanEmail)) {
    role = 'dept_head';
    if (socialHeads.includes(cleanEmail) && !deptIds.includes('sm')) {
      deptIds = normalizeDeptIdList([...deptIds, 'sm']);
    }
    if (!displayName) displayName = cleanEmail;
    if (!title) title = 'Department Head';
  } else if (memberRecord || socialMemberEmails.includes(cleanEmail)) {
    role = 'member';
    if (socialMemberEmails.includes(cleanEmail) && !deptIds.includes('sm')) {
      deptIds = normalizeDeptIdList([...deptIds, 'sm']);
    }
    if (!displayName) displayName = cleanEmail;
    if (!title) title = 'Team Member';
  }

  if (!role) return denied;

  return {
    authorized: true,
    role,
    roleLabel: ROLE_LABELS[role],
    displayName,
    title,
    email: cleanEmail,
    deptIds,
    status: 'active',
    ...buildCapabilities(role, deptIds, true)
  };
}

export function canManageDepartment(access, deptId) {
  if (!access || !access.authorized) return false;
  if (access.canSuperviseAll) return true;
  if (access.role === 'dept_head') {
    return access.deptIds.includes(slugifyDeptId(deptId));
  }
  return false;
}

/**
 * Checks whether `actor` can create/edit a member with `targetRole` inside `targetDeptIds`.
 * Dept. Heads can only manage `member` accounts within their own department(s).
 * Core Members can manage `dept_head` and `member` accounts across departments.
 * Founder & Admin can assign any role.
 */
export function canActorManageMember(actor, targetRole, targetDeptIds = []) {
  if (!actor || !actor.authorized) return false;
  if (actor.canManageAllAccess) return true;

  const cleanRole = String(targetRole || '').toLowerCase();
  if (!ROLE_RANK[cleanRole]) return false;

  if (actor.role === 'core') {
    return cleanRole === 'dept_head' || cleanRole === 'member';
  }

  if (actor.role === 'dept_head') {
    if (cleanRole !== 'member') return false;
    const normalized = normalizeDeptIdList(targetDeptIds);
    return normalized.length > 0 && normalized.every((id) => actor.deptIds.includes(id));
  }

  return false;
}

export function getAllowedRolesToAssign(actor) {
  if (!actor || !actor.authorized) return [];
  if (actor.canManageAllAccess) return ['founder', 'admin', 'core', 'dept_head', 'member'];
  if (actor.role === 'core') return ['dept_head', 'member'];
  if (actor.role === 'dept_head') return ['member'];
  return [];
}

export function getVisibleDepartments(access, departments = DEFAULT_DEPARTMENTS) {
  if (!access || !access.authorized) return [];
  if (access.canSuperviseAll) return departments;
  return departments.filter((d) => access.deptIds.includes(d.id));
}

export function getVisibleMembers(access, members = []) {
  if (!access || !access.authorized) return [];
  if (access.canSuperviseAll) return members;
  if (access.role === 'dept_head') {
    return members.filter(
      (m) => m.email === access.email || m.deptIds.some((id) => access.deptIds.includes(id))
    );
  }
  return members.filter(
    (m) => m.email === access.email || (m.status !== 'inactive' && m.deptIds.some((id) => access.deptIds.includes(id)))
  );
}

export function getDepartmentMap(departments = DEFAULT_DEPARTMENTS) {
  const map = new Map();
  for (const d of departments) {
    map.set(d.id, d);
  }
  return map;
}

export function getMemberInitials(name, email) {
  const source = String(name || email || '?').trim();
  if (!source) return '?';
  const words = source.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function getQuickPortalLinks(access) {
  if (!access || !access.authorized) return [];
  const links = [];

  if (access.canSuperviseAll || access.deptIds.includes('sm')) {
    links.push({
      id: 'social-media',
      title: 'Social Media Calendar',
      description: 'Dedicated NYDC 2.0 content calendar for reels, posts & stories.',
      href: 'social-media.html',
      accent: '#e5152f',
      badge: 'Calendar'
    });
  }

  if (access.canManageAllAccess) {
    links.push({
      id: 'admin',
      title: 'Admin Dashboard',
      description: 'Delegate registrations, payments, and edition controls.',
      href: 'admin.html',
      accent: '#38bdf8',
      badge: 'Admin'
    });
    links.push({
      id: 'food',
      title: 'Food Portal',
      description: 'Event-day meal coupons, check-ins & food operations.',
      href: 'food.html',
      accent: '#f59e0b',
      badge: 'Ops'
    });
  }

  links.push({
    id: 'team-public',
    title: 'Public Team Page',
    description: 'View how the NYDC organizing team appears on the site.',
    href: 'team.html',
    accent: '#22c55e',
    badge: 'Public'
  });

  return links;
}

export function computeWorkspaceStats(members = [], departments = DEFAULT_DEPARTMENTS) {
  const activeMembers = members.filter((m) => m.status !== 'inactive');
  const headsCount = activeMembers.filter((m) => m.role === 'dept_head').length;
  const execCoreCount = activeMembers.filter((m) => ['founder', 'admin', 'core'].includes(m.role)).length;
  const byDept = {};
  for (const d of departments) {
    byDept[d.id] = 0;
  }
  for (const m of activeMembers) {
    for (const id of m.deptIds || []) {
      byDept[id] = (byDept[id] || 0) + 1;
    }
  }
  return {
    totalMembers: activeMembers.length,
    totalDepartments: departments.length,
    headsCount,
    execCoreCount,
    byDept
  };
}
