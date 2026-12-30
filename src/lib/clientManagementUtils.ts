import {
  AdminApprovalRequest,
  ApprovalActionType,
  ClientAccountRestriction,
  ClientDashboardKpis,
  ClientDirectoryFilters,
  EnrichedClientRow,
  ProfileFieldDiff,
  RestrictableFeature,
  WorkplaceSettingsDoc,
} from './clientManagementTypes';

export const RESTRICTABLE_FEATURES: Array<{
  key: RestrictableFeature;
  label: string;
  description: string;
}> = [
  { key: 'login', label: 'Sign In Access', description: 'Block login access into client portal' },
  { key: 'post_tasks', label: 'Post Tasks', description: 'Prevent creating or publishing marketplace tasks' },
  { key: 'submit_proposals', label: 'Submit Proposals', description: 'Prevent applying to available tasks' },
  { key: 'video_assessments', label: 'Video Assessments', description: 'Block starting or submitting video assessments' },
  { key: 'receive_payments', label: 'Receive Payments', description: 'Hold new task or reward credits pending review' },
  { key: 'request_withdrawals', label: 'Request Withdrawals', description: 'Pause withdrawal submissions' },
  { key: 'premium_features', label: 'Premium Features', description: 'Temporarily suspend premium entitlements' },
];

export const DEFAULT_WORKPLACE_SETTINGS: WorkplaceSettingsDoc = {
  restrictionReasons: [
    'Identity or email verification incomplete',
    'Unusual account activity requiring review',
    'Policy or terms compliance violation',
    'Payment or withdrawal reconciliation hold',
    'Client requested temporary account pause',
    'Repeated task quality or conduct concerns',
    'Suspected duplicate account investigation',
  ],
  highValueAdjustmentThreshold: 100,
  singleAdminAdjustmentLimit: 50,
  requireDualApprovalForWalletDebit: true,
  requireDualApprovalForReversal: true,
  requireDualApprovalForDeletion: true,
  requireDualApprovalForAssessmentOverride: true,
  retentionPolicyMonths: 84,
  communicationTemplates: [
    {
      id: 'tpl_verify_reminder',
      label: 'Verification Reminder',
      subject: 'Action Needed: Verify your TASKPAY.COM account',
      body: 'Hello {{name}},\n\nPlease complete your account verification to continue enjoying full access to tasks, assessments, and withdrawals. Visit My Account & Security in your Client Workplace to check your status.',
    },
    {
      id: 'tpl_restriction_notice',
      label: 'Account Restriction Notice',
      subject: 'Update regarding your TASKPAY.COM account access',
      body: 'Hello {{name}},\n\nA temporary restriction has been placed on selected features of your account pending review. Please review the details in your Client Workplace or reply via Complaints & Support if you need assistance.',
    },
    {
      id: 'tpl_premium_granted',
      label: 'Premium Entitlement Update',
      subject: 'Your TASKPAY.COM Premium status has been updated',
      body: 'Hello {{name}},\n\nYour membership entitlements have been updated by the TASKPAY administration team. You can review your active plan and expiry date under Premium Membership in your Client Workplace.',
    },
  ],
  updatedAt: new Date(0).toISOString(),
};

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection (CWE-1236)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...bodyLines].join('\r\n');
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function computeClientKpis(
  rows: EnrichedClientRow[],
  outstandingComplaintsTotal: number,
  pendingWithdrawalsTotal: number,
  awaitingAssessmentsTotal: number
): ClientDashboardKpis {
  let verifiedClients = 0;
  let unverifiedClients = 0;
  let activeClients = 0;
  let suspendedClients = 0;
  let restrictedClients = 0;
  let deactivatedClients = 0;
  let premiumClients = 0;
  let freePlanClients = 0;
  let awaitingReviewClients = 0;
  let completedTasksTotal = 0;

  for (const row of rows) {
    if (row.emailVerified) verifiedClients += 1;
    else unverifiedClients += 1;

    if (row.accountStatus === 'active' || row.accountStatus === 'approved') activeClients += 1;
    if (row.accountStatus === 'suspended') suspendedClients += 1;
    if (row.accountStatus === 'restricted' || row.restrictedFeatures.length > 0) restrictedClients += 1;
    if (row.accountStatus === 'deactivated') deactivatedClients += 1;
    if (
      row.accountStatus === 'pending_approval' ||
      row.accountStatus === 'pending_review' ||
      row.requiresFurtherVerification
    ) {
      awaitingReviewClients += 1;
    }

    if (row.premiumActive) premiumClients += 1;
    else freePlanClients += 1;

    completedTasksTotal += row.completedTasksCount || 0;
  }

  return {
    totalClients: rows.length,
    verifiedClients,
    unverifiedClients,
    activeClients,
    suspendedClients,
    restrictedClients,
    deactivatedClients,
    premiumClients,
    freePlanClients,
    awaitingReviewClients,
    outstandingComplaints: outstandingComplaintsTotal,
    pendingWithdrawals: pendingWithdrawalsTotal,
    awaitingAssessmentsReview: awaitingAssessmentsTotal,
    completedTasksTotal,
  };
}

export function filterAndSortClients(
  rows: EnrichedClientRow[],
  filters: ClientDirectoryFilters
): EnrichedClientRow[] {
  const q = filters.search.trim().toLowerCase();
  const fromMs = filters.dateFrom ? new Date(filters.dateFrom).getTime() : NaN;
  const toMs = filters.dateTo ? new Date(filters.dateTo).getTime() + 86400000 : NaN;

  const filtered = rows.filter((row) => {
    if (q) {
      const hay = `${row.fullName} ${row.email} ${row.phone} ${row.uid} ${row.country}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (filters.status !== 'all') {
      if (filters.status === 'active') {
        if (row.accountStatus !== 'active' && row.accountStatus !== 'approved') return false;
      } else if (filters.status === 'restricted') {
        if (row.accountStatus !== 'restricted' && row.restrictedFeatures.length === 0) return false;
      } else if (row.accountStatus !== filters.status) {
        return false;
      }
    }

    if (filters.verification === 'verified' && !row.emailVerified) return false;
    if (filters.verification === 'unverified' && row.emailVerified) return false;
    if (filters.verification === 'flagged' && !row.requiresFurtherVerification) return false;

    if (filters.plan === 'premium' && !row.premiumActive) return false;
    if (filters.plan === 'free' && row.premiumActive) return false;

    if (filters.country !== 'all' && row.country !== filters.country) return false;

    if (filters.hasComplaints === 'yes' && row.openComplaintsCount <= 0) return false;
    if (filters.hasComplaints === 'no' && row.openComplaintsCount > 0) return false;

    if (filters.hasPendingWithdrawals === 'yes' && row.pendingWithdrawalsCount <= 0) return false;
    if (filters.hasPendingWithdrawals === 'no' && row.pendingWithdrawalsCount > 0) return false;

    if (filters.hasPendingPayments === 'yes' && row.pendingPaymentsCount <= 0) return false;
    if (filters.hasPendingPayments === 'no' && row.pendingPaymentsCount > 0) return false;

    const createdMs = new Date(row.createdAt).getTime();
    if (!Number.isNaN(fromMs) && !Number.isNaN(createdMs) && createdMs < fromMs) return false;
    if (!Number.isNaN(toMs) && !Number.isNaN(createdMs) && createdMs > toMs) return false;

    return true;
  });

  return filtered.sort((a, b) => {
    switch (filters.sortBy) {
      case 'createdAt_asc':
        return a.createdAt.localeCompare(b.createdAt);
      case 'name_asc':
        return a.fullName.localeCompare(b.fullName);
      case 'balance_desc':
        return b.availableBalance - a.availableBalance;
      case 'tasks_desc':
        return b.completedTasksCount - a.completedTasksCount;
      case 'lastLogin_desc':
        return (b.lastLoginAt || '').localeCompare(a.lastLoginAt || '');
      case 'createdAt_desc':
      default:
        return b.createdAt.localeCompare(a.createdAt);
    }
  });
}

export function canApproveRequest(
  request: Pick<AdminApprovalRequest, 'status' | 'requesterId'>,
  approverUid: string,
  hasApprovalPermission: boolean
): { allowed: boolean; reason?: string } {
  if (!hasApprovalPermission) {
    return { allowed: false, reason: 'Missing required high-risk approval permission.' };
  }
  if (request.status !== 'pending') {
    return { allowed: false, reason: `Request is already ${request.status}.` };
  }
  if (!approverUid || approverUid === request.requesterId) {
    return {
      allowed: false,
      reason: 'Dual-approval policy forbids approving your own request.',
    };
  }
  return { allowed: true };
}

export function requiresDualApproval(
  actionType: ApprovalActionType,
  amount: number | undefined,
  settings: WorkplaceSettingsDoc
): boolean {
  if (actionType === 'account_deletion_request') return settings.requireDualApprovalForDeletion;
  if (actionType === 'assessment_override') return settings.requireDualApprovalForAssessmentOverride;
  if (actionType === 'wallet_reversal') return settings.requireDualApprovalForReversal;
  if (actionType === 'wallet_debit') {
    return settings.requireDualApprovalForWalletDebit || Math.abs(amount || 0) >= settings.highValueAdjustmentThreshold;
  }
  if (actionType === 'wallet_credit' || actionType === 'wallet_correction' || actionType === 'high_value_withdrawal_override') {
    return Math.abs(amount || 0) >= settings.singleAdminAdjustmentLimit;
  }
  return true;
}

export function computeActiveRestrictedFeatures(
  restrictions: ClientAccountRestriction[],
  nowIso: string = new Date().toISOString()
): RestrictableFeature[] {
  const nowMs = new Date(nowIso).getTime();
  const featureSet = new Set<RestrictableFeature>();
  for (const r of restrictions) {
    if (r.status !== 'active') continue;
    if (r.expiresAt && new Date(r.expiresAt).getTime() <= nowMs) continue;
    for (const f of r.affectedFeatures || []) {
      featureSet.add(f);
    }
  }
  return Array.from(featureSet);
}

export function diffProfileFields(
  before: Record<string, string | undefined>,
  after: Record<string, string | undefined>,
  labels: Record<string, string>
): ProfileFieldDiff[] {
  const diffs: ProfileFieldDiff[] = [];
  const keys = Object.keys(labels);
  for (const key of keys) {
    const prev = (before[key] ?? '').trim();
    const next = (after[key] ?? '').trim();
    if (prev !== next) {
      diffs.push({
        field: key,
        label: labels[key],
        previousValue: prev || '(empty)',
        newValue: next || '(empty)',
      });
    }
  }
  return diffs;
}

export interface SecuritySignal {
  code: string;
  label: string;
  severity: 'info' | 'warning' | 'high';
  detail: string;
}

/**
 * Generates review signals only. Never asserts identity proof or confirmed fraud.
 */
export function evaluateSecuritySignals(input: {
  emailVerified: boolean;
  warningCount: number;
  failedWithdrawalsCount: number;
  suspiciousVideoCount: number;
  openComplaintsCount: number;
  phoneMatchesCount: number;
  requiresFurtherVerification: boolean;
}): SecuritySignal[] {
  const signals: SecuritySignal[] = [];

  if (!input.emailVerified) {
    signals.push({
      code: 'unverified_email',
      label: 'Email Not Verified',
      severity: 'info',
      detail: 'The client has not yet completed email verification.',
    });
  }
  if (input.requiresFurtherVerification) {
    signals.push({
      code: 'flagged_verification',
      label: 'Flagged for Verification Review',
      severity: 'warning',
      detail: 'An administrator requested additional account verification review.',
    });
  }
  if (input.phoneMatchesCount > 1) {
    signals.push({
      code: 'shared_phone_signal',
      label: 'Shared Phone Number Signal',
      severity: 'warning',
      detail: `Phone number appears on ${input.phoneMatchesCount} accounts. Manual review recommended (does not prove duplicate ownership).`,
    });
  }
  if (input.suspiciousVideoCount > 0) {
    signals.push({
      code: 'video_playback_flags',
      label: 'Assessment Playback Review Flags',
      severity: input.suspiciousVideoCount >= 2 ? 'high' : 'warning',
      detail: `${input.suspiciousVideoCount} video assessment submission(s) recorded playback anomalies requiring human review.`,
    });
  }
  if (input.failedWithdrawalsCount >= 2) {
    signals.push({
      code: 'repeated_failed_withdrawals',
      label: 'Repeated Failed Withdrawals',
      severity: 'warning',
      detail: `${input.failedWithdrawalsCount} failed withdrawal attempt(s) found in history.`,
    });
  }
  if (input.warningCount >= 2) {
    signals.push({
      code: 'multiple_warnings',
      label: 'Multiple Account Warnings',
      severity: 'warning',
      detail: `${input.warningCount} administrative warnings issued to this account.`,
    });
  }
  if (input.openComplaintsCount >= 3) {
    signals.push({
      code: 'elevated_complaints',
      label: 'High Open Complaint Volume',
      severity: 'info',
      detail: `${input.openComplaintsCount} active support complaints currently linked to this account.`,
    });
  }

  return signals;
}

export const CLIENT_PROFILE_FIELD_LABELS: Record<string, string> = {
  fullName: 'Full Name',
  phone: 'Phone Number',
  country: 'Country',
  institution: 'Organization / Institution',
  bio: 'Bio / Summary',
  preferredPaymentMethod: 'Preferred Payout Method',
  preferredPaymentAccount: 'Preferred Payout Account',
};

export function createDefaultClientManagementRecord(clientId: string) {
  return {
    clientId,
    planType: 'free' as const,
    premiumActive: false,
    premiumStatus: 'inactive' as const,
    registrationFeeWaived: false,
    activationFeeWaived: false,
    freeRegistrationGranted: false,
    discountPercent: 0,
    requiresFurtherVerification: false,
    deletionRequested: false,
    warningCount: 0,
    restrictedFeatures: [] as RestrictableFeature[],
    updatedAt: new Date().toISOString(),
  };
}
