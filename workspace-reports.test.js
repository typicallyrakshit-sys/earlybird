import { describe, expect, test } from 'vitest';
import { resolveWorkspaceAccess, DEFAULT_DEPARTMENTS } from './registration/js/workspace-data.js';
import { normalizeTaskRecord } from './registration/js/workspace-tasks-data.js';
import { normalizeMeetingRecord } from './registration/js/workspace-meetings-data.js';
import {
  buildNotifications,
  calcDurationMinutes,
  attendanceToCsv,
  departmentSummaryToCsv
} from './registration/js/workspace-reports-data.js';

const wsDoc = {
  founderEmails: ['karan@nydc.com'],
  members: [
    { email: 'karan@nydc.com', name: 'Karan Dwivedi', role: 'founder', deptIds: ['core'], status: 'active' },
    { email: 'aryan@nydc.com', name: 'Aryan Kumar', role: 'member', deptIds: ['sm'], status: 'active' }
  ]
};

describe('NYDC 2.0 Notifications & Reports', () => {
  test('builds prioritized notifications for live meetings, overdue & due-soon tasks', () => {
    const aryan = resolveWorkspaceAccess('aryan@nydc.com', wsDoc, {}, {});
    const nowMs = Date.parse('2027-01-02T18:10:00+05:30');
    const liveMtg = normalizeMeetingRecord({
      id: 'm1', title: 'SM Live', date: '2027-01-02', startTime: '18:15', durationMin: 45, scope: 'department', deptIds: ['sm'], roomId: 'r1'
    });
    const overdueTask = normalizeTaskRecord({
      id: 't1', title: 'Edit teaser', deptId: 'sm', priority: 'high', status: 'in_progress', dueDate: '2026-12-30', assigneeEmails: ['aryan@nydc.com']
    });
    const dueSoon = normalizeTaskRecord({
      id: 't2', title: 'Upload cover', deptId: 'sm', priority: 'normal', status: 'todo', dueDate: '2027-01-03', assigneeEmails: ['aryan@nydc.com']
    });

    const notes = buildNotifications({
      access: aryan,
      tasks: [overdueTask, dueSoon],
      meetings: [liveMtg],
      nowMs,
      todayIso: '2027-01-02'
    });
    expect(notes.map((n) => n.kind)).toEqual(['meeting_live', 'task_overdue', 'task_soon']);
  });

  test('exports attendance CSV with duration and department summary CSV', () => {
    expect(calcDurationMinutes('2027-01-02T12:00:00Z', '2027-01-02T12:42:00Z')).toBe('42');
    const attCsv = attendanceToCsv(
      { title: 'SM Live', date: '2027-01-02', roomId: 'r1' },
      [{ name: 'Aryan Kumar', email: 'aryan@nydc.com', roleLabel: 'Team Member', joinedAt: '2027-01-02T12:00:00Z', leftAt: '2027-01-02T12:42:00Z' }]
    );
    expect(attCsv).toContain('Aryan Kumar');
    expect(attCsv).toContain(',42');

    const summaryCsv = departmentSummaryToCsv({
      departments: DEFAULT_DEPARTMENTS,
      roster: wsDoc.members,
      tasks: [normalizeTaskRecord({ id: 't1', title: 'Task 1', deptId: 'sm', status: 'completed' })],
      meetings: [normalizeMeetingRecord({ id: 'm1', title: 'Sync', date: '2027-01-05', startTime: '18:00', scope: 'all' })]
    });
    expect(summaryCsv).toContain('Social Media & Content');
    expect(summaryCsv).toContain('100%');
  });
});
