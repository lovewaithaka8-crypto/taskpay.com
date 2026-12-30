import { auth } from './firebase';

export type RegistrationStatus = 'open' | 'closed' | 'suspended' | 'invitation_only';
export type RegistrationMode = 'free' | 'paid';
export type PremiumEnforcementStage =
  | 'during_registration'
  | 'after_registration'
  | 'before_workspace'
  | 'before_posting_tasks'
  | 'before_submitting_proposals'
  | 'before_premium_features'
  | 'after_free_period'
  | 'manual';
export type WithdrawalFeeType = 'percentage' | 'fixed' | 'combined';

export interface CurrencyFeeRule {
  feeType: WithdrawalFeeType;
  percentageFee: number;
  fixedFee: number;
  minFee: number;
  maxFee: number;
  minWithdrawal: number;
  maxWithdrawal: number;
}

export interface CommercialSettings {
  registrationStatus: RegistrationStatus;
  registrationMode: RegistrationMode;
  activationFeeKes: number;
  activationCurrency: 'KES';
  registrationSuspensionMessage: string;
  premiumEnabled: boolean;
  premiumIsFree: boolean;
  premiumPriceKes: number;
  premiumCurrency: 'KES' | 'NGN' | 'GHS' | 'ZAR';
  premiumDurationDays: number;
  premiumAutoRenewEnabled: boolean;
  enforcementStage: PremiumEnforcementStage;
  freePeriodDays: number;
  manualEnforcementNote: string;
  withdrawalFeeMandatoryDefault: boolean;
  withdrawalFeeType: WithdrawalFeeType;
  withdrawalPercentageFee: number;
  withdrawalFixedFee: number;
  withdrawalMinFee: number;
  withdrawalMaxFee: number;
  minWithdrawalAmount: number;
  maxWithdrawalAmount: number;
  currencyFees: Record<string, CurrencyFeeRule>;
  globalFreeRegistration: boolean;
  globalFreePremium: boolean;
  globalFreePremiumExpiresAt: string | null;
  updatedAt?: string;
  updatedByEmail?: string;
}

export interface CommercialAccessGrant {
  id: string;
  grantType: 'free_registration' | 'free_premium' | 'temporary_premium';
  scope: 'individual' | 'all_customers';
  targetUserId?: string;
  targetEmail?: string;
  status: string;
  expiresAt?: string | null;
  reason: string;
  grantedByEmail?: string;
  revokedReason?: string;
  createdAt: string;
}

export interface PremiumSubscriptionRecord {
  id: string;
  userId: string;
  userEmail?: string;
  status: string;
  source: string;
  paymentVerified: boolean;
  lastPaymentRef?: string;
  expiresAt?: string | null;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CommercialAuditLogRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetId: string;
  reason: string;
  changes: Array<{ field: string; previousValue: unknown; newValue: unknown }>;
  createdAt: string;
}

async function req<T>(path: string, opts: { method?: 'GET' | 'POST'; body?: Record<string, unknown>; authRequired?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (user) {
    headers['Authorization'] = `Bearer ${await user.getIdToken()}`;
  } else if (opts.authRequired) {
    throw new Error('Please sign in to continue.');
  }
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data['error'] === 'string' ? data['error'] : 'Commercial control request failed.');
  }
  return data as unknown as T;
}

export function fetchPublicCommercialPolicy() {
  return req<Partial<CommercialSettings>>('/api/commercial/policy', { method: 'GET' });
}

export function previewCommercialWithdrawalFee(amount: number, currency: string) {
  return req<{
    requestedAmount: number;
    currency: string;
    feeType: WithdrawalFeeType;
    appliedFee: number;
    payableAmount: number;
    effectivePercent: number;
    isZeroFee: boolean;
  }>('/api/commercial/withdrawal-preview', { method: 'POST', body: { amount, currency } });
}

export function fetchAdminCommercialControl() {
  return req<{
    settings: CommercialSettings;
    subscriptions: PremiumSubscriptionRecord[];
    grants: CommercialAccessGrant[];
    auditLogs: CommercialAuditLogRecord[];
    transactions: Array<Record<string, unknown>>;
    persistenceConfigured: boolean;
  }>('/api/commercial/admin/settings', { method: 'GET', authRequired: true });
}

export function saveAdminCommercialSettings(settings: CommercialSettings, reason: string) {
  return req<{ settings: CommercialSettings; changesCount: number }>('/api/commercial/admin/settings', {
    method: 'POST',
    authRequired: true,
    body: { settings, reason },
  });
}

export function createCommercialAccessGrant(params: {
  grantType: 'free_registration' | 'free_premium' | 'temporary_premium';
  scope: 'individual' | 'all_customers';
  targetEmail?: string;
  targetUserId?: string;
  expiresAt?: string | null;
  reason: string;
}) {
  return req<CommercialAccessGrant>('/api/commercial/admin/grants', {
    method: 'POST',
    authRequired: true,
    body: params,
  });
}

export function revokeCommercialAccessGrant(grantId: string, reason: string) {
  return req<{ id: string; status: string }>('/api/commercial/admin/grants/revoke', {
    method: 'POST',
    authRequired: true,
    body: { grantId, reason },
  });
}

export function manageCustomerPremium(params: {
  userId?: string;
  email?: string;
  action: 'activate' | 'extend' | 'expire';
  days?: number;
  reason: string;
}) {
  return req<{ userId: string; status: string; expiresAt: string | null }>('/api/commercial/admin/premium/manage', {
    method: 'POST',
    authRequired: true,
    body: params,
  });
}
