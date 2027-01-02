import { describe, expect, test } from 'vitest';
import {
  resolvePrAccess,
  normalizeLeadRecord,
  canEditLeadStatus,
  isFollowUpOverdue,
  computePrStats,
  leadsToCsv
} from './registration/js/pr-data.js';

const prDoc = {
  headEmails: ['anushka@nydc.com'],
  members: [{ email: 'raizel@nydc.com', name: 'Raizel Arora' }]
};
const wsDoc = {
  founderEmails: ['karan@nydc.com'],
  members: [{ email: 'hr@nydc.com', name: 'HR Member', role: 'member', deptIds: ['hr'], status: 'active' }]
};

describe('NYDC 2.0 PR Department Portal', () => {
  test('resolves PR access across pr, workspace, and admin docs', () => {
    expect(resolvePrAccess('karan@nydc.com', prDoc, wsDoc, {})).toMatchObject({
      authorized: true, role: 'founder', isEditor: true, canManageAccess: true
    });
    expect(resolvePrAccess('anushka@nydc.com', prDoc, wsDoc, {})).toMatchObject({
      authorized: true, role: 'pr_head', isEditor: true, canManageAccess: true
    });
    expect(resolvePrAccess('raizel@nydc.com', prDoc, wsDoc, {})).toMatchObject({
      authorized: true, role: 'pr_member', isEditor: false, canManageAccess: false
    });
    expect(resolvePrAccess('hr@nydc.com', prDoc, wsDoc, {}).authorized).toBe(false);
    expect(resolvePrAccess('stranger@gmail.com', prDoc, wsDoc, {}).authorized).toBe(false);
  });

  test('tracks outreach stats, overdue follow-ups, edit permissions, and CSV export', () => {
    const head = resolvePrAccess('anushka@nydc.com', prDoc, wsDoc, {});
    const member = resolvePrAccess('raizel@nydc.com', prDoc, wsDoc, {});

    const overdueLead = normalizeLeadRecord({
      id: 'pr1',
      orgName: 'DPS R.K. Puram',
      category: 'school',
      stage: 'followup',
      followUpDate: '2026-12-30',
      assignedEmail: 'raizel@nydc.com',
      assignedName: 'Raizel Arora'
    });
    const confirmedLead = normalizeLeadRecord({
      id: 'pr2',
      orgName: 'Acme Sponsor',
      category: 'sponsor',
      stage: 'confirmed',
      followUpDate: '2026-12-20',
      assignedEmail: 'anushka@nydc.com',
      assignedName: 'Anushka Chaubey'
    });

    expect(isFollowUpOverdue(overdueLead, '2027-01-02')).toBe(true);
    expect(isFollowUpOverdue(confirmedLead, '2027-01-02')).toBe(false);
    expect(canEditLeadStatus(member, overdueLead)).toBe(true);
    expect(canEditLeadStatus(member, confirmedLead)).toBe(false);
    expect(canEditLeadStatus(head, confirmedLead)).toBe(true);

    expect(computePrStats([overdueLead, confirmedLead], '2027-01-02')).toMatchObject({
      total: 2, active: 1, confirmed: 1, overdueFollowUps: 1, conversionPct: 50
    });
    expect(leadsToCsv([overdueLead])).toContain('DPS R.K. Puram');
    expect(leadsToCsv([overdueLead])).toContain('School / College');
  });
});
