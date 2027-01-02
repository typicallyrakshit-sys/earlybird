import { describe, expect, test } from 'vitest';
import { resolveWorkspaceAccess } from './registration/js/workspace-data.js';
import { normalizeMeetingRecord } from './registration/js/workspace-meetings-data.js';
import {
  sanitizeRoomId,
  shouldInitiateOffer,
  emailToDocKey,
  canJoinMeetingRoom,
  canHostControlMeeting,
  formatElapsedSeconds,
  sanitizeChatText,
  getGridColumnClass
} from './registration/js/meeting-data.js';

const wsDoc = {
  founderEmails: ['karan@nydc.com'],
  members: [
    { email: 'karan@nydc.com', name: 'Karan Dwivedi', role: 'founder', deptIds: ['core'], status: 'active' },
    { email: 'saumya@nydc.com', name: 'Saumya Prasad', role: 'dept_head', deptIds: ['sm'], status: 'active' },
    { email: 'aryan@nydc.com', name: 'Aryan Kumar', role: 'member', deptIds: ['sm'], status: 'active' },
    { email: 'vanee@nydc.com', name: 'Vanee Jain', role: 'member', deptIds: ['hr'], status: 'active' }
  ]
};

describe('NYDC 2.0 On-Site Meeting Room Helpers', () => {
  test('sanitizes room ids, chat text, attendance keys, timer, and grid classes', () => {
    expect(sanitizeRoomId('SM-Sync_2027!!')).toBe('sm-sync_2027');
    expect(emailToDocKey('Aryan.Kumar@nydc.com')).toBe('aryan_kumar_nydc_com');
    expect(formatElapsedSeconds(65)).toBe('01:05');
    expect(formatElapsedSeconds(3661)).toBe('1:01:01');
    expect(sanitizeChatText('  hello team  ')).toBe('hello team');
    expect(getGridColumnClass(1)).toBe('grid-1');
    expect(getGridColumnClass(2)).toBe('grid-2');
    expect(getGridColumnClass(4)).toBe('grid-4');
    expect(getGridColumnClass(6)).toBe('grid-6');
  });

  test('deterministic WebRTC offerer avoids glare between any pair of peers', () => {
    expect(shouldInitiateOffer('aaa', 'bbb')).toBe(true);
    expect(shouldInitiateOffer('bbb', 'aaa')).toBe(false);
    expect(shouldInitiateOffer('aaa', 'aaa')).toBe(false);
  });

  test('enforces join and host control permissions', () => {
    const founder = resolveWorkspaceAccess('karan@nydc.com', wsDoc, {}, {});
    const smHead = resolveWorkspaceAccess('saumya@nydc.com', wsDoc, {}, {});
    const smMem = resolveWorkspaceAccess('aryan@nydc.com', wsDoc, {}, {});
    const hrMem = resolveWorkspaceAccess('vanee@nydc.com', wsDoc, {}, {});

    const smMtg = normalizeMeetingRecord({
      id: 'm1', title: 'SM Sync', date: '2027-01-02', startTime: '18:00', scope: 'department', deptIds: ['sm'], hostEmail: 'saumya@nydc.com', roomId: 'sm-1'
    });
    const cancelledMtg = normalizeMeetingRecord({ ...smMtg, status: 'cancelled' });

    expect(canJoinMeetingRoom(smMem, smMtg)).toBe(true);
    expect(canJoinMeetingRoom(hrMem, smMtg)).toBe(false);
    expect(canJoinMeetingRoom(smMem, cancelledMtg)).toBe(false);
    expect(canJoinMeetingRoom(founder, null)).toBe(true);
    expect(canJoinMeetingRoom(smMem, null)).toBe(false);

    expect(canHostControlMeeting(founder, smMtg)).toBe(true);
    expect(canHostControlMeeting(smHead, smMtg)).toBe(true);
    expect(canHostControlMeeting(smMem, smMtg)).toBe(false);
  });
});
