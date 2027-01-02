/**
 * NYDC 2.0 Unified Workspace — Task Management Pure Data, Stats & RBAC (Phase 2)
 * Zero DOM or CDN dependencies so it runs identically in browser and Vitest.
 */
import { normalizeEmail, normalizeDeptIdList, slugifyDeptId } from './workspace-data.js';

export const TASK_STATUSES = ['todo', 'in_progress', 'review', 'completed'];

export const TASK_STATUS_LABELS = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'In Review',
  completed: 'Completed'
};

export const TASK_PRIORITIES = ['low', 'normal', 'high', 'urgent'];

export const TASK_PRIORITY_LABELS = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent'
};

export const PRIORITY_WEIGHT = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1
};

export function getTodayIso(nowMs = Date.now()) {
  // IST offset (+05:30) matching social-calendar-data.js
  return new Date(nowMs + 198e5).toISOString().slice(0, 10);
}

export function normalizeTaskRecord(raw, idFallback = '') {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || idFallback || '').trim();
  if (!id) return null;

  const rawStatus = String(raw.status || 'todo').trim().toLowerCase();
  const status = TASK_STATUSES.includes(rawStatus) ? rawStatus : 'todo';

  const rawPriority = String(raw.priority || 'normal').trim().toLowerCase();
  const priority = TASK_PRIORITIES.includes(rawPriority) ? rawPriority : 'normal';

  const assigneeEmails = [];
  const seen = new Set();
  if (Array.isArray(raw.assigneeEmails)) {
    for (const entry of raw.assigneeEmails) {
      const clean = normalizeEmail(entry);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        assigneeEmails.push(clean);
      }
    }
  }

  const assigneeNames = Array.isArray(raw.assigneeNames)
    ? raw.assigneeNames.map((n) => String(n || '').trim()).filter(Boolean)
    : [];

  return {
    id,
    title: String(raw.title || '').trim(),
    description: String(raw.description || '').trim(),
    deptId: slugifyDeptId(raw.deptId || 'core') || 'core',
    priority,
    status,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.dueDate || '')) ? String(raw.dueDate) : '',
    assigneeEmails,
    assigneeNames,
    deliverableUrl: String(raw.deliverableUrl || '').trim(),
    notes: String(raw.notes || '').trim(),
    createdBy: normalizeEmail(raw.createdBy),
    createdByName: String(raw.createdByName || '').trim(),
    createdAt: String(raw.createdAt || ''),
    updatedAt: String(raw.updatedAt || ''),
    updatedBy: normalizeEmail(raw.updatedBy),
    source: raw.source === 'sm_calendar' ? 'sm_calendar' : 'workspace'
  };
}

export function isTaskOverdue(task, todayIso = getTodayIso()) {
  if (!task || !task.dueDate || task.status === 'completed') return false;
  return task.dueDate < todayIso;
}

export function isTaskDueSoon(task, todayIso = getTodayIso(), daysAhead = 3) {
  if (!task || !task.dueDate || task.status === 'completed') return false;
  if (task.dueDate < todayIso) return false;
  const diffDays = (Date.parse(task.dueDate + 'T00:00:00Z') - Date.parse(todayIso + 'T00:00:00Z')) / 864e5;
  return diffDays >= 0 && diffDays <= daysAhead;
}

export function isTaskAssignedToUser(task, access) {
  if (!task || !access || !access.authorized) return false;
  const userEmail = normalizeEmail(access.email);
  if (userEmail && task.assigneeEmails.includes(userEmail)) return true;
  if (task.source === 'sm_calendar') {
    const userName = String(access.displayName || '').trim().toLowerCase();
    return Boolean(userName) && task.assigneeNames.some((n) => n.toLowerCase() === userName);
  }
  return false;
}

export function canViewTask(access, task) {
  if (!access || !access.authorized || !task) return false;
  if (access.canSuperviseAll) return true;
  if (access.role === 'dept_head') {
    return access.deptIds.includes(task.deptId) || isTaskAssignedToUser(task, access);
  }
  return isTaskAssignedToUser(task, access);
}

export function canEditTaskDetails(access, task) {
  if (!access || !access.authorized || !task) return false;
  if (task.source === 'sm_calendar') return false; // edited in social-media.html
  if (access.canSuperviseAll) return true;
  if (access.role === 'dept_head') return access.deptIds.includes(task.deptId);
  return false;
}

export function canUpdateTaskProgress(access, task) {
  if (!access || !access.authorized || !task) return false;
  if (task.source === 'sm_calendar') return false; // status synced from social-media.html
  if (canEditTaskDetails(access, task)) return true;
  return isTaskAssignedToUser(task, access);
}

export function getManageableTaskDepts(access, departments = []) {
  if (!access || !access.authorized || !access.canAssignTasks) return [];
  if (access.canSuperviseAll) return departments;
  const allowed = normalizeDeptIdList(access.deptIds);
  return departments.filter((d) => allowed.includes(d.id));
}

export function getAssignableMembersForDept(deptId, roster = []) {
  const cleanDept = slugifyDeptId(deptId);
  return roster.filter(
    (m) => m.status !== 'inactive' && (!cleanDept || m.deptIds.includes(cleanDept) || m.role === 'core' || m.role === 'founder')
  );
}

/**
 * Converts saved Firestore `content_calendar_items` into read-only workspace task rows
 * so Social Media assignments surface seamlessly inside a member's Tasks dashboard.
 */
export function adaptSmCalendarItemsToTasks(smItemsMap = {}, roster = []) {
  if (!smItemsMap || typeof smItemsMap !== 'object') return [];
  const emailByName = new Map();
  for (const m of roster) {
    if (m.name) emailByName.set(m.name.trim().toLowerCase(), m.email);
  }

  const out = [];
  for (const [key, item] of Object.entries(smItemsMap)) {
    if (!item || item.deleted || !item.title) continue;
    const rawAssignees = Array.isArray(item.assignees)
      ? item.assignees
      : String(item.intern || '').split(',');
    const names = rawAssignees.map((s) => String(s || '').trim()).filter(Boolean);
    if (names.length === 0) continue; // only surface assigned SM deliverables

    const assigneeEmails = [];
    for (const n of names) {
      const lower = n.toLowerCase();
      if (lower.includes('@')) assigneeEmails.push(normalizeEmail(lower));
      else if (emailByName.has(lower)) assigneeEmails.push(emailByName.get(lower));
    }

    const status =
      item.status === 'Completed'
        ? 'completed'
        : item.status === 'Delayed'
        ? 'in_progress'
        : 'todo';

    out.push(
      normalizeTaskRecord(
        {
          id: `smcal-${item.id || key}`,
          title: `${item.type ? `[${item.type}] ` : ''}${item.title}`,
          description: 'Synced from the Social Media Content Calendar. Open Social Media Portal to edit.',
          deptId: 'sm',
          priority: item.status === 'Delayed' ? 'urgent' : 'normal',
          status,
          dueDate: item.date || '',
          assigneeEmails,
          assigneeNames: names,
          notes: item.notes || '',
          updatedBy: item.updatedBy || '',
          source: 'sm_calendar'
        },
        `smcal-${key}`
      )
    );
  }
  return out.filter(Boolean);
}

export function sortTasks(tasks = [], todayIso = getTodayIso()) {
  return [...tasks].sort((a, b) => {
    const aDone = a.status === 'completed' ? 1 : 0;
    const bDone = b.status === 'completed' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const aOver = isTaskOverdue(a, todayIso) ? 0 : 1;
    const bOver = isTaskOverdue(b, todayIso) ? 0 : 1;
    if (aOver !== bOver) return aOver - bOver;

    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    if (a.dueDate !== b.dueDate) return a.dueDate ? -1 : 1;

    return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
  });
}

export function computeTaskStats(tasks = [], todayIso = getTodayIso()) {
  let total = 0;
  let open = 0;
  let inProgress = 0;
  let completed = 0;
  let overdue = 0;
  const byDept = {};

  for (const t of tasks) {
    total += 1;
    const isDone = t.status === 'completed';
    if (isDone) completed += 1;
    else open += 1;
    if (t.status === 'in_progress' || t.status === 'review') inProgress += 1;
    if (isTaskOverdue(t, todayIso)) overdue += 1;

    if (!byDept[t.deptId]) byDept[t.deptId] = { total: 0, completed: 0, open: 0, overdue: 0 };
    byDept[t.deptId].total += 1;
    if (isDone) byDept[t.deptId].completed += 1;
    else byDept[t.deptId].open += 1;
    if (isTaskOverdue(t, todayIso)) byDept[t.deptId].overdue += 1;
  }

  return {
    total,
    open,
    inProgress,
    completed,
    overdue,
    completionPct: total > 0 ? Math.round((completed / total) * 100) : 0,
    byDept
  };
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export function tasksToCsv(tasks = [], deptNameById = new Map()) {
  const headers = ['Title', 'Department', 'Status', 'Priority', 'Due Date', 'Assignees', 'Source', 'Deliverable URL', 'Notes'];
  const rows = [headers.map(escapeCsvCell).join(',')];
  for (const t of sortTasks(tasks)) {
    const deptName = deptNameById.get(t.deptId) || t.deptId;
    const assignees = t.assigneeNames.length > 0 ? t.assigneeNames.join(', ') : t.assigneeEmails.join(', ');
    rows.push(
      [
        t.title,
        deptName,
        TASK_STATUS_LABELS[t.status] || t.status,
        TASK_PRIORITY_LABELS[t.priority] || t.priority,
        t.dueDate || 'No deadline',
        assignees || 'Unassigned',
        t.source === 'sm_calendar' ? 'SM Calendar' : 'Workspace',
        t.deliverableUrl || '',
        t.notes || ''
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return rows.join('\n');
}

export function formatShortDate(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'No deadline';
  const d = new Date(isoDate + 'T00:00:00Z');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function generateTaskId() {
  return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
