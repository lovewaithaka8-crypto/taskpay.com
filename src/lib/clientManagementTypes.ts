export type RestrictableFeature =
  | 'login'
  | 'post_tasks'
  | 'submit_proposals'
  | 'video_assessments'
  | 'receive_payments'
  | 'request_withdrawals'
  | 'premium_features';

export type ClientPlanType = 'free' | 'standard' | 'premium';

export type RestrictionStatus = 'active' | 'lifted' | 'expired';

export interface ClientManagementRecord {
  clientId: string;
  planType: ClientPlanType;
  premiumActive: boolean;
  premiumStatus: 'inactive' | 'active' | 'suspended' | 'expired' | 'removed';
  premiumExpiresAt?: string;
  premiumGrantedBy?: string;
  premiumGrantedAt?: string;
  premiumNote?: string;
  registrationFeeWaived: boolean;
  activationFeeWaived: boolean;
  freeRegistrationGranted: boolean;
  discountPercent: number;
  requiresFurtherVerification: boolean;
  verificationFlagReason?: string;
  verificationFlaggedBy?: string;
  verificationFlaggedAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  deactivatedAt?: string;
  deactivationReason?: string;
  deactivatedBy?: string;
  deletionRequested: boolean;
  deletionRequestedAt?: string;
  deletionRequestReason?: string;
  deletionRequestId?: string;
  sessionRevokeRequestedAt?: string;
  sessionRevokeRequestedBy?: string;
  lastLoginAt?: string;
  warningCount: number;
  lastWarningAt?: string;
  lastWarningMessage?: string;
  restrictedFeatures: RestrictableFeature[];
  updatedAt: string;
  updatedBy?: string;
}

export interface ClientAccountRestriction {
  id: string;
  clientId: string;
  restrictionType: 'suspension' | 'feature_restriction' | 'deactivation' | 'warning';
  affectedFeatures: RestrictableFeature[];
  reasonCategory: string;
  reason: string;
  clientExplanation: string;
  effectiveAt: string;
  expiresAt?: string;
  status: RestrictionStatus;
  createdBy: string;
  createdByName: string;
  liftedBy?: string;
  liftedByName?: string;
  liftedAt?: string;
  liftReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileFieldDiff {
  field: string;
  label: string;
  previousValue: string;
  newValue: string;
}

export interface ClientProfileChangeEntry {
  id: string;
  clientId: string;
  changedBy: string;
  changedByName: string;
  changedByRole: string;
  reason: string;
  changes: ProfileFieldDiff[];
  createdAt: string;
}

export type AdminNoteCategory =
  | 'general'
  | 'verification'
  | 'finance'
  | 'compliance'
  | 'support'
  | 'risk';

export type AdminNotePriority = 'low' | 'normal' | 'high' | 'urgent';

export interface ClientAdminNote {
  id: string;
  clientId: string;
  noteText: string;
  category: AdminNoteCategory;
  priority: AdminNotePriority;
  createdBy: string;
  createdByName: string;
  createdByRole: string;
  createdAt: string;
  updatedAt: string;
}

export type InvestigationStatus = 'open' | 'under_review' | 'escalated' | 'resolved' | 'dismissed';

export type InvestigationSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface InvestigationEvidenceItem {
  id: string;
  summary: string;
  reference?: string;
  addedBy: string;
  addedByName: string;
  addedAt: string;
}

export interface ClientInvestigation {
  id: string;
  clientId: string;
  title: string;
  description: string;
  severity: InvestigationSeverity;
  status: InvestigationStatus;
  signals: string[];
  evidence: InvestigationEvidenceItem[];
  assignedToId?: string;
  assignedToName?: string;
  openedBy: string;
  openedByName: string;
  resolutionSummary?: string;
  closedBy?: string;
  closedByName?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientSecurityEvent {
  id: string;
  clientId: string;
  eventType:
    | 'login'
    | 'password_reset_triggered'
    | 'verification_resent'
    | 'session_revocation_requested'
    | 'account_suspended'
    | 'account_restricted'
    | 'account_reactivated'
    | 'account_deactivated'
    | 'account_restored'
    | 'deletion_requested'
    | 'verification_flagged'
    | 'warning_issued'
    | 'investigation_opened'
    | 'risk_signal_detected';
  summary: string;
  severity: 'info' | 'warning' | 'high';
  actorId: string;
  actorName: string;
  actorRole: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export type ClientActivityCategory =
  | 'account'
  | 'profile'
  | 'wallet'
  | 'task'
  | 'proposal'
  | 'video_assessment'
  | 'premium'
  | 'complaint'
  | 'review'
  | 'security'
  | 'admin';

export interface ClientActivityEvent {
  id: string;
  clientId: string;
  category: ClientActivityCategory;
  action: string;
  description: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  visibleToClient: boolean;
  referenceId?: string;
  createdAt: string;
}

export interface ClientReportExport {
  id: string;
  exportType:
    | 'clients_directory_csv'
    | 'client_profile_print'
    | 'client_transactions_csv'
    | 'audit_logs_csv'
    | 'approvals_csv';
  format: 'csv' | 'print_pdf';
  rowCount: number;
  filterSummary: string;
  targetClientId?: string;
  exportedBy: string;
  exportedByName: string;
  exportedByRole: string;
  createdAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType:
    | 'client'
    | 'wallet'
    | 'restriction'
    | 'entitlement'
    | 'approval'
    | 'investigation'
    | 'note'
    | 'task'
    | 'assessment'
    | 'complaint'
    | 'communication'
    | 'report'
    | 'settings';
  targetId: string;
  targetClientId?: string;
  reason: string;
  details: string;
  beforeSnapshot?: string;
  afterSnapshot?: string;
  createdAt: string;
}

export type ApprovalActionType =
  | 'wallet_credit'
  | 'wallet_debit'
  | 'wallet_correction'
  | 'wallet_reversal'
  | 'assessment_override'
  | 'account_deletion_request'
  | 'high_value_withdrawal_override'
  | 'bulk_entitlement_grant';

export type ApprovalRequestStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';

export interface AdminApprovalRequest {
  id: string;
  actionType: ApprovalActionType;
  targetClientId: string;
  targetClientName: string;
  targetClientEmail: string;
  amount?: number;
  currency?: string;
  reason: string;
  reference?: string;
  payloadSummary: string;
  payloadData?: Record<string, string | number | boolean>;
  status: ApprovalRequestStatus;
  requesterId: string;
  requesterName: string;
  requesterRole: string;
  approverId?: string;
  approverName?: string;
  approverRole?: string;
  decisionNote?: string;
  decidedAt?: string;
  executedAt?: string;
  executionError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkplaceSettingsDoc {
  restrictionReasons: string[];
  highValueAdjustmentThreshold: number;
  singleAdminAdjustmentLimit: number;
  requireDualApprovalForWalletDebit: boolean;
  requireDualApprovalForReversal: boolean;
  requireDualApprovalForDeletion: boolean;
  requireDualApprovalForAssessmentOverride: boolean;
  retentionPolicyMonths: number;
  communicationTemplates: Array<{
    id: string;
    label: string;
    subject: string;
    body: string;
  }>;
  updatedAt: string;
  updatedBy?: string;
}

export interface EnrichedClientRow {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  photoUrl?: string;
  role: string;
  accountStatus: string;
  emailVerified: boolean;
  workplaceActivated: boolean;
  planType: ClientPlanType;
  premiumActive: boolean;
  premiumStatus: string;
  premiumExpiresAt?: string;
  requiresFurtherVerification: boolean;
  deletionRequested: boolean;
  restrictedFeatures: RestrictableFeature[];
  availableBalance: number;
  pendingBalance: number;
  currency: string;
  completedTasksCount: number;
  pendingWithdrawalsCount: number;
  openComplaintsCount: number;
  awaitingAssessmentsCount: number;
  pendingPaymentsCount: number;
  createdAt: string;
  lastLoginAt?: string;
}

export interface ClientDirectoryFilters {
  search: string;
  status: string;
  verification: 'all' | 'verified' | 'unverified' | 'flagged';
  plan: 'all' | 'premium' | 'free';
  country: string;
  hasComplaints: 'all' | 'yes' | 'no';
  hasPendingWithdrawals: 'all' | 'yes' | 'no';
  hasPendingPayments: 'all' | 'yes' | 'no';
  dateFrom: string;
  dateTo: string;
  sortBy:
    | 'createdAt_desc'
    | 'createdAt_asc'
    | 'name_asc'
    | 'balance_desc'
    | 'tasks_desc'
    | 'lastLogin_desc';
}

export interface ClientDashboardKpis {
  totalClients: number;
  verifiedClients: number;
  unverifiedClients: number;
  activeClients: number;
  suspendedClients: number;
  restrictedClients: number;
  deactivatedClients: number;
  premiumClients: number;
  freePlanClients: number;
  awaitingReviewClients: number;
  outstandingComplaints: number;
  pendingWithdrawals: number;
  awaitingAssessmentsReview: number;
  completedTasksTotal: number;
}
