import { describe, expect, test } from 'vitest';
import { resolveWorkspaceAccess } from './registration/js/workspace-data.js';
import {
  normalizeMeetingRecord,
  getMeetingTimingState,
  canViewMeeting,
  canEditMeeting,
  canScheduleMeetingInScope,
  buildMonthGrid,
  buildCalendarEventsByDate,
  buildMeetingJoinUrl,
  shiftMonthKey,
  getNextJoinableMeeting
} from './registration/js/workspace-meetings-data.js';

const wsDoc = {
  founderEmails: ['karan@nydc.com'],
  members: [
    { email: 'karan@nydc.com', name: 'Karan Dwivedi', role: 'founder', deptIds: ['core'], status: 'active' },
    { email: 'saumya@nydc.com', name: 'Saumya Prasad', role: 'dept_head', deptIds: ['sm'], status: 'active' },
    { email: 'aryan@nydc.com', name: 'Aryan Kumar', role: 'member', deptIds: ['sm'], status: 'active' },
    { email: 'vanee@nydc.com', name: 'Vanee Jain', role: 'member', deptIds: ['hr'], status: 'active' }
  ]
};

describe('NYDC 2.0 Calendar & Meeting Scheduling', () => {
  test('computes IST timing states, next meeting, and room join URL', () => {
    const allHands = normalizeMeetingRecord({
      id: 'm1', title: 'All Hands', date: '2027-01-05', startTime: '18:00', durationMin: 60, scope: 'all', roomId: 'all-1'
    });
    const smLive = normalizeMeetingRecord({
      id: 'm2', title: 'SM Shoot', date: '2027-01-02', startTime: '18:15', durationMin: 45, scope: 'department', deptIds: ['sm'], hostEmail: 'saumya@nydc.com', roomId: 'sm-1'
    });
    const ended = normalizeMeetingRecord({
      id: 'm3', title: 'Past Sync', date: '2027-01-01', startTime: '10:00', durationMin: 30, scope: 'custom', attendeeEmails: ['aryan@nydc.com'], roomId: 'past-1'
    });

    const nowMs = Date.parse('2027-01-02T18:10:00+05:30');
    expect(getMeetingTimingState(smLive, nowMs)).toBe('live');
    expect(getMeetingTimingState(allHands, nowMs)).toBe('upcoming');
    expect(getMeetingTimingState(ended, nowMs)).toBe('ended');
    expect(getNextJoinableMeeting([allHands, smLive, ended], nowMs).id).toBe('m2');
    expect(buildMeetingJoinUrl('sm-1')).toBe('meeting.html?room=sm-1');
  });

  test('enforces audience visibility and scheduling scope permissions', () => {
    const founder = resolveWorkspaceAccess('karan@nydc.com', wsDoc, {}, {});
    const smHead = resolveWorkspaceAccess('saumya@nydc.com', wsDoc, {}, {});
    const smMem = resolveWorkspaceAccess('aryan@nydc.com', wsDoc, {}, {});
    const hrMem = resolveWorkspaceAccess('vanee@nydc.com', wsDoc, {}, {});

    const allHands = normalizeMeetingRecord({ id: 'm1', title: 'All Hands', date: '2027-01-05', startTime: '18:00', scope: 'all' });
    const smMtg = normalizeMeetingRecord({ id: 'm2', title: 'SM Sync', date: '2027-01-05', startTime: '19:00', scope: 'department', deptIds: ['sm'], hostEmail: 'saumya@nydc.com' });

    expect(canViewMeeting(hrMem, allHands)).toBe(true);
    expect(canViewMeeting(hrMem, smMtg)).toBe(false);
    expect(canViewMeeting(smMem, smMtg)).toBe(true);
    expect(canEditMeeting(founder, smMtg)).toBe(true);
    expect(canEditMeeting(smHead, smMtg)).toBe(true);
    expect(canEditMeeting(smMem, smMtg)).toBe(false);
    expect(canScheduleMeetingInScope(founder, 'all', [])).toBe(true);
    expect(canScheduleMeetingInScope(smHead, 'all', [])).toBe(false);
    expect(canScheduleMeetingInScope(smHead, 'department', ['sm'])).toBe(true);
    expect(canScheduleMeetingInScope(smHead, 'department', ['hr'])).toBe(false);
  });

  test('builds monthly grid and indexes meetings, tasks, and milestones by date', () => {
    const grid = buildMonthGrid('2027-01');
    expect(grid.length % 7).toBe(0);
    expect(grid.filter((c) => !c.empty)).toHaveLength(31);
    expect(shiftMonthKey('2027-01', -1)).toBe('2026-12');

    const map = buildCalendarEventsByDate({
      meetings: [normalizeMeetingRecord({ id: 'm1', title: 'Sync', date: '2027-01-05', startTime: '18:00', scope: 'all' })],
      tasks: [{ id: 't1', title: 'Caption', dueDate: '2027-01-05', status: 'todo' }],
      milestoneDates: { reveal: '2027-01-30' }
    });
    expect(map['2027-01-05'].meetings).toHaveLength(1);
    expect(map['2027-01-05'].tasks).toHaveLength(1);
    expect(map['2027-01-30'].milestones).toHaveLength(1);
  });
});
