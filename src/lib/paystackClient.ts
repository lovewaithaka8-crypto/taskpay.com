import { auth } from './firebase';
import { PaystackIntegrationStatus, PaystackPaymentConfig } from './types';

export const DEFAULT_PAYSTACK_CONFIG: PaystackPaymentConfig = {
  activationFeeKes: 50,
  withdrawalChargePercent: 25,
  activationRequired: true,
  paystackTransfersApproved: false,
  minWithdrawalKes: 100,
  maxWithdrawalKes: 150000,
  currency: 'KES',
};

export function normalizeClientKenyanPhone(raw: string): string | null {
  const compact = raw.replace(/[\s\-()]/g, '');
  if (/^\+254[17]\d{8}$/.test(compact)) return compact;
  if (/^254[17]\d{8}$/.test(compact)) return `+${compact}`;
  if (/^0[17]\d{8}$/.test(compact)) return `+254${compact.slice(1)}`;
  if (/^[17]\d{8}$/.test(compact)) return `+254${compact}`;
  return null;
}

export function previewWithdrawalKes(amountKes: number, chargePercent = 25) {
  const safeAmount = Number(amountKes);
  const safePercent = Math.min(Math.max(Number(chargePercent) || 0, 0), 90);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    return { requestedAmountKes: 0, chargePercent: safePercent, chargeAmountKes: 0, payableAmountKes: 0 };
  }
  const rounded = Number(safeAmount.toFixed(2));
  const chargeAmountKes = Number(((rounded * safePercent) / 100).toFixed(2));
  const payableAmountKes = Number(Math.max(0, rounded - chargeAmountKes).toFixed(2));
  return { requestedAmountKes: rounded, chargePercent: safePercent, chargeAmountKes, payableAmountKes };
}

export interface ApiErrorPayload {
  error: string;
  configurationRequired?: boolean;
  missingEnvVars?: string[];
  alreadyActivated?: boolean;
  status?: string;
  verified?: boolean;
}

export class PaystackApiError extends Error {
  httpStatus: number;
  configurationRequired: boolean;
  missingEnvVars: string[];
  payload: ApiErrorPayload;

  constructor(httpStatus: number, payload: ApiErrorPayload) {
    super(payload.error || 'Payment request failed.');
    this.httpStatus = httpStatus;
    this.configurationRequired = Boolean(payload.configurationRequired);
    this.missingEnvVars = Array.isArray(payload.missingEnvVars) ? payload.missingEnvVars : [];
    this.payload = payload;
  }
}

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

async function apiRequest<T>(path: string, options: { method?: 'GET' | 'POST'; body?: Record<string, unknown>; authRequired?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const authHeader = await getBearerHeader();
  if (options.authRequired && !authHeader['Authorization']) {
    throw new PaystackApiError(401, { error: 'Please sign in to continue.' });
  }
  Object.assign(headers, authHeader);

  const resp = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let parsed: Record<string, unknown> = {};
  try {
    parsed = (await resp.json()) as Record<string, unknown>;
  } catch {
    throw new PaystackApiError(resp.status, { error: 'Unexpected response from payment server.' });
  }
  if (!resp.ok) {
    throw new PaystackApiError(resp.status, parsed as unknown as ApiErrorPayload);
  }
  return parsed as unknown as T;
}

export async function fetchPaystackStatus(): Promise<{
  config: PaystackPaymentConfig;
  integration?: PaystackIntegrationStatus;
}> {
  return apiRequest('/api/payments/status', { method: 'GET' });
}

export async function initializeActivationPayment(phone: string): Promise<{
  reference: string;
  authorizationUrl: string;
  accessCode: string;
  amountKes: number;
  currency: string;
  phone: string;
}> {
  return apiRequest('/api/payments/initialize-activation', {
    method: 'POST',
    authRequired: true,
    body: { phone },
  });
}

export async function verifyActivationPayment(reference: string): Promise<{
  verified: boolean;
  alreadyProcessed?: boolean;
  status: string;
  reference: string;
  workplaceActivated: boolean;
  amountKes: number;
  currency: string;
}> {
  return apiRequest('/api/payments/verify-activation', {
    method: 'POST',
    authRequired: true,
    body: { reference },
  });
}

export async function adminVerifyPaymentReference(reference: string): Promise<{
  verified: boolean;
  alreadyProcessed?: boolean;
  status: string;
  reference: string;
  workplaceActivated: boolean;
  amountKes: number;
  currency: string;
}> {
  return apiRequest('/api/payments/admin/verify', {
    method: 'POST',
    authRequired: true,
    body: { reference },
  });
}

export async function requestPaystackWithdrawal(params: {
  amountKes: number;
  payoutChannel: 'mpesa' | 'bank';
  accountName: string;
  accountNumber: string;
  bankCode?: string;
}): Promise<{
  reference: string;
  status: string;
  requestedAmount: number;
  chargePercent: number;
  chargeAmount: number;
  payableAmount: number;
  currency: string;
}> {
  return apiRequest('/api/payments/withdrawals/request', {
    method: 'POST',
    authRequired: true,
    body: params,
  });
}

export async function reviewPaystackWithdrawal(params: {
  reference: string;
  action: 'approve' | 'reject' | 'initiate_transfer';
  reason?: string;
}): Promise<{
  reference: string;
  status: string;
  refundRestored?: boolean;
  transferCode?: string;
  transferReference?: string;
}> {
  return apiRequest('/api/payments/withdrawals/review', {
    method: 'POST',
    authRequired: true,
    body: params,
  });
}
