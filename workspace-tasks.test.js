import { describe, expect, test } from 'vitest';
import { resolveWorkspaceAccess } from './registration/js/workspace-data.js';
import {
  normalizeTaskRecord,
  isTaskOverdue,
  isTaskDueSoon,
  canViewTask,
  canEditTaskDetails,
  canUpdateTaskProgress,
  adaptSmCalendarItemsToTasks,
  sortTasks,
  computeTaskStats,
  tasksToCsv
} from './registration/js/workspace-tasks-data.js';

const wsDoc = {
  founderEmails: ['karan@nydc.com'],
  members: [
    { email: 'karan@nydc.com', name: 'Karan Dwivedi', role: 'founder', deptIds: ['core'], status: 'active' },
    { email: 'saumya@nydc.com', name: 'Saumya Prasad', role: 'dept_head', deptIds: ['sm'], status: 'active' },
    { email: 'aryan@nydc.com', name: 'Aryan Kumar', role: 'member', deptIds: ['sm'], status: 'active' },
    { email: 'vanee@nydc.com', name: 'Vanee Jain', role: 'member', deptIds: ['hr'], status: 'active' }
  ]
};

describe('NYDC 2.0 Workspace Tasks Data & RBAC', () => {
  test('enforces overdue detection, visibility, edit, and progress permissions', () => {
    const founder = resolveWorkspaceAccess('karan@nydc.com', wsDoc, {}, {});
    const smHead = resolveWorkspaceAccess('saumya@nydc.com', wsDoc, {}, {});
    const smMem = resolveWorkspaceAccess('aryan@nydc.com', wsDoc, {}, {});
    const hrMem = resolveWorkspaceAccess('vanee@nydc.com', wsDoc, {}, {});

    const overdueTask = normalizeTaskRecord({
      id: 't1',
      title: 'Finalize reel script',
      deptId: 'sm',
      priority: 'high',
      status: 'in_progress',
      dueDate: '2026-12-30',
      assigneeEmails: ['aryan@nydc.com'],
      assigneeNames: ['Aryan Kumar']
    });
    const soonTask = normalizeTaskRecord({
      id: 't2',
      title: 'Approve venue checklist',
      deptId: 'hr',
      priority: 'urgent',
      status: 'todo',
      dueDate: '2027-01-04',
      assigneeEmails: ['vanee@nydc.com'],
      assigneeNames: ['Vanee Jain']
    });
    const doneTask = normalizeTaskRecord({
      id: 't3',
      title: 'Archive Edition 1',
      deptId: 'sm',
      priority: 'low',
      status: 'completed',
      dueDate: '2026-12-20',
      assigneeEmails: ['saumya@nydc.com'],
      assigneeNames: ['Saumya Prasad']
    });

    expect(isTaskOverdue(overdueTask, '2027-01-02')).toBe(true);
    expect(isTaskOverdue(doneTask, '2027-01-02')).toBe(false);
    expect(isTaskDueSoon(soonTask, '2027-01-02', 3)).toBe(true);

    expect(canViewTask(founder, soonTask)).toBe(true);
    expect(canViewTask(smHead, overdueTask)).toBe(true);
    expect(canViewTask(smHead, soonTask)).toBe(false);
    expect(canViewTask(smMem, overdueTask)).toBe(true);
    expect(canViewTask(smMem, soonTask)).toBe(false);

    expect(canEditTaskDetails(smHead, overdueTask)).toBe(true);
    expect(canEditTaskDetails(smMem, overdueTask)).toBe(false);
    expect(canUpdateTaskProgress(smMem, overdueTask)).toBe(true);
    expect(canUpdateTaskProgress(hrMem, overdueTask)).toBe(false);

    expect(sortTasks([doneTask, soonTask, overdueTask], '2027-01-02').map((t) => t.id)).toEqual(['t1', 't2', 't3']);
    expect(computeTaskStats([overdueTask, soonTask, doneTask], '2027-01-02')).toMatchObject({
      total: 3, open: 2, completed: 1, overdue: 1, completionPct: 33
    });
    expect(tasksToCsv([overdueTask], new Map([['sm', 'Social Media']]))).toContain('Social Media');
  });

  test('adapts assigned Social Media calendar items as read-only task rows', () => {
    const founder = resolveWorkspaceAccess('karan@nydc.com', wsDoc, {}, {});
    const smMem = resolveWorkspaceAccess('aryan@nydc.com', wsDoc, {}, {});
    const adapted = adaptSmCalendarItemsToTasks(
      {
        'jan-0-1': { id: 'jan-0-1', date: '2027-01-10', type: 'Reel', title: 'Highlights', intern: 'Aryan Kumar', status: 'Not completed' },
        empty: { id: 'empty', date: '2027-01-12', type: 'Post', title: 'Unassigned', intern: '', status: 'Not completed' }
      },
      wsDoc.members
    );
    expect(adapted).toHaveLength(1);
    expect(adapted[0].source).toBe('sm_calendar');
    expect(adapted[0].assigneeEmails).toEqual(['aryan@nydc.com']);
    expect(canEditTaskDetails(founder, adapted[0])).toBe(false);
    expect(canUpdateTaskProgress(smMem, adapted[0])).toBe(false);
    expect(canViewTask(smMem, adapted[0])).toBe(true);
  });
});
