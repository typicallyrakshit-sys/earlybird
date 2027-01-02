/**
 * NYDC 2.0 Unified Workspace — Calendar & Meeting Scheduling Helpers (Phase 3)
 * Zero DOM or CDN dependencies so it runs identically in browser and Vitest.
 */
import { normalizeEmail, normalizeDeptIdList, slugifyDeptId } from './workspace-data.js';
import { getTodayIso } from './workspace-tasks-data.js';

export const MEETING_SCOPES = ['all', 'department', 'custom'];

export const MEETING_SCOPE_LABELS = {
  all: 'Entire NYDC',
  department: 'Department',
  custom: 'Selected Members'
};

export const CALENDAR_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const KEY_MILESTONE_LABELS = {
  reveal: 'Committees & competitions reveal',
  reg: 'Registrations open',
  venue: 'Venue reveal',
  event: 'Event day 1'
};

const IST_OFFSET_MS = 198e5; // +05:30

export function generateMeetingId() {
  return `mtg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function generateRoomId(title = '') {
  const slug = String(title || 'nydc')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18) || 'nydc';
  const rand = Math.random().toString(36).slice(2, 7);
  return `${slug}-${rand}`;
}

export function buildMeetingJoinUrl(roomId) {
  return `meeting.html?room=${encodeURIComponent(String(roomId || '').trim())}`;
}

export function normalizeMeetingRecord(raw, idFallback = '') {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || idFallback || '').trim();
  if (!id) return null;

  const rawScope = String(raw.scope || 'department').trim().toLowerCase();
  const scope = MEETING_SCOPES.includes(rawScope) ? rawScope : 'department';

  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? String(raw.date) : '';
  const startTime = /^\d{2}:\d{2}$/.test(String(raw.startTime || '')) ? String(raw.startTime) : '18:00';
  const durationMin = Math.max(15, Math.min(360, Number(raw.durationMin) || 45));

  const attendeeEmails = [];
  const seen = new Set();
  if (Array.isArray(raw.attendeeEmails)) {
    for (const entry of raw.attendeeEmails) {
      const clean = normalizeEmail(entry);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        attendeeEmails.push(clean);
      }
    }
  }

  const attendeeNames = Array.isArray(raw.attendeeNames)
    ? raw.attendeeNames.map((n) => String(n || '').trim()).filter(Boolean)
    : [];

  const status = ['scheduled', 'live', 'ended', 'cancelled'].includes(raw.status)
    ? raw.status
    : 'scheduled';

  return {
    id,
    title: String(raw.title || '').trim(),
    agenda: String(raw.agenda || '').trim(),
    date,
    startTime,
    durationMin,
    scope,
    deptIds: normalizeDeptIdList(raw.deptIds || (raw.deptId ? [raw.deptId] : [])),
    attendeeEmails,
    attendeeNames,
    roomId: String(raw.roomId || generateRoomId(raw.title || id)).trim(),
    status,
    hostEmail: normalizeEmail(raw.hostEmail),
    hostName: String(raw.hostName || '').trim(),
    createdAt: String(raw.createdAt || ''),
    updatedAt: String(raw.updatedAt || '')
  };
}

/**
 * Returns start/end UTC epoch milliseconds for a meeting scheduled in IST (+05:30).
 */
export function getMeetingWindowMs(meeting) {
  if (!meeting || !meeting.date || !meeting.startTime) return null;
  const startMs = Date.parse(`${meeting.date}T${meeting.startTime}:00+05:30`);
  if (!Number.isFinite(startMs)) return null;
  const endMs = startMs + (Number(meeting.durationMin) || 45) * 60 * 1000;
  return { startMs, endMs };
}

/**
 * Computes human timing state for a meeting:
 * - 'live': explicitly live OR within [start - 15 min, end]
 * - 'upcoming': starts later
 * - 'ended': past end time or ended
 * - 'cancelled': cancelled
 */
export function getMeetingTimingState(meeting, nowMs = Date.now()) {
  if (!meeting) return 'ended';
  if (meeting.status === 'cancelled') return 'cancelled';
  if (meeting.status === 'ended') return 'ended';
  if (meeting.status === 'live') return 'live';

  const win = getMeetingWindowMs(meeting);
  if (!win) return 'upcoming';
  const joinEarlyMs = 15 * 60 * 1000;
  if (nowMs >= win.startMs - joinEarlyMs && nowMs <= win.endMs) return 'live';
  if (nowMs > win.endMs) return 'ended';
  return 'upcoming';
}

export function canViewMeeting(access, meeting) {
  if (!access || !access.authorized || !meeting) return false;
  if (access.canSuperviseAll) return true;
  if (meeting.hostEmail && meeting.hostEmail === normalizeEmail(access.email)) return true;
  if (meeting.scope === 'all') return true;
  if (meeting.scope === 'department') {
    return meeting.deptIds.some((id) => access.deptIds.includes(id));
  }
  return meeting.attendeeEmails.includes(normalizeEmail(access.email));
}

export function canEditMeeting(access, meeting) {
  if (!access || !access.authorized || !meeting) return false;
  if (access.canSuperviseAll) return true;
  if (access.role === 'dept_head') {
    if (meeting.hostEmail && meeting.hostEmail === normalizeEmail(access.email)) return true;
    return (
      meeting.scope !== 'all' &&
      meeting.deptIds.length > 0 &&
      meeting.deptIds.every((id) => access.deptIds.includes(id))
    );
  }
  return false;
}

export function canScheduleMeetingInScope(access, scope, deptIds = []) {
  if (!access || !access.authorized || !access.canScheduleMeetings) return false;
  if (access.canSuperviseAll) return true;
  if (access.role !== 'dept_head') return false;
  if (scope === 'all') return false;
  const cleanDepts = normalizeDeptIdList(deptIds);
  if (scope === 'department') {
    return cleanDepts.length > 0 && cleanDepts.every((id) => access.deptIds.includes(id));
  }
  return true; // custom meeting hosted by dept head
}

export function getAllowedMeetingScopes(access) {
  if (!access || !access.authorized || !access.canScheduleMeetings) return [];
  if (access.canSuperviseAll) return ['all', 'department', 'custom'];
  return ['department', 'custom'];
}

export function sortMeetings(meetings = [], nowMs = Date.now()) {
  const rank = { live: 0, upcoming: 1, ended: 2, cancelled: 3 };
  return [...meetings].sort((a, b) => {
    const stateA = getMeetingTimingState(a, nowMs);
    const stateB = getMeetingTimingState(b, nowMs);
    if (rank[stateA] !== rank[stateB]) return rank[stateA] - rank[stateB];
    const keyA = `${a.date}T${a.startTime}`;
    const keyB = `${b.date}T${b.startTime}`;
    if (stateA === 'ended' || stateA === 'cancelled') return keyB.localeCompare(keyA);
    return keyA.localeCompare(keyB);
  });
}

export function getMonthKey(isoDate = getTodayIso()) {
  if (/^\d{4}-\d{2}/.test(isoDate)) return isoDate.slice(0, 7);
  return getTodayIso().slice(0, 7);
}

export function shiftMonthKey(monthKey, delta) {
  const [y, m] = String(monthKey || '2027-01').split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatCalendarMonthLabel(monthKey) {
  const d = new Date(`${monthKey}-01T00:00:00Z`);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function formatMeetingDateTime(meeting) {
  if (!meeting || !meeting.date) return 'Unscheduled';
  const d = new Date(`${meeting.date}T00:00:00Z`);
  const datePart = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const [hh, mm] = String(meeting.startTime || '00:00').split(':').map(Number);
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const hr12 = hh % 12 === 0 ? 12 : hh % 12;
  const timePart = `${hr12}:${String(mm || 0).padStart(2, '0')} ${ampm}`;
  return `${datePart} · ${timePart} IST (${meeting.durationMin}m)`;
}

/**
 * Builds Mon–Sun cell list for a given YYYY-MM month key.
 */
export function buildMonthGrid(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mondayIdx = (firstDay.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6

  const cells = [];
  for (let i = 0; i < mondayIdx; i++) {
    cells.push({ empty: true, date: '' });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
    cells.push({ empty: false, day, date: iso });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ empty: true, date: '' });
  }
  return cells;
}

/**
 * Indexes meetings, visible task deadlines, and NYDC key milestones by ISO date (`YYYY-MM-DD`).
 */
export function buildCalendarEventsByDate({ meetings = [], tasks = [], milestoneDates = null } = {}) {
  const map = {};
  const ensure = (date) => {
    if (!map[date]) map[date] = { meetings: [], tasks: [], milestones: [] };
    return map[date];
  };

  for (const m of meetings) {
    if (!m || !m.date || m.status === 'cancelled') continue;
    ensure(m.date).meetings.push(m);
  }
  for (const t of tasks) {
    if (!t || !t.dueDate) continue;
    ensure(t.dueDate).tasks.push(t);
  }
  if (milestoneDates && typeof milestoneDates === 'object') {
    for (const [key, label] of Object.entries(KEY_MILESTONE_LABELS)) {
      const date = milestoneDates[key];
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) {
        ensure(date).milestones.push({ id: `ms-${key}`, title: label, date });
      }
    }
  }
  return map;
}

export function getNextJoinableMeeting(meetings = [], nowMs = Date.now()) {
  const active = sortMeetings(meetings, nowMs).filter((m) => {
    const st = getMeetingTimingState(m, nowMs);
    return st === 'live' || st === 'upcoming';
  });
  return active[0] || null;
}

export function formatMeetingAudience(meeting, deptMap = new Map()) {
  if (!meeting) return '';
  if (meeting.scope === 'all') return 'Entire NYDC';
  if (meeting.scope === 'department') {
    if (meeting.deptIds.length === 0) return 'Department';
    return meeting.deptIds.map((id) => deptMap.get(id)?.shortName || slugifyDeptId(id)).join(', ');
  }
  const count = meeting.attendeeEmails.length || meeting.attendeeNames.length;
  return `${count} ${count === 1 ? 'member' : 'members'}`;
}
