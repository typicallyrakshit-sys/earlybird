/**
 * NYDC 2.0 Unified Workspace — Notifications & Attendance/Ops Reports (Phase 5)
 * Zero DOM or CDN dependencies so it runs identically in browser and Vitest.
 */
import { getTodayIso, isTaskOverdue, isTaskDueSoon, isTaskAssignedToUser, computeTaskStats } from './workspace-tasks-data.js';
import { getMeetingWindowMs, getMeetingTimingState } from './workspace-meetings-data.js';
import { computeWorkspaceStats } from './workspace-data.js';

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/**
 * Generates prioritized in-app notifications from live tasks and meetings.
 */
export function buildNotifications({
  access,
  tasks = [],
  meetings = [],
  nowMs = Date.now(),
  todayIso = getTodayIso(nowMs)
} = {}) {
  if (!access || !access.authorized) return [];
  const list = [];

  for (const m of meetings) {
    const timing = getMeetingTimingState(m, nowMs);
    if (timing === 'live') {
      list.push({
        id: `mtg-live-${m.id}`,
        kind: 'meeting_live',
        severity: 'high',
        title: `Live now: ${m.title}`,
        detail: 'Click to join directly on NYDC.',
        href: `meeting.html?room=${encodeURIComponent(m.roomId)}`,
        tab: 'meetings',
        sortOrder: 0
      });
    } else if (timing === 'upcoming') {
      const win = getMeetingWindowMs(m);
      if (win && win.startMs - nowMs <= 24 * 60 * 60 * 1000 && win.startMs > nowMs) {
        const hrs = Math.max(1, Math.round((win.startMs - nowMs) / (60 * 60 * 1000)));
        list.push({
          id: `mtg-soon-${m.id}`,
          kind: 'meeting_soon',
          severity: 'info',
          title: `Upcoming meeting: ${m.title}`,
          detail: `Starts in ~${hrs}h (${m.date} at ${m.startTime} IST).`,
          href: `meeting.html?room=${encodeURIComponent(m.roomId)}`,
          tab: 'meetings',
          sortOrder: 2
        });
      }
    }
  }

  for (const t of tasks) {
    if (t.status === 'completed') continue;
    const mine = isTaskAssignedToUser(t, access);
    if (!mine && !access.canSuperviseAll && access.role !== 'dept_head') continue;

    if (isTaskOverdue(t, todayIso)) {
      list.push({
        id: `task-over-${t.id}`,
        kind: 'task_overdue',
        severity: 'urgent',
        title: `Overdue: ${t.title}`,
        detail: mine ? `Your deadline was ${t.dueDate}.` : `Department deadline passed (${t.dueDate}).`,
        tab: 'tasks',
        sortOrder: mine ? 1 : 3
      });
    } else if (mine && isTaskDueSoon(t, todayIso, 2)) {
      list.push({
        id: `task-soon-${t.id}`,
        kind: 'task_soon',
        severity: 'warn',
        title: `Due soon: ${t.title}`,
        detail: `Deadline: ${t.dueDate}.`,
        tab: 'tasks',
        sortOrder: 4
      });
    }
  }

  return list.sort((a, b) => a.sortOrder - b.sortOrder);
}

export function calcDurationMinutes(joinedAt, leftAt) {
  if (!joinedAt || !leftAt) return '';
  const start = Date.parse(joinedAt);
  const end = Date.parse(leftAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '';
  return String(Math.round((end - start) / 60000));
}

export function attendanceToCsv(meeting, attendanceList = []) {
  const headers = ['Meeting Title', 'Date', 'Room ID', 'Name', 'Email', 'Role', 'Joined At (ISO)', 'Left At (ISO)', 'Duration (min)'];
  const rows = [headers.map(escapeCsvCell).join(',')];
  const sorted = [...attendanceList].sort((a, b) => String(a.name || a.email).localeCompare(String(b.name || b.email)));

  for (const row of sorted) {
    rows.push(
      [
        meeting?.title || '',
        meeting?.date || '',
        meeting?.roomId || '',
        row.name || '',
        row.email || '',
        row.roleLabel || '',
        row.joinedAt || '',
        row.leftAt || '',
        calcDurationMinutes(row.joinedAt, row.leftAt)
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}

export function departmentSummaryToCsv({ departments = [], roster = [], tasks = [], meetings = [] } = {}) {
  const memberStats = computeWorkspaceStats(roster, departments);
  const taskStats = computeTaskStats(tasks);
  const mtgByDept = {};
  for (const m of meetings) {
    if (m.status === 'cancelled') continue;
    if (m.scope === 'all') {
      for (const d of departments) mtgByDept[d.id] = (mtgByDept[d.id] || 0) + 1;
    } else {
      for (const id of m.deptIds || []) mtgByDept[id] = (mtgByDept[id] || 0) + 1;
    }
  }

  const headers = ['Department', 'Active Members', 'Total Tasks', 'Open Tasks', 'Overdue Tasks', 'Completed Tasks', 'Completion %', 'Meetings'];
  const rows = [headers.map(escapeCsvCell).join(',')];
  for (const d of departments) {
    const t = taskStats.byDept[d.id] || { total: 0, open: 0, overdue: 0, completed: 0 };
    const pct = t.total > 0 ? Math.round((t.completed / t.total) * 100) : 0;
    rows.push(
      [
        d.name,
        memberStats.byDept[d.id] || 0,
        t.total,
        t.open,
        t.overdue,
        t.completed,
        `${pct}%`,
        mtgByDept[d.id] || 0
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}
