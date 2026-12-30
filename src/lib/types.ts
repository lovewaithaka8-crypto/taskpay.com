export type UserRole =
  | 'student'
  | 'client'
  | 'worker'
  | 'agent'
  | 'super_admin'
  | 'admin'
  | 'assignment_manager'
  | 'assignment_reviewer'
  | 'video_campaign_manager'
  | 'video_reviewer'
  | 'finance_officer'
  | 'support_agent'
  | 'verification_officer'
  | 'compliance_officer';

export type StaffRole = Exclude<UserRole, 'student' | 'client' | 'worker' | 'agent'>;

export type SelfSignupAccountType = 'student' | 'client' | 'worker';

export type AccountStatus =
  | 'pending_approval'
  | 'pending_review'
  | 'approved'
  | 'active'
  | 'rejected'
  | 'restricted'
  | 'suspended'
  | 'deactivated';

export type AssignmentStatus = 'draft' | 'open' | 'paused' | 'closed' | 'archived';

export type SubmissionStatus =
  | 'submitted'
  | 'under_review'
  | 'correction_required'
  | 'approved'
  | 'rejected'
  | 'paid';

export type VideoSourceType = 'direct_video' | 'youtube' | 'external_link';
export type VideoVerificationMode = 'playback_verified' | 'timer_assisted' | 'manual_review';
export type VideoCampaignStatus = 'draft' | 'active' | 'paused' | 'closed';
export type VideoSessionStatus = 'in_progress' | 'completed' | 'flagged' | 'expired';
export type VideoCompletionStatus = 'pending_review' | 'approved' | 'rejected' | 'paid';

export type WalletTxType =
  | 'assignment_reward'
  | 'video_reward'
  | 'referral_reward'
  | 'withdrawal'
  | 'withdrawal_reversal'
  | 'payout_failed_release'
  | 'collection_deposit'
  | 'refund'
  | 'conversion_fee'
  | 'admin_adjustment';

export type WalletTxStatus = 'pending' | 'completed' | 'reversed' | 'failed';

export type PaymentMethod =
  | 'mpesa'
  | 'airtel_money'
  | 'paystack'
  | 'flutterwave'
  | 'paypal'
  | 'equity_bank'
  | 'kcb_bank'
  | 'bank_transfer';

export type GatewayEnvironment = 'sandbox' | 'live';

export type GatewayIntegrationStatus =
  | 'awaiting_configuration'
  | 'sandbox_configured'
  | 'verification_pending'
  | 'live_active'
  | 'disabled';

export type GatewayAccountStatus =
  | 'pending_verification'
  | 'approved'
  | 'restricted'
  | 'suspended';

export type WithdrawalStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'rejected'
  | 'cancelled';

export type ReferralStatus = 'pending' | 'qualified' | 'approved' | 'rejected';

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'normal' | 'high';

export interface UserRecord {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  country?: string;
  role: UserRole;
  accountType?: 'student' | 'client' | 'worker' | 'agent';
  permissions?: string[];
  invitedBy?: string;
  accountStatus: AccountStatus;
  rejectionReason?: string;
  restrictedReason?: string;
  assignedAgentId?: string;
  emailVerified?: boolean;
  emailVerifiedStatus?: 'verified' | 'unverified';
  profileCompleted?: boolean;
  onboardingCompleted?: boolean;
  onboardingCompletedAt?: string;
  photoUrl?: string;
  workplaceActivated?: boolean;
  workplaceActivatedAt?: string;
  activationPaymentRef?: string;
  activationPhone?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SavedPayoutMethod {
  id: string;
  providerId: PaymentMethod;
  label: string;
  destinationCurrency: string;
  accountDetails: string;
  accountName?: string;
  verified: boolean;
  createdAt: string;
}

export interface StudentProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  country?: string;
  institution?: string;
  bio?: string;
  accountStatus: AccountStatus;
  referralCode: string;
  referredByCode?: string;
  preferredPaymentMethod?: string;
  preferredPaymentAccount?: string;
  savedPayoutMethods?: SavedPayoutMethod[];
  adminNotes?: string;
  workplaceActivated?: boolean;
  workplaceActivatedAt?: string;
  activationPaymentRef?: string;
  activationPhone?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface StaffProfile {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  role: StaffRole;
  permissions?: string[];
  paymentApprovalLimit?: number;
  active: boolean;
  invitedBy?: string;
  invitationId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface StaffInvitation {
  id: string;
  email: string;
  fullName?: string;
  role: StaffRole;
  permissions?: string[];
  paymentApprovalLimit?: number;
  token?: string;
  expiresAt?: string;
  expiresAtMs?: number;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  acceptedBy?: string;
  acceptedAt?: string;
  resentAt?: string;
  createdAt: string;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  requirements?: string;
  category: string;
  rewardAmount: number;
  currency: string;
  deadline?: string;
  maxSubmissions?: number;
  submissionCount?: number;
  attachmentUrl?: string;
  attachmentName?: string;
  status: AssignmentStatus;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AssignmentReservation {
  id: string;
  assignmentId: string;
  studentId: string;
  status: 'reserved' | 'submitted' | 'released' | 'expired';
  createdAt: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  assignmentTitle?: string;
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  notes?: string;
  fileUrl?: string;
  fileName?: string;
  rewardAmount: number;
  currency: string;
  status: SubmissionStatus;
  reviewerId?: string;
  reviewerFeedback?: string;
  rewardCredited: boolean;
  transactionId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface VideoCampaign {
  id: string;
  title: string;
  description?: string;
  sourceType: VideoSourceType;
  videoUrl: string;
  verificationMode: VideoVerificationMode;
  rewardAmount: number;
  currency: string;
  requiredWatchSeconds: number;
  maxParticipants?: number;
  participantCount?: number;
  startDate?: string;
  endDate?: string;
  status: VideoCampaignStatus;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export interface VideoSession {
  id: string;
  campaignId: string;
  studentId: string;
  watchedSeconds: number;
  requiredWatchSeconds: number;
  tabBlurCount?: number;
  seekSkipDetected?: boolean;
  playbackMethod?: string;
  status: VideoSessionStatus;
  startedAt: string;
  lastHeartbeatAt?: string;
}

export interface VideoCompletion {
  id: string;
  campaignId: string;
  campaignTitle?: string;
  sessionId: string;
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  watchedSeconds: number;
  requiredWatchSeconds: number;
  verificationMode?: string;
  tabBlurCount?: number;
  seekSkipDetected?: boolean;
  suspiciousFlag?: boolean;
  rewardAmount: number;
  currency: string;
  status: VideoCompletionStatus;
  reviewerId?: string;
  reviewerNotes?: string;
  rewardCredited: boolean;
  transactionId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Wallet {
  studentId: string;
  currency: string;
  availableBalance: number;
  pendingBalance: number;
  reservedBalance?: number;
  totalEarned: number;
  totalWithdrawn: number;
  totalAssignmentEarnings?: number;
  totalVideoEarnings?: number;
  totalReferralEarnings?: number;
  updatedAt?: string;
}

export interface WalletTransaction {
  id?: string;
  transactionId: string;
  studentId: string;
  amount: number;
  currency: string;
  originalAmount?: number;
  originalCurrency?: string;
  exchangeRate?: number;
  usdAmount?: number;
  feeAmount?: number;
  conversionFee?: number;
  netAmount?: number;
  provider?: string;
  providerReference?: string;
  auditReference?: string;
  type: WalletTxType;
  status: WalletTxStatus;
  description: string;
  reference: string;
  actorId?: string;
  createdAt: string;
}

export interface Withdrawal {
  id: string;
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  amount: number;
  fee: number;
  netAmount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  providerId?: string;
  destinationCurrency?: string;
  exchangeRate?: number;
  providerFee?: number;
  conversionFee?: number;
  estimatedDestinationAmount?: number;
  confirmedDestinationAmount?: number;
  accountDetails: string;
  status: WithdrawalStatus;
  paymentReference?: string;
  payoutTransactionId?: string;
  adminNotes?: string;
  rejectionReason?: string;
  failedReason?: string;
  fundsReserved?: boolean;
  approvedBy?: string;
  approvedAt?: string;
  processedBy?: string;
  paidConfirmedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Referral {
  id: string;
  referrerId: string;
  referredStudentId: string;
  referredStudentName?: string;
  referredStudentEmail?: string;
  referralCode: string;
  status: ReferralStatus;
  commissionAmount: number;
  currency: string;
  rewardCredited: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: string;
  read: boolean;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  subject: string;
  category: string;
  status: TicketStatus;
  priority: TicketPriority;
  assignedTo?: string;
  lastMessagePreview?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  body: string;
  createdAt: string;
}

export interface PlatformSettings {
  siteName: string;
  slogan: string;
  logoUrl: string;
  backgroundUrl: string;
  currency: string;
  supportEmail: string;
  supportPhone: string;
  registrationEnabled: boolean;
  manualApprovalRequired: boolean;
  assignmentsEnabled: boolean;
  videosEnabled: boolean;
  minWithdrawalAmount: number;
  maxWithdrawalAmount: number;
  withdrawalFee: number;
  dailyWithdrawalLimit: number;
  withdrawalProcessingTime: string;
  referralCommission: number;
  referralEnabled: boolean;
  maxUploadSizeMb: number;
  updatedAt?: string;
}

export interface LegalSettings {
  terms: string;
  privacy: string;
  guidelines: string;
  assignmentPolicy: string;
  videoPolicy: string;
  paymentPolicy: string;
  referralPolicy: string;
  emailTemplates?: Record<string, { subject: string; body: string }>;
  updatedAt?: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  createdAt: string;
}

export interface Testimonial {
  id: string;
  studentId?: string;
  authorName: string;
  institution?: string;
  quote: string;
  approved: boolean;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'reviewed' | 'resolved';
  createdAt: string;
}

export type PolicyCategoryKey =
  | 'general'
  | 'assignments'
  | 'videos'
  | 'financial'
  | 'referrals'
  | 'security'
  | 'support';

export type PolicyStatus = 'draft' | 'published' | 'archived';

export interface PolicyVersionEntry {
  version: string;
  updatedAt: string;
  updatedBy: string;
  note?: string;
  content: string;
}

export interface PlatformPolicy {
  id: string;
  policyId: string;
  title: string;
  slug: string;
  category: PolicyCategoryKey;
  summary: string;
  content: string;
  version: string;
  status: PolicyStatus;
  effectiveDate: string;
  lastUpdated: string;
  relatedSlugs?: string[];
  requiresReacceptance?: boolean;
  legalReviewNote?: string;
  versionHistory?: PolicyVersionEntry[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

export interface PolicyAcceptance {
  id: string;
  userId: string;
  uid?: string;
  email?: string;
  policyId: string;
  slug: string;
  policyTitle: string;
  version: string;
  policyVersion?: string;
  policyRevisionId?: string;
  accepted?: boolean;
  acceptedAt: string;
  source: 'registration' | 'reacceptance' | 'google_signup' | 'onboarding';
}

export type OnboardingProfileField = 'fullName' | 'phone' | 'country' | 'accountType';

export interface OnboardingSettings {
  enabled: boolean;
  requireEmailVerification: boolean;
  requireManualApproval: boolean;
  enforcePolicyUpdates: boolean;
  requiredProfileFields: OnboardingProfileField[];
  requiredPolicySlugs: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface OnboardingEvaluation {
  isClientRole: boolean;
  enabled: boolean;
  emailVerified: boolean;
  emailVerificationRequired: boolean;
  profileComplete: boolean;
  missingProfileFields: OnboardingProfileField[];
  policiesComplete: boolean;
  requiredPolicies: PlatformPolicy[];
  pendingPolicies: PlatformPolicy[];
  acceptedPolicyKeys: string[];
  accountStatus: AccountStatus;
  accountStatusOk: boolean;
  accountBlockedReason?: string;
  manualApprovalRequired: boolean;
  approvalComplete: boolean;
  allRequirementsMet: boolean;
  canAccessWorkplace: boolean;
  firstIncompleteStep: 1 | 2 | 3 | 4 | 5;
}

export interface PaymentGatewayConfig {
  id: string;
  name: string;
  providerType: 'mobile_money' | 'aggregator' | 'global_wallet' | 'bank';
  collectionsEnabled: boolean;
  withdrawalsEnabled: boolean;
  supportedCountries: string[];
  supportedCurrencies: string[];
  settlementCurrencies: string[];
  integrationStatus: GatewayIntegrationStatus;
  environment: GatewayEnvironment;
  accountStatus: GatewayAccountStatus;
  collectionFeePercent: number;
  collectionFeeFixedUsd: number;
  withdrawalFeePercent: number;
  withdrawalFeeFixedUsd: number;
  conversionFeePercent: number;
  minCollectionUsd: number;
  maxCollectionUsd: number;
  minWithdrawalUsd: number;
  maxWithdrawalUsd: number;
  apiDocumentationUrl?: string;
  capabilitiesNote: string;
  requiredEnvKeys: string[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface CurrencySettingsDoc {
  primaryCurrency: 'USD';
  currencySymbol: '$';
  collectionsEnabled: boolean;
  withdrawalsEnabled: boolean;
  supportedCurrencies: string[];
  defaultConversionSpreadPercent: number;
  highValuePayoutThresholdUsd: number;
  requireDualApprovalAboveUsd: number;
  exchangeRateSource: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface ExchangeRateRecord {
  id: string;
  baseCurrency: string;
  quoteCurrency: string;
  rate: number;
  source: string;
  status: 'active' | 'archived';
  updatedBy?: string;
  updatedAt: string;
}

export type CollectionCategory = 'client_deposit' | 'task_funding' | 'service_charge' | 'other';
export type PaymentTxStatus = 'initiated' | 'pending_verification' | 'confirmed' | 'failed' | 'reversed' | 'refunded';

export interface PaymentCollection {
  id: string;
  reference: string;
  idempotencyKey: string;
  payerId?: string;
  payerName: string;
  payerEmail: string;
  category: CollectionCategory;
  providerId: string;
  environment: GatewayEnvironment;
  originalAmount: number;
  originalCurrency: string;
  exchangeRate: number;
  usdAmount: number;
  providerFeeUsd: number;
  conversionFeeUsd: number;
  netUsdAmount: number;
  providerReference?: string;
  status: PaymentTxStatus;
  notes?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PaymentTransaction {
  id: string;
  reference: string;
  idempotencyKey: string;
  direction: 'collection' | 'payout' | 'refund';
  userId?: string;
  providerId: string;
  originalAmount: number;
  originalCurrency: string;
  exchangeRate: number;
  usdAmount: number;
  feeUsd: number;
  netUsdAmount: number;
  providerReference?: string;
  status: PaymentTxStatus;
  errorMessage?: string;
  auditReference?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PayoutTransaction {
  id: string;
  withdrawalId: string;
  studentId: string;
  studentName?: string;
  providerId: string;
  environment: GatewayEnvironment;
  usdAmount: number;
  providerFeeUsd: number;
  conversionFeeUsd: number;
  netUsdAmount: number;
  destinationCurrency: string;
  exchangeRate: number;
  estimatedDestinationAmount: number;
  confirmedDestinationAmount?: number;
  destinationAccount: string;
  providerReference?: string;
  batchId?: string;
  status: 'prepared' | 'submitted' | 'processing' | 'paid' | 'failed' | 'reversed';
  failureReason?: string;
  idempotencyKey: string;
  preparedBy?: string;
  confirmedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PaymentWebhookEvent {
  id: string;
  providerId: string;
  eventType: string;
  externalEventId: string;
  reference?: string;
  verified: boolean;
  status: 'received' | 'processed' | 'ignored_duplicate' | 'failed_verification';
  summary?: string;
  createdAt: string;
}

export interface GatewayBalanceRecord {
  id: string;
  providerId: string;
  currency: string;
  availableBalance: number;
  pendingBalance: number;
  usdEquivalent: number;
  source: 'verified_api' | 'manual_statement' | 'awaiting_verification';
  statementDate?: string;
  notes?: string;
  recordedBy?: string;
  updatedAt: string;
}

export interface GatewayReconciliationRecord {
  id: string;
  providerId: string;
  periodLabel: string;
  currency: string;
  providerTotal: number;
  ledgerTotalUsd: number;
  expectedProviderTotal?: number;
  varianceUsd: number;
  status: 'matched' | 'variance_detected' | 'under_investigation' | 'resolved';
  notes?: string;
  reconciledBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PaymentRefundRecord {
  id: string;
  collectionId: string;
  reference: string;
  providerId: string;
  originalAmount: number;
  originalCurrency: string;
  usdAmount: number;
  reason: string;
  providerRefundReference?: string;
  status: 'requested' | 'approved' | 'processing' | 'completed' | 'rejected' | 'failed';
  requestedBy: string;
  processedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface FinancialAuditLog {
  id: string;
  actorId: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  providerId?: string;
  usdAmount?: number;
  originalAmount?: number;
  originalCurrency?: string;
  reference?: string;
  details?: string;
  createdAt: string;
}

export interface PaystackPaymentConfig {
  activationFeeKes: number;
  withdrawalChargePercent: number;
  activationRequired: boolean;
  paystackTransfersApproved: boolean;
  minWithdrawalKes: number;
  maxWithdrawalKes: number;
  currency: 'KES';
  updatedAt?: string | null;
  updatedBy?: string;
}

export interface PaystackIntegrationStatus {
  paystackSecretConfigured: boolean;
  paystackPublicConfigured: boolean;
  paystackWebhookSecretConfigured: boolean;
  paystackTransfersEnabledEnv: boolean;
  paystackDvaEnabledEnv?: boolean;
  paystackAirtelEnabledEnv?: boolean;
  keyMode?: 'live' | 'test' | 'unconfigured';
  firebaseProjectIdConfigured: boolean;
  firebaseAdminFirestoreConfigured: boolean;
  appBaseUrlConfigured: boolean;
  appBaseUrl: string;
  missingEnvVars: string[];
  readyForLiveCollections: boolean;
  readyForLiveWithdrawals: boolean;
  readyForDva?: boolean;
}

export interface ActivationPaymentRecord {
  id: string;
  reference: string;
  userId: string;
  userEmail: string;
  userName?: string;
  phone: string;
  amountKes: number;
  amountSubunit: number;
  currency: string;
  provider: string;
  status: 'pending' | 'success' | 'failed' | 'cancelled' | 'failed_verification';
  paystackStatus?: string;
  paystackTransactionId?: string;
  channel?: string;
  failureReason?: string;
  verifiedServerSide: boolean;
  verifiedSource?: string;
  paidAt?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PaystackTransactionRecord {
  id: string;
  reference: string;
  userId: string;
  userEmail?: string;
  phone?: string;
  country?: string;
  type: 'workplace_activation' | 'withdrawal_request' | 'wallet_deposit' | 'dva_deposit' | string;
  provider: string;
  amountKes: number;
  amount?: number;
  chargeKes: number;
  netKes: number;
  currency: string;
  status: string;
  channel?: string;
  refundedAmount?: number;
  refundStatus?: string;
  paystackTransactionId?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DedicatedVirtualAccountRecord {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  customerCode: string;
  country: string;
  currency: string;
  preferredBank?: string;
  bankName?: string;
  bankSlug?: string;
  accountNumber?: string;
  accountNumberMasked?: string;
  accountName?: string;
  status: string;
  identificationStatus?: string;
  failureReason?: string;
  lastRequeriedAt?: string;
  assignedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WalletDepositRecord {
  id: string;
  reference: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  phone?: string;
  country: string;
  currency: string;
  amount: number;
  channel: string;
  flow: string;
  status: string;
  instructions?: string;
  expiresAt?: string;
  verifiedServerSide?: boolean;
  failureReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PaystackCountryChannel {
  id: 'mpesa_stk' | 'card' | 'airtel_money' | 'bank_transfer' | 'dedicated_virtual_account';
  label: string;
  description: string;
  paystackChannel: string;
  available: boolean;
  reason?: string;
}

export interface PaystackChannelsResponse {
  country: 'KE' | 'NG' | 'GH' | 'ZA';
  countryName: string;
  currency: 'KES' | 'NGN' | 'GHS' | 'ZAR';
  currencySymbol: string;
  minDeposit: number;
  maxDeposit: number;
  dvaEligible: boolean;
  channels: PaystackCountryChannel[];
  supportedCountries: Array<{
    country: 'KE' | 'NG' | 'GH' | 'ZA';
    countryName: string;
    currency: string;
    currencySymbol: string;
  }>;
  keyMode: 'live' | 'test' | 'unconfigured';
}

export interface PaystackReconciliationReport {
  id: string;
  gateway: string;
  checkedPaystackCount: number;
  checkedFirestoreCount: number;
  matchedCount: number;
  unmatchedInFirestore: Array<{ reference: string; currency: string; paystackAmount?: number; paystackStatus?: string; issue: string }>;
  unmatchedInPaystack: Array<{ reference: string; currency: string; firestoreAmount?: number; firestoreStatus?: string; issue: string }>;
  amountMismatches: Array<{ reference: string; currency: string; paystackAmount?: number; firestoreAmount?: number; issue: string }>;
  statusMismatches: Array<{ reference: string; currency: string; paystackStatus?: string; firestoreStatus?: string; issue: string }>;
  runByEmail?: string;
  createdAt: string;
}

export interface PaystackFinanceOverview {
  integration: PaystackIntegrationStatus;
  persistenceConfigured: boolean;
  metrics: {
    totalVerifiedDeposits: number;
    totalWithdrawals: number;
    pendingWithdrawals: number;
    successfulTransfers: number;
    failedTransactions: number;
    refundTotals: number;
    assignedDvas: number;
    webhookFailures: number;
  };
  latestReconciliation: PaystackReconciliationReport | null;
}

export interface PaystackWithdrawalRequest {
  id: string;
  reference: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  payoutChannel: 'mpesa' | 'bank';
  accountName?: string;
  bankCode?: string;
  destinationAccount: string;
  requestedAmountKes: number;
  chargePercent: number;
  chargeAmountKes: number;
  payableAmountKes: number;
  currency: string;
  status: 'pending_approval' | 'approved' | 'processing' | 'paid' | 'rejected' | 'failed' | 'reversed';
  fundsReserved?: boolean;
  refundRestored?: boolean;
  transferCode?: string;
  transferReference?: string;
  failureReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  paidAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface WalletLedgerEntry {
  id: string;
  userId: string;
  reference: string;
  type: string;
  direction: string;
  amountKes: number;
  chargeKes?: number;
  netKes?: number;
  currency: string;
  status: string;
  description: string;
  createdAt: string;
}

export interface PaystackWebhookEventRecord {
  id: string;
  eventType: string;
  reference?: string;
  externalId?: string;
  signatureVerified: boolean;
  status: string;
  error?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PaymentAuditLogRecord {
  id: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  reference?: string;
  targetType: string;
  targetId: string;
  amountKes?: number;
  details: string;
  createdAt: string;
}

export type MarketplaceTaskStatus =
  | 'draft'
  | 'published'
  | 'open'
  | 'proposal_pending'
  | 'under_review'
  | 'assigned'
  | 'accepted'
  | 'in_progress'
  | 'submitted'
  | 'under_client_review'
  | 'under_admin_review'
  | 'correction_requested'
  | 'resubmitted'
  | 'approved'
  | 'completed'
  | 'cancelled'
  | 'disputed';

export interface MarketplaceTask {
  id: string;
  title: string;
  category: string;
  description: string;
  instructions?: string;
  requiredSkills?: string[];
  workersRequired?: number;
  budget: number;
  currency: string;
  deadline?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  clientId: string;
  clientName?: string;
  clientEmail?: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  assignedWorkerEmail?: string;
  acceptedProposalId?: string;
  agreedAmount?: number;
  status: MarketplaceTaskStatus;
  proposalCount?: number;
  submissionVersion?: number;
  rewardCredited?: boolean;
  completedTxId?: string;
  platformFeeAmount?: number;
  workerNetAmount?: number;
  startedAt?: string;
  submittedAt?: string;
  reviewWindowEndsAt?: string;
  completedAt?: string;
  submissionNotes?: string;
  submissionFileUrl?: string;
  submissionFileName?: string;
  correctionNotes?: string;
  cancellationReason?: string;
  disputeReason?: string;
  disputedBy?: string;
  disputedAt?: string;
  adminNotes?: string;
  clientReviewId?: string;
  workerReviewId?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ProposalStatus = 'pending' | 'under_review' | 'accepted' | 'rejected' | 'withdrawn';

export interface TaskProposal {
  id: string;
  taskId: string;
  taskTitle: string;
  clientId: string;
  workerId: string;
  workerName: string;
  workerEmail?: string;
  proposedAmount: number;
  currency: string;
  estimatedDelivery: string;
  coverMessage: string;
  status: ProposalStatus;
  clientFeedback?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TaskSubmissionRecord {
  id: string;
  taskId: string;
  taskTitle: string;
  clientId: string;
  workerId: string;
  workerName?: string;
  version: number;
  notes: string;
  fileUrl?: string;
  fileName?: string;
  status: 'submitted' | 'resubmitted' | 'correction_requested' | 'approved';
  reviewerFeedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MarketplaceReview {
  id: string;
  taskId: string;
  taskTitle: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: 'client' | 'worker';
  revieweeId: string;
  revieweeName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ConnectConversation {
  id: string;
  subject: string;
  category: 'task' | 'support' | 'agent' | 'admin' | 'general';
  taskId?: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  participantRoles?: Record<string, string>;
  lastMessagePreview?: string;
  lastMessageAt?: string;
  lastSenderId?: string;
  unreadBy?: string[];
  flagged?: boolean;
  flagReason?: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ConnectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  body: string;
  attachmentUrl?: string;
  attachmentName?: string;
  createdAt: string;
}

export interface ApplicationPortalSettings {
  registrationOpen: boolean;
  clientApplicationsOpen: boolean;
  workerApplicationsOpen: boolean;
  agentApplicationsOpen: boolean;
  activationRequired: boolean;
  activationFeeKes: number;
  withdrawalChargePercent: number;
  platformCommissionPercent: number;
  adminReviewWindowMinutes: number;
  websiteName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  homepageBackgroundUrl: string;
  dashboardWallpaperUrl: string;
  brandAccentPrimary: string;
  brandAccentSecondary: string;
  announcementEnabled: boolean;
  announcementText: string;
  whatsappSupportNumber: string;
  supportEmail: string;
  footerNote: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type EmailDeliveryStatus =
  | 'queued'
  | 'processing'
  | 'sent_to_provider'
  | 'delivered'
  | 'bounced'
  | 'failed'
  | 'retry_scheduled'
  | 'skipped_preference'
  | 'skipped_disabled';

export interface EmailNotificationRecord {
  id: string;
  eventId: string;
  eventType: string;
  category: 'task' | 'submission' | 'payment' | 'account' | 'client' | 'admin';
  userId?: string;
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  status: EmailDeliveryStatus;
  attempts: number;
  maxRetries?: number;
  provider: string;
  providerMessageId?: string;
  lastError?: string;
  lastWebhookEvent?: string;
  nextRetryAt?: string | null;
  sentAt?: string;
  deliveredAt?: string;
  entityId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface EmailDeliveryLogRecord {
  id: string;
  eventId: string;
  eventType: string;
  recipientEmail: string;
  status: EmailDeliveryStatus;
  attempt: number;
  provider: string;
  providerMessageId?: string;
  httpStatus?: number | null;
  error?: string;
  source: 'engine' | 'retry_worker' | 'admin_retry' | 'webhook' | 'test';
  createdAt: string;
}

export interface EmailTemplateCatalogEntry {
  eventType: string;
  category: 'task' | 'submission' | 'payment' | 'account' | 'client' | 'admin';
  categoryLabel: string;
  label: string;
  description: string;
  mandatory: boolean;
  preferenceKey: 'mandatory' | 'taskUpdates' | 'platformUpdates' | 'marketingAnnouncements';
  audience: 'user' | 'client' | 'worker' | 'admin';
  defaultSubject: string;
  defaultHeading: string;
  defaultBody: string;
  defaultCtaLabel: string;
  defaultCtaPath: string;
}

export interface EmailTemplateRecord {
  id: string;
  eventType: string;
  category: string;
  label: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaPath: string;
  active: boolean;
  mandatory: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface EmailPreferencesRecord {
  userId: string;
  transactionalEmails: true;
  securityAlerts: true;
  paymentNotifications: true;
  taskUpdates: boolean;
  platformUpdates: boolean;
  marketingAnnouncements: boolean;
  updatedAt: string;
}

export interface EmailSystemSettingsRecord {
  senderName: string;
  senderEmail: string;
  supportEmail: string;
  autoNotificationsEnabled: boolean;
  maxRetries: number;
  retryBaseMinutes: number;
  adminAlertEmails: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface EmailProviderStatusRecord {
  provider: 'resend';
  resendApiKeyConfigured: boolean;
  resendFromEmailConfigured: boolean;
  resendWebhookSecretConfigured: boolean;
  firebaseAdminFirestoreConfigured: boolean;
  appBaseUrlConfigured: boolean;
  appBaseUrl: string;
  effectiveSenderEmail: string;
  missingEnvVars: string[];
  readyToSend: boolean;
  readyForWebhooks: boolean;
}




