import assert from 'node:assert/strict';
import {
  DEFAULT_WORKPLACE_SETTINGS,
  buildCsvDocument,
  canApproveRequest,
  computeActiveRestrictedFeatures,
  computeClientKpis,
  diffProfileFields,
  escapeCsvCell,
  evaluateSecuritySignals,
  filterAndSortClients,
  requiresDualApproval,
} from '../src/lib/clientManagementUtils';
import type { ClientAccountRestriction, EnrichedClientRow } from '../src/lib/clientManagementTypes';

const mockClients: EnrichedClientRow[] = [
  {
    uid: 'cli_1',
    fullName: 'Alice Kamau',
    email: 'alice@example.com',
    phone: '+254700111222',
    country: 'Kenya',
    role: 'client',
    accountStatus: 'active',
    emailVerified: true,
    workplaceActivated: true,
    planType: 'premium',
    premiumActive: true,
    premiumStatus: 'active',
    requiresFurtherVerification: false,
    deletionRequested: false,
    restrictedFeatures: [],
    availableBalance: 250,
    pendingBalance: 50,
    currency: 'USD',
    completedTasksCount: 12,
    pendingWithdrawalsCount: 1,
    openComplaintsCount: 0,
    awaitingAssessmentsCount: 0,
    pendingPaymentsCount: 0,
    createdAt: '2026-12-10T10:00:00.000Z',
  },
  {
    uid: 'cli_2',
    fullName: 'Brian Ochieng',
    email: 'brian@example.com',
    phone: '+254700111222',
    country: 'Uganda',
    role: 'student',
    accountStatus: 'restricted',
    emailVerified: false,
    workplaceActivated: false,
    planType: 'free',
    premiumActive: false,
    premiumStatus: 'inactive',
    requiresFurtherVerification: true,
    deletionRequested: false,
    restrictedFeatures: ['request_withdrawals'],
    availableBalance: 20,
    pendingBalance: 0,
    currency: 'USD',
    completedTasksCount: 2,
    pendingWithdrawalsCount: 0,
    openComplaintsCount: 2,
    awaitingAssessmentsCount: 1,
    pendingPaymentsCount: 1,
    createdAt: '2026-12-20T10:00:00.000Z',
  },
];

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('computeClientKpis aggregates counts accurately', () => {
  const kpis = computeClientKpis(mockClients, 2, 1, 1);
  assert.equal(kpis.totalClients, 2);
  assert.equal(kpis.verifiedClients, 1);
  assert.equal(kpis.unverifiedClients, 1);
  assert.equal(kpis.activeClients, 1);
  assert.equal(kpis.restrictedClients, 1);
  assert.equal(kpis.premiumClients, 1);
  assert.equal(kpis.freePlanClients, 1);
  assert.equal(kpis.awaitingReviewClients, 1);
  assert.equal(kpis.completedTasksTotal, 14);
});

test('filterAndSortClients searches by name, filters by plan and country', () => {
  const byPlan = filterAndSortClients(mockClients, {
    search: '',
    status: 'all',
    verification: 'all',
    plan: 'premium',
    country: 'all',
    hasComplaints: 'all',
    hasPendingWithdrawals: 'all',
    hasPendingPayments: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'balance_desc',
  });
  assert.equal(byPlan.length, 1);
  assert.equal(byPlan[0].uid, 'cli_1');

  const bySearch = filterAndSortClients(mockClients, {
    search: 'brian',
    status: 'all',
    verification: 'flagged',
    plan: 'all',
    country: 'Uganda',
    hasComplaints: 'yes',
    hasPendingWithdrawals: 'no',
    hasPendingPayments: 'yes',
    dateFrom: '',
    dateTo: '',
    sortBy: 'createdAt_desc',
  });
  assert.equal(bySearch.length, 1);
  assert.equal(bySearch[0].uid, 'cli_2');
});

test('escapeCsvCell neutralizes spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+1+1'), `"'+1+1"`);
  assert.equal(escapeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(escapeCsvCell('Safe Value'), `"Safe Value"`);
  const csv = buildCsvDocument(['Name', 'Note'], [['Alice', '=1+1']]);
  assert.ok(csv.includes(`"'=1+1"`));
});

test('canApproveRequest strictly blocks self-approval and missing permission', () => {
  const selfAttempt = canApproveRequest({ status: 'pending', requesterId: 'admin_1' }, 'admin_1', true);
  assert.equal(selfAttempt.allowed, false);

  const noPerm = canApproveRequest({ status: 'pending', requesterId: 'admin_1' }, 'admin_2', false);
  assert.equal(noPerm.allowed, false);

  const alreadyDecided = canApproveRequest({ status: 'executed', requesterId: 'admin_1' }, 'admin_2', true);
  assert.equal(alreadyDecided.allowed, false);

  const valid = canApproveRequest({ status: 'pending', requesterId: 'admin_1' }, 'admin_2', true);
  assert.equal(valid.allowed, true);
});

test('requiresDualApproval enforces workplace thresholds', () => {
  assert.equal(requiresDualApproval('account_deletion_request', undefined, DEFAULT_WORKPLACE_SETTINGS), true);
  assert.equal(requiresDualApproval('wallet_debit', 5, DEFAULT_WORKPLACE_SETTINGS), true);
  assert.equal(requiresDualApproval('wallet_reversal', 10, DEFAULT_WORKPLACE_SETTINGS), true);
  assert.equal(requiresDualApproval('wallet_credit', 75, DEFAULT_WORKPLACE_SETTINGS), true);
  assert.equal(requiresDualApproval('wallet_credit', 20, DEFAULT_WORKPLACE_SETTINGS), false);
});

test('computeActiveRestrictedFeatures skips lifted and expired entries', () => {
  const list: ClientAccountRestriction[] = [
    {
      id: 'r1',
      clientId: 'cli_1',
      restrictionType: 'feature_restriction',
      affectedFeatures: ['request_withdrawals', 'post_tasks'],
      reasonCategory: 'Review',
      reason: 'Active',
      clientExplanation: 'Active',
      effectiveAt: '2026-01-01T00:00:00Z',
      status: 'active',
      createdBy: 'a1',
      createdByName: 'Admin',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'r2',
      clientId: 'cli_1',
      restrictionType: 'feature_restriction',
      affectedFeatures: ['login'],
      reasonCategory: 'Review',
      reason: 'Expired',
      clientExplanation: 'Expired',
      effectiveAt: '2025-01-01T00:00:00Z',
      expiresAt: '2025-02-01T00:00:00Z',
      status: 'active',
      createdBy: 'a1',
      createdByName: 'Admin',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
    },
    {
      id: 'r3',
      clientId: 'cli_1',
      restrictionType: 'feature_restriction',
      affectedFeatures: ['submit_proposals'],
      reasonCategory: 'Review',
      reason: 'Lifted',
      clientExplanation: 'Lifted',
      effectiveAt: '2026-01-01T00:00:00Z',
      status: 'lifted',
      createdBy: 'a1',
      createdByName: 'Admin',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];
  const active = computeActiveRestrictedFeatures(list, '2026-12-30T00:00:00Z');
  assert.deepEqual(active.sort(), ['post_tasks', 'request_withdrawals']);
});

test('diffProfileFields detects only modified fields accurately', () => {
  const diffs = diffProfileFields(
    { fullName: 'Alice K', phone: '123', country: 'Kenya' },
    { fullName: 'Alice Kamau', phone: '123', country: 'Uganda' },
    { fullName: 'Full Name', phone: 'Phone', country: 'Country' }
  );
  assert.equal(diffs.length, 2);
  assert.equal(diffs[0].previousValue, 'Alice K');
  assert.equal(diffs[0].newValue, 'Alice Kamau');
});

test('evaluateSecuritySignals flags signals without asserting proof of fraud', () => {
  const signals = evaluateSecuritySignals({
    emailVerified: false,
    warningCount: 2,
    failedWithdrawalsCount: 2,
    suspiciousVideoCount: 1,
    openComplaintsCount: 3,
    phoneMatchesCount: 2,
    requiresFurtherVerification: true,
  });
  assert.equal(signals.length, 7);
  const sharedPhone = signals.find((s) => s.code === 'shared_phone_signal');
  assert.ok(sharedPhone?.detail.includes('does not prove duplicate ownership'));
});

console.log(`\nALL ${passed}/${passed} CLIENT MANAGEMENT UNIT TESTS PASSED.`);
