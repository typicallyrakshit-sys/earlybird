/**
 * NYDC 2.0 Social Media Content Calendar — Pure Data, Generator & RBAC Helpers
 * Zero DOM or CDN dependencies so it runs identically in browser and Vitest.
 */

export const DEF_DATES = {
  reveal: '2027-01-30',
  reg: '2027-03-01',
  venue: '2027-04-01',
  event: '2027-07-31'
};

export const KEY_DATE_LABELS = {
  reveal: 'Committees and competitions reveal',
  reg: 'Registrations open',
  venue: 'Venue reveal',
  event: 'Event day 1'
};

export const DEFAULT_TEAM_MEMBERS = [];

export const CONTENT_TYPES = ['Reel', 'Post', 'Story'];
export const STATUS_OPTIONS = ['Not completed', 'Completed', 'Delayed'];

export const ROLE_LABELS = {
  founder: 'Founder',
  sm_head: 'SM Dept. Head',
  admin: 'Admin',
  sm_member: 'Team Member'
};

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const FALLBACK_ADMIN_EMAIL = 'dhamindhankher2010@gmail.com';
export const FALLBACK_ADMIN_EMAILS = [
  'dhamindhankher2010@gmail.com',
  'typicallyrakshit@gmail.com'
];

const HOLIDAY_2026_RAW =
  '12-01 World AIDS Day|12-04 Indian Navy Day|12-10 Human Rights Day|12-22 National Mathematics Day|12-25 Christmas*|12-31 New Year’s Eve*';

const HOLIDAY_RAW =
  '01-01 New Year*|01-12 National Youth Day*|01-13 Lohri|01-15 Makar Sankranti / Pongal|01-24 Day of Education|01-26 Republic Day*|01-30 Martyrs’ Day|02-11 Basant Panchami|02-28 National Science Day|03-06 Maha Shivratri|03-08 Women’s Day*|03-10 Eid-ul-Fitr (tentative)*|03-22 Holika Dahan|03-23 Holi and Shaheed Diwas*|03-26 Good Friday|04-07 Ugadi / Gudi Padwa|04-14 Ambedkar Jayanti*|04-15 Ram Navami|04-19 Mahavir Jayanti|04-22 Earth Day|05-01 Labour Day|05-09 Mother’s Day|05-11 National Technology Day|05-17 Eid-ul-Zuha (tentative)*|05-20 Buddha Purnima|06-05 Environment Day|06-16 Muharram (tentative)|06-20 Father’s Day|06-21 Yoga Day|07-01 Doctors’ Day|07-15 World Youth Skills Day|07-18 Mandela Day|07-26 Kargil Vijay Diwas|08-01 Friendship Day';

export const HOLIDAYS = [
  ...HOLIDAY_2026_RAW.split('|').map((s) => ({
    d: '2026-' + s.slice(0, 5),
    n: s.slice(6).replace('*', ''),
    big: s.endsWith('*')
  })),
  ...HOLIDAY_RAW.split('|').map((s) => ({
    d: '2027-' + s.slice(0, 5),
    n: s.slice(6).replace('*', ''),
    big: s.endsWith('*')
  }))
];

export const dayNumber = (dateStr) => Date.parse(dateStr + 'T00:00:00Z') / 864e5;
export const isoFromDay = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
export const weekdayIndex = (n) => (n + 3) % 7;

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

export function normalizeTeamConfig(raw) {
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
  const memberEmails = members.map((m) => m.email);

  return {
    founderEmails,
    headEmails,
    memberEmails,
    members
  };
}

/**
 * Resolves access & role strictly from Firestore settings docs.
 * Founder, SM Dept. Head, and Admin get full edit & assignment privileges.
 * Social Media team members get view access + status/note updates on their own assigned items.
 */
export function resolveSocialAccess(email, socialDoc, adminDoc, fallbackAdmin = FALLBACK_ADMIN_EMAILS) {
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

  const config = normalizeTeamConfig(socialDoc);
  const adminEmails = normalizeEmailList(adminDoc?.emails);
  const fallbackList = Array.isArray(fallbackAdmin)
    ? normalizeEmailList(fallbackAdmin)
    : normalizeEmailList([fallbackAdmin]);
  const memberRecord = config.members.find((m) => m.email === cleanEmail);
  const displayName = memberRecord?.name || '';

  if (config.founderEmails.includes(cleanEmail)) {
    return {
      authorized: true,
      role: 'founder',
      roleLabel: ROLE_LABELS.founder,
      displayName: displayName || 'Founder',
      email: cleanEmail,
      isEditor: true,
      canManageAccess: true
    };
  }

  if (config.headEmails.includes(cleanEmail)) {
    return {
      authorized: true,
      role: 'sm_head',
      roleLabel: ROLE_LABELS.sm_head,
      displayName: displayName || 'SM Dept. Head',
      email: cleanEmail,
      isEditor: true,
      canManageAccess: true
    };
  }

  if (adminEmails.includes(cleanEmail) || fallbackList.includes(cleanEmail)) {
    return {
      authorized: true,
      role: 'admin',
      roleLabel: ROLE_LABELS.admin,
      displayName: displayName || 'Admin',
      email: cleanEmail,
      isEditor: true,
      canManageAccess: true
    };
  }

  if (config.memberEmails.includes(cleanEmail)) {
    return {
      authorized: true,
      role: 'sm_member',
      roleLabel: ROLE_LABELS.sm_member,
      displayName: displayName || cleanEmail,
      email: cleanEmail,
      isEditor: false,
      canManageAccess: false
    };
  }

  return denied;
}

export function parseAssignees(value) {
  const rawList = Array.isArray(value)
    ? value
    : String(value || '').split(',');
  const seen = new Set();
  const out = [];
  for (const entry of rawList) {
    const clean = String(entry || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function getItemAssignees(item) {
  if (!item) return [];
  if (Array.isArray(item.assignees)) return parseAssignees(item.assignees);
  return parseAssignees(item.intern);
}

export function formatAssignees(value) {
  return parseAssignees(value).join(', ');
}

export function isAssignedToUser(item, access) {
  if (!item || !access || !access.authorized) return false;
  const assignees = getItemAssignees(item);
  if (assignees.length === 0) return false;
  const userName = String(access.displayName || '').trim().toLowerCase();
  const userEmail = normalizeEmail(access.email);
  return assignees.some((entry) => {
    const clean = entry.toLowerCase();
    return clean === userEmail || (Boolean(userName) && clean === userName);
  });
}

export function canEditItemStatus(access, item) {
  if (!access || !access.authorized) return false;
  if (access.isEditor) return true;
  return isAssignedToUser(item, access);
}

export function areDatesInOrder(dates) {
  return Boolean(
    dates &&
    dates.reveal &&
    dates.reg &&
    dates.venue &&
    dates.event &&
    dates.reveal < dates.reg &&
    dates.reg < dates.venue &&
    dates.venue < dates.event
  );
}

export function getCountdownText(eventDateStr, nowMs = Date.now()) {
  const left = dayNumber(eventDateStr) - Math.floor((nowMs + 198e5) / 864e5);
  if (left > 0) return `${left} days to go`;
  if (left > -2) return 'Event is live';
  return 'Event complete';
}

export function formatMonthLabel(monthKey) {
  return new Date(monthKey + '-01T00:00Z').toLocaleString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

/**
 * Generates the baseline NYDC 2.0 content schedule relative to the 4 key milestone dates.
 * Matches the reference calendar rules verbatim.
 */
export function buildBaseItems(dates = DEF_DATES) {
  const safeDates = { ...DEF_DATES, ...dates };
  const list = [];
  const add = (id, d, type, title) =>
    list.push({
      id,
      date: isoFromDay(d),
      type,
      title,
      intern: '',
      status: 'Not completed',
      notes: ''
    });

  const R = dayNumber(safeDates.reveal);
  const G = dayNumber(safeDates.reg);
  const V = dayNumber(safeDates.venue);
  const E = dayNumber(safeDates.event);

  const scheduleWeekly = (ph, s, e, slots, pool) => {
    const poolArr = pool.split('|');
    for (let m = s - weekdayIndex(s), k = 0; m <= e; m += 7, k++) {
      slots.forEach(([o, t], i) => {
        const d = m + o;
        const p = poolArr.filter((x) => x.startsWith('Reel:') === (t === 'Reel'));
        if (d >= s && d <= e && p.length > 0) {
          const idx =
            (k * slots.filter((x) => x[1] === t).length +
              slots.slice(0, i).filter((x) => x[1] === t).length) %
            p.length;
          add(`${ph}-${k}-${i}`, d, t, p[idx]);
        }
      });
    }
  };

  const two = [[1, 'Post'], [5, 'Reel']];
  const three = [[0, 'Post'], [2, 'Reel'], [4, 'Post']];
  const four = [[0, 'Reel'], [1, 'Post'], [3, 'Reel'], [5, 'Post']];

  scheduleWeekly(
    'dec26',
    dayNumber('2026-12-01'),
    dayNumber('2026-12-31'),
    two,
    'NYDC 2.0 is coming: save the season|Reel: NYDC 2.0 pre-launch teaser|Throwback: best moments from NYDC 1.0|Reel: behind the scenes of planning 2.0|Meet the core team behind NYDC 2.0|Reel: what delegates loved about 1.0|Year in review: youth leadership highlights|Reel: countdown to January reveal'
  );
  scheduleWeekly(
    'jan',
    dayNumber('2027-01-01'),
    dayNumber('2027-01-31'),
    two,
    'What is NYDC? story of the founding|Reel: NYDC 1.0 highlights|Delegate voices from 1.0|Reel: behind the scenes with the team|Meet the organising team|Reel: something new is coming|Youth development: why it matters|Reel: 2.0 teaser'
  );
  scheduleWeekly(
    'pre',
    dayNumber('2027-02-01'),
    R - 1,
    two,
    'Teaser carousel|Reel: guess the committees'
  );
  scheduleWeekly(
    'spot',
    Math.max(R + 1, dayNumber('2027-02-01')),
    G - 15,
    two,
    'Committee spotlight|Reel: competition explainer|Agenda deep dive|Reel: which committee are you?'
  );
  scheduleWeekly(
    'surge',
    G - 14,
    Math.min(G + 20, V - 15),
    four,
    'Reel: why attend NYDC 2.0|How to register guide|Reel: past delegate testimonial|Committee spotlight|Reel: competitions in 30 seconds|Perks and prizes carousel|Reel: team takes on MUN terms|Registration FAQ'
  );
  scheduleWeekly(
    'steady',
    Math.max(G + 21, G - 14),
    V - 15,
    three,
    'Registration reminder|Reel: delegate prep tips|Committee spotlight'
  );
  scheduleWeekly(
    'vp',
    V + 1,
    V + 21,
    three,
    'Venue photo carousel|Reel: venue walkthrough|How to reach the venue|Delegate experience at the venue|Reel: team reacts to the venue|Register now: venue confirmed'
  );
  scheduleWeekly(
    'reg',
    V + 22,
    E - 43,
    two,
    'Committee spotlight|Reel: MUN tips|Competition spotlight|Reel: intern diaries|Partner or speaker feature|Reel: a day in the team'
  );
  scheduleWeekly(
    'r3',
    E - 42,
    E - 29,
    three,
    'Background guide update|Reel: how to prepare|Executive board introductions'
  );
  scheduleWeekly(
    'r4',
    E - 28,
    E - 15,
    four,
    'Reel: executive board intro|Itinerary preview|Reel: last call to register|Competition rules recap|Reel: venue set-up plans|Speaker or partner reveal'
  );

  for (let n = 14; n > 0; n--) {
    add(
      `cd-${n}`,
      E - n,
      n % 2 ? 'Post' : 'Reel',
      `${n % 2 ? 'Countdown poster: ' : 'Countdown reel: '}${n}${n > 1 ? ' days' : ' day'} to NYDC`
    );
    if (n <= 7) {
      add(`cds-${n}`, E - n, 'Story', 'Countdown sticker and Q&A');
    }
  }

  const addRelativeSet = (prefix, base, spec) => {
    spec.split('|').forEach((s, i) => {
      const [offset, type, title] = s.split('~');
      add(prefix + i, base + Number(offset), type, title);
    });
  };

  addRelativeSet(
    'rv',
    R,
    '-3~Post~Something drops soon: teaser|-1~Story~Reveal countdown|0~Post~MUN committees reveal carousel|0~Post~Competitions reveal carousel|0~Reel~NYDC 2027 line-up reveal|0~Story~Poll: pick your committee'
  );
  addRelativeSet(
    'rg',
    G,
    '-10~Reel~Registrations are coming|-3~Story~3-day countdown|0~Post~Registrations open poster|0~Reel~Registrations open launch film|0~Story~Registration link sticker|7~Post~Week one highlights'
  );
  addRelativeSet(
    'vn',
    V,
    '-14~Reel~Venue teaser: one cropped detail|-11~Story~Guess the venue poll|-8~Post~Clue carousel|-5~Reel~Clue reel: the route|-3~Story~3-day countdown|-1~Post~Tomorrow, the venue|0~Reel~Venue reveal film|0~Post~Official venue announcement|0~Story~Confirmed, not an April Fool: map link'
  );
  addRelativeSet(
    'ev',
    E,
    '0~Post~It begins: day 1 poster|0~Story~Live coverage, day 1|0~Reel~Day 1 recap|1~Story~Live coverage, day 2|1~Post~Award winners|1~Reel~Closing ceremony|3~Post~Thank you and photo dump|6~Reel~Aftermovie'
  );

  HOLIDAYS.forEach((h) => {
    add('h-' + h.d.slice(5), dayNumber(h.d), h.big ? 'Post' : 'Story', `${h.n} greeting`);
  });

  return list;
}

export function mergeItems(dates, savedMap = {}) {
  const base = buildBaseItems(dates);
  const baseIds = new Set(base.map((x) => x.id));
  const merged = [...base];

  Object.values(savedMap || {}).forEach((s) => {
    if (s && s.id && !baseIds.has(s.id) && s.custom) {
      merged.push({ notes: '', intern: '', status: 'Not completed', ...s });
    }
  });

  return merged
    .map((x) => ({ ...x, ...(savedMap?.[x.id] || {}) }))
    .filter((x) => !x.deleted);
}

export function getKnownAssignees(itemsList = [], teamConfig = null) {
  const names = new Set();
  DEFAULT_TEAM_MEMBERS.forEach((m) => names.add(m.name));
  if (teamConfig && Array.isArray(teamConfig.members)) {
    teamConfig.members.forEach((m) => {
      if (m.name && m.name.trim()) names.add(m.name.trim());
    });
  }
  itemsList.forEach((x) => {
    getItemAssignees(x).forEach((name) => {
      if (name) names.add(name);
    });
  });
  return Array.from(names).sort((a, b) => a.localeCompare(b));
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export function itemsToCsv(itemsList = []) {
  const headers = ['Date', 'Type', 'Title', 'Assigned To', 'Status', 'Notes / Link', 'Updated By'];
  const sorted = [...itemsList].sort((a, b) =>
    a.date === b.date ? a.type.localeCompare(b.type) : a.date.localeCompare(b.date)
  );
  const rows = [headers.map(escapeCsvCell).join(',')];
  for (const item of sorted) {
    const assignedText = formatAssignees(getItemAssignees(item)) || 'Unassigned';
    rows.push(
      [
        item.date,
        item.type,
        item.title,
        assignedText,
        item.status,
        item.notes || '',
        item.updatedBy || ''
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}
