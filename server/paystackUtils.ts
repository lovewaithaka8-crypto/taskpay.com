import crypto from 'node:crypto';

export const DEFAULT_ACTIVATION_FEE_KES = 50;
export const DEFAULT_WITHDRAWAL_CHARGE_PERCENT = 25;
export const PAYMENT_REFERENCE_REGEX = /^[a-zA-Z0-9_-]{6,100}$/;

/**
 * Validates and normalizes Kenyan mobile numbers to E.164 (+2547XXXXXXXX or +2541XXXXXXXX).
 */
export function normalizeKenyanPhone(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const compact = raw.replace(/[\s\-()]/g, '');
  if (/^\+254[17]\d{8}$/.test(compact)) return compact;
  if (/^254[17]\d{8}$/.test(compact)) return `+${compact}`;
  if (/^0[17]\d{8}$/.test(compact)) return `+254${compact.slice(1)}`;
  if (/^[17]\d{8}$/.test(compact)) return `+254${compact}`;
  return null;
}

export function isValidPaymentReference(ref: string): boolean {
  return typeof ref === 'string' && PAYMENT_REFERENCE_REGEX.test(ref);
}

export function generatePaymentReference(
  prefix: 'TP-ACT' | 'TP-WD' | 'TP-DEP' | 'TP-RFD' | 'TP-DVA' = 'TP-ACT'
): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export function buildWebhookEventId(eventType: string, reference: string, externalId?: string | number): string {
  const raw = `${eventType}|${reference}|${externalId ?? ''}`;
  return `wh_${crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32)}`;
}

export const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300;

export interface WebhookSignatureCheckResult {
  valid: boolean;
  format: 'paystack_v1' | 'legacy_x_paystack' | 'none';
  timestamp?: number;
  reason?: string;
}

function timingSafeHexEqual(receivedHex: string, expectedHex: string): boolean {
  const cleanReceived = receivedHex.trim().toLowerCase();
  const cleanExpected = expectedHex.trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(cleanReceived) || cleanReceived.length !== cleanExpected.length) {
    return false;
  }
  const a = Buffer.from(cleanReceived, 'hex');
  const b = Buffer.from(cleanExpected, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies the current Paystack-Signature header format (t=<unix>,v1=<hex>,v1=<hex>...)
 * against `${timestamp}.${rawBody}` with HMAC-SHA512 and a 300-second timestamp tolerance.
 */
export function verifyVersionedPaystackSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  signingSecret: string | undefined,
  options?: { nowSeconds?: number; toleranceSeconds?: number }
): WebhookSignatureCheckResult {
  if (!signingSecret) {
    return { valid: false, format: 'paystack_v1', reason: 'Webhook signing secret is missing.' };
  }
  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return { valid: false, format: 'paystack_v1', reason: 'Missing Paystack-Signature header.' };
  }

  const parts = signatureHeader
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  let timestampStr: string | undefined;
  const v1Signatures: string[] = [];

  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim().toLowerCase();
    const val = part.slice(eqIdx + 1).trim();
    if (key === 't' && !timestampStr) {
      timestampStr = val;
    } else if (key === 'v1' && val) {
      v1Signatures.push(val);
    }
  }

  if (!timestampStr || !/^\d+$/.test(timestampStr)) {
    return { valid: false, format: 'paystack_v1', reason: 'Invalid or missing signature timestamp.' };
  }
  if (v1Signatures.length === 0) {
    return { valid: false, format: 'paystack_v1', reason: 'No v1 signature found in Paystack-Signature header.' };
  }

  const timestamp = Number(timestampStr);
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options?.toleranceSeconds ?? WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS;
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > tolerance) {
    return {
      valid: false,
      format: 'paystack_v1',
      timestamp,
      reason: `Webhook timestamp outside ${tolerance}-second tolerance window.`,
    };
  }

  const rawBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
  const signedPayload = Buffer.concat([Buffer.from(`${timestampStr}.`, 'utf8'), rawBuf]);
  const expected = crypto.createHmac('sha512', signingSecret).update(signedPayload).digest('hex');

  const matched = v1Signatures.some((sig) => timingSafeHexEqual(sig, expected));
  if (!matched) {
    return {
      valid: false,
      format: 'paystack_v1',
      timestamp,
      reason: 'No v1 signature matched the raw request payload.',
    };
  }
  return { valid: true, format: 'paystack_v1', timestamp };
}

/**
 * Validates Paystack HMAC-SHA512 webhook signature using constant-time comparison.
 * Supports legacy x-paystack-signature raw digest format.
 */
export function verifyPaystackSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  signingSecret: string | undefined
): boolean {
  if (!signatureHeader || !signingSecret) return false;
  const rawBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
  const expected = crypto.createHmac('sha512', signingSecret).update(rawBuf).digest('hex');
  return timingSafeHexEqual(signatureHeader, expected);
}

/**
 * Verifies either the current Paystack-Signature (t=...,v1=...) header (preferred)
 * or the legacy x-paystack-signature header.
 */
export function verifyAnyPaystackWebhookSignature(params: {
  rawBody: Buffer | string;
  paystackSignatureHeader?: string;
  legacySignatureHeader?: string;
  signingSecret?: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): WebhookSignatureCheckResult {
  if (!params.signingSecret) {
    return { valid: false, format: 'none', reason: 'Webhook signing secret is not configured.' };
  }
  if (params.paystackSignatureHeader && params.paystackSignatureHeader.trim()) {
    return verifyVersionedPaystackSignature(
      params.rawBody,
      params.paystackSignatureHeader,
      params.signingSecret,
      { nowSeconds: params.nowSeconds, toleranceSeconds: params.toleranceSeconds }
    );
  }
  if (params.legacySignatureHeader && params.legacySignatureHeader.trim()) {
    const ok = verifyPaystackSignature(params.rawBody, params.legacySignatureHeader, params.signingSecret);
    return ok
      ? { valid: true, format: 'legacy_x_paystack' }
      : { valid: false, format: 'legacy_x_paystack', reason: 'Invalid legacy x-paystack-signature.' };
  }
  return { valid: false, format: 'none', reason: 'Missing Paystack-Signature header.' };
}

export interface PaystackVerificationInput {
  paystackStatus?: string;
  paystackReference?: string;
  paystackCurrency?: string;
  paystackAmountSubunit?: number;
  paystackMetadataUserId?: string;
  expectedReference: string;
  expectedCurrency: string;
  expectedAmountSubunit: number;
  expectedUserId: string;
  storedRecordUserId?: string;
}

export interface PaystackVerificationOutcome {
  valid: boolean;
  reason?: string;
}

/**
 * Strictly validates a Paystack verify API response against server-side expected values.
 */
export function validateActivationVerification(
  input: PaystackVerificationInput
): PaystackVerificationOutcome {
  if (!isValidPaymentReference(input.expectedReference)) {
    return { valid: false, reason: 'Invalid payment reference format.' };
  }
  if (input.storedRecordUserId && input.storedRecordUserId !== input.expectedUserId) {
    return { valid: false, reason: 'Payment reference does not belong to this user.' };
  }
  if (input.paystackMetadataUserId && input.paystackMetadataUserId !== input.expectedUserId) {
    return { valid: false, reason: 'Payment metadata user mismatch.' };
  }
  if (input.paystackReference !== input.expectedReference) {
    return { valid: false, reason: 'Paystack reference mismatch.' };
  }
  if ((input.paystackStatus || '').toLowerCase() !== 'success') {
    return {
      valid: false,
      reason: `Payment is not successful (status: ${input.paystackStatus || 'unknown'}).`,
    };
  }
  if ((input.paystackCurrency || '').toUpperCase() !== input.expectedCurrency.toUpperCase()) {
    return {
      valid: false,
      reason: `Currency mismatch (expected ${input.expectedCurrency}, got ${input.paystackCurrency || 'unknown'}).`,
    };
  }
  if (
    !Number.isFinite(input.paystackAmountSubunit) ||
    Math.round(Number(input.paystackAmountSubunit)) !== Math.round(input.expectedAmountSubunit)
  ) {
    return {
      valid: false,
      reason: `Amount mismatch (expected ${input.expectedAmountSubunit}, got ${input.paystackAmountSubunit}).`,
    };
  }
  return { valid: true };
}

export interface WithdrawalBreakdown {
  requestedAmount: number;
  chargePercent: number;
  chargeAmount: number;
  payableAmount: number;
}

/**
 * Computes exact withdrawal fee breakdown (default 25% charge).
 * Example: KSh 1,000 requested -> KSh 250 charge -> KSh 750 payable.
 */
export function calculateWithdrawalBreakdown(
  requestedAmount: number,
  chargePercent: number = DEFAULT_WITHDRAWAL_CHARGE_PERCENT
): WithdrawalBreakdown {
  const safeAmount = Number(requestedAmount);
  const safePercent = Math.min(Math.max(Number(chargePercent) || 0, 0), 90);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    return {
      requestedAmount: 0,
      chargePercent: safePercent,
      chargeAmount: 0,
      payableAmount: 0,
    };
  }
  const roundedAmount = Number(safeAmount.toFixed(2));
  const chargeAmount = Number(((roundedAmount * safePercent) / 100).toFixed(2));
  const payableAmount = Number(Math.max(0, roundedAmount - chargeAmount).toFixed(2));
  return {
    requestedAmount: roundedAmount,
    chargePercent: safePercent,
    chargeAmount,
    payableAmount,
  };
}

export type PaystackKeyMode = 'live' | 'test' | 'unconfigured';

export function detectPaystackKeyMode(secretKey: string | undefined, publicKey?: string): PaystackKeyMode {
  const secret = (secretKey || '').trim();
  if (secret.startsWith('sk_live_')) return 'live';
  if (secret.startsWith('sk_test_')) return 'test';
  const pub = (publicKey || '').trim();
  if (pub.startsWith('pk_live_')) return 'live';
  if (pub.startsWith('pk_test_')) return 'test';
  return 'unconfigured';
}

export function maskAccountNumber(raw: string | undefined): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}

export type SupportedCountryCode = 'KE' | 'NG' | 'GH' | 'ZA';

export interface CountryChannelOption {
  id: 'mpesa_stk' | 'card' | 'airtel_money' | 'bank_transfer' | 'dedicated_virtual_account';
  label: string;
  description: string;
  paystackChannel: string;
  available: boolean;
  reason?: string;
}

export interface CountryPaymentSupport {
  country: SupportedCountryCode;
  countryName: string;
  currency: 'KES' | 'NGN' | 'GHS' | 'ZAR';
  currencySymbol: string;
  minDeposit: number;
  maxDeposit: number;
  dvaEligible: boolean;
  channels: CountryChannelOption[];
}

export interface ChannelFeatureFlags {
  paystackReady: boolean;
  airtelEnabled: boolean;
  dvaEnabled: boolean;
  enabledCurrencies?: string[];
}

export function getCountryPaymentMatrix(
  countryRaw: string | undefined,
  flags: ChannelFeatureFlags
): CountryPaymentSupport {
  const code = String(countryRaw || 'KE').toUpperCase();
  const baseUnavailable = !flags.paystackReady ? 'Awaiting Paystack server configuration.' : undefined;
  const allowCurrency = (curr: string) =>
    !flags.enabledCurrencies || flags.enabledCurrencies.length === 0 || flags.enabledCurrencies.includes(curr);

  if (code === 'NG') {
    const ngnOk = allowCurrency('NGN');
    return {
      country: 'NG',
      countryName: 'Nigeria',
      currency: 'NGN',
      currencySymbol: '₦',
      minDeposit: 100,
      maxDeposit: 5_000_000,
      dvaEligible: true,
      channels: [
        {
          id: 'dedicated_virtual_account',
          label: 'Dedicated Virtual Account',
          description: 'Bank transfer into your assigned Nigerian virtual account.',
          paystackChannel: 'dedicated_nuban',
          available: flags.paystackReady && flags.dvaEnabled && ngnOk,
          reason: !flags.paystackReady
            ? baseUnavailable
            : !ngnOk
            ? 'NGN is not enabled on this merchant account.'
            : !flags.dvaEnabled
            ? 'Paystack DVA approval required (PAYSTACK_DVA_ENABLED="true").'
            : undefined,
        },
        {
          id: 'bank_transfer',
          label: 'Pay with Bank Transfer',
          description: 'One-time Paystack bank transfer checkout.',
          paystackChannel: 'bank_transfer',
          available: flags.paystackReady && ngnOk,
          reason: baseUnavailable || (!ngnOk ? 'NGN is not enabled on this merchant account.' : undefined),
        },
        {
          id: 'card',
          label: 'Visa / Mastercard / Verve',
          description: 'Instant card checkout powered by Paystack.',
          paystackChannel: 'card',
          available: flags.paystackReady && ngnOk,
          reason: baseUnavailable || (!ngnOk ? 'NGN is not enabled on this merchant account.' : undefined),
        },
      ],
    };
  }

  if (code === 'GH') {
    const ghsOk = allowCurrency('GHS');
    return {
      country: 'GH',
      countryName: 'Ghana',
      currency: 'GHS',
      currencySymbol: 'GH₵',
      minDeposit: 5,
      maxDeposit: 50_000,
      dvaEligible: false,
      channels: [
        {
          id: 'card',
          label: 'Visa / Mastercard',
          description: 'Card deposit via Paystack Checkout.',
          paystackChannel: 'card',
          available: flags.paystackReady && ghsOk,
          reason: baseUnavailable || (!ghsOk ? 'GHS is not enabled on this merchant account.' : undefined),
        },
        {
          id: 'bank_transfer',
          label: 'Mobile Money / Checkout',
          description: 'Paystack-supported Ghanaian checkout channels.',
          paystackChannel: 'mobile_money',
          available: flags.paystackReady && ghsOk,
          reason: baseUnavailable || (!ghsOk ? 'GHS is not enabled on this merchant account.' : undefined),
        },
      ],
    };
  }

  if (code === 'ZA') {
    const zarOk = allowCurrency('ZAR');
    return {
      country: 'ZA',
      countryName: 'South Africa',
      currency: 'ZAR',
      currencySymbol: 'R',
      minDeposit: 10,
      maxDeposit: 100_000,
      dvaEligible: false,
      channels: [
        {
          id: 'card',
          label: 'Visa / Mastercard',
          description: 'Card deposit via Paystack Checkout.',
          paystackChannel: 'card',
          available: flags.paystackReady && zarOk,
          reason: baseUnavailable || (!zarOk ? 'ZAR is not enabled on this merchant account.' : undefined),
        },
      ],
    };
  }

  // Default: Kenya (KES) — NEVER advertise Nigerian-style DVAs for Kenya!
  const kesOk = allowCurrency('KES');
  return {
    country: 'KE',
    countryName: 'Kenya',
    currency: 'KES',
    currencySymbol: 'KSh',
    minDeposit: 10,
    maxDeposit: 250_000,
    dvaEligible: false,
    channels: [
      {
        id: 'mpesa_stk',
        label: 'M-PESA STK Push',
        description: 'Receive an instant M-PESA PIN prompt on your phone.',
        paystackChannel: 'mobile_money',
        available: flags.paystackReady && kesOk,
        reason: baseUnavailable || (!kesOk ? 'KES is not enabled on this merchant account.' : undefined),
      },
      {
        id: 'card',
        label: 'Visa / Mastercard',
        description: 'Secure hosted card checkout powered by Paystack.',
        paystackChannel: 'card',
        available: flags.paystackReady && kesOk,
        reason: baseUnavailable || (!kesOk ? 'KES is not enabled on this merchant account.' : undefined),
      },
      {
        id: 'airtel_money',
        label: 'Airtel Money',
        description: 'Available once enabled on your Paystack Kenya merchant account.',
        paystackChannel: 'mobile_money',
        available: flags.paystackReady && flags.airtelEnabled && kesOk,
        reason: !flags.paystackReady
          ? baseUnavailable
          : !kesOk
          ? 'KES is not enabled on this merchant account.'
          : !flags.airtelEnabled
          ? 'Airtel Money is not enabled on this Paystack merchant account.'
          : undefined,
      },
      {
        id: 'dedicated_virtual_account',
        label: 'Dedicated Virtual Account',
        description: 'Only supported by Paystack for approved Nigerian (NGN) bank accounts.',
        paystackChannel: 'dedicated_nuban',
        available: false,
        reason: 'Paystack Dedicated Virtual Accounts are not available for Kenya / KES.',
      },
    ],
  };
}

export function normalizePhoneForCountry(raw: string, country: SupportedCountryCode): string | null {
  if (typeof raw !== 'string') return null;
  if (country === 'KE') return normalizeKenyanPhone(raw);
  const compact = raw.replace(/[\s\-()]/g, '');
  if (country === 'NG') {
    if (/^\+234\d{10}$/.test(compact)) return compact;
    if (/^234\d{10}$/.test(compact)) return `+${compact}`;
    if (/^0\d{10}$/.test(compact)) return `+234${compact.slice(1)}`;
    return null;
  }
  if (country === 'GH') {
    if (/^\+233\d{9}$/.test(compact)) return compact;
    if (/^233\d{9}$/.test(compact)) return `+${compact}`;
    if (/^0\d{9}$/.test(compact)) return `+233${compact.slice(1)}`;
    return null;
  }
  if (/^\+[1-9]\d{8,14}$/.test(compact)) return compact;
  return null;
}

export const DVA_REQUERY_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes per Paystack docs

export function canRequeryDva(
  lastRequeriedAtIso: string | undefined,
  nowMs: number = Date.now()
): { allowed: boolean; waitSeconds: number } {
  if (!lastRequeriedAtIso) return { allowed: true, waitSeconds: 0 };
  const lastMs = Date.parse(lastRequeriedAtIso);
  if (!Number.isFinite(lastMs)) return { allowed: true, waitSeconds: 0 };
  const elapsed = nowMs - lastMs;
  if (elapsed >= DVA_REQUERY_COOLDOWN_MS) return { allowed: true, waitSeconds: 0 };
  return { allowed: false, waitSeconds: Math.ceil((DVA_REQUERY_COOLDOWN_MS - elapsed) / 1000) };
}

export function validateRefundEligibility(input: {
  transactionStatus: string;
  originalAmount: number;
  alreadyRefundedAmount: number;
  requestedRefundAmount?: number;
}): { valid: boolean; amount: number; isPartial: boolean; reason?: string } {
  if ((input.transactionStatus || '').toLowerCase() !== 'success') {
    return {
      valid: false,
      amount: 0,
      isPartial: false,
      reason: `Only verified successful payments can be refunded (current status: ${input.transactionStatus || 'unknown'}).`,
    };
  }
  const orig = Number(input.originalAmount);
  const refunded = Number(input.alreadyRefundedAmount || 0);
  if (!Number.isFinite(orig) || orig <= 0) {
    return { valid: false, amount: 0, isPartial: false, reason: 'Invalid original payment amount.' };
  }
  const remaining = Number(Math.max(0, orig - refunded).toFixed(2));
  if (remaining <= 0) {
    return { valid: false, amount: 0, isPartial: false, reason: 'This transaction has already been fully refunded.' };
  }
  const reqAmt =
    input.requestedRefundAmount === undefined || input.requestedRefundAmount === null
      ? remaining
      : Number(input.requestedRefundAmount);
  if (!Number.isFinite(reqAmt) || reqAmt <= 0) {
    return { valid: false, amount: 0, isPartial: false, reason: 'Refund amount must be greater than zero.' };
  }
  if (reqAmt > remaining + 0.001) {
    return {
      valid: false,
      amount: 0,
      isPartial: false,
      reason: `Refund amount exceeds remaining refundable balance (${remaining.toFixed(2)}).`,
    };
  }
  const finalAmount = Number(reqAmt.toFixed(2));
  return {
    valid: true,
    amount: finalAmount,
    isPartial: finalAmount < orig - 0.001,
  };
}

export interface ReconciliationItem {
  reference: string;
  currency: string;
  paystackAmount?: number;
  firestoreAmount?: number;
  paystackStatus?: string;
  firestoreStatus?: string;
  issue: 'matched' | 'unmatched_in_firestore' | 'unmatched_in_paystack' | 'amount_mismatch' | 'status_mismatch';
}

export function computeReconciliationReport(
  paystackTxs: Array<{ reference: string; amountSubunit: number; currency: string; status: string }>,
  firestoreTxs: Array<{ reference: string; amount: number; currency: string; status: string }>
): {
  matchedCount: number;
  unmatchedInFirestore: ReconciliationItem[];
  unmatchedInPaystack: ReconciliationItem[];
  amountMismatches: ReconciliationItem[];
  statusMismatches: ReconciliationItem[];
} {
  const fsMap = new Map<string, { reference: string; amount: number; currency: string; status: string }>();
  for (const f of firestoreTxs) {
    if (f.reference) fsMap.set(f.reference, f);
  }
  const psMap = new Map<string, { reference: string; amountSubunit: number; currency: string; status: string }>();
  for (const p of paystackTxs) {
    if (p.reference) psMap.set(p.reference, p);
  }

  let matchedCount = 0;
  const unmatchedInFirestore: ReconciliationItem[] = [];
  const unmatchedInPaystack: ReconciliationItem[] = [];
  const amountMismatches: ReconciliationItem[] = [];
  const statusMismatches: ReconciliationItem[] = [];

  for (const p of paystackTxs) {
    if (!p.reference) continue;
    const psAmt = Number((Number(p.amountSubunit || 0) / 100).toFixed(2));
    const f = fsMap.get(p.reference);
    if (!f) {
      unmatchedInFirestore.push({
        reference: p.reference,
        currency: (p.currency || 'KES').toUpperCase(),
        paystackAmount: psAmt,
        paystackStatus: p.status,
        issue: 'unmatched_in_firestore',
      });
      continue;
    }
    const fsAmt = Number(Number(f.amount || 0).toFixed(2));
    if (Math.abs(psAmt - fsAmt) > 0.01 || (p.currency || '').toUpperCase() !== (f.currency || '').toUpperCase()) {
      amountMismatches.push({
        reference: p.reference,
        currency: (p.currency || f.currency || 'KES').toUpperCase(),
        paystackAmount: psAmt,
        firestoreAmount: fsAmt,
        paystackStatus: p.status,
        firestoreStatus: f.status,
        issue: 'amount_mismatch',
      });
    } else if (
      p.status.toLowerCase() === 'success' &&
      !['success', 'paid', 'refunded', 'partially_refunded'].includes(f.status.toLowerCase())
    ) {
      statusMismatches.push({
        reference: p.reference,
        currency: (p.currency || f.currency || 'KES').toUpperCase(),
        paystackAmount: psAmt,
        firestoreAmount: fsAmt,
        paystackStatus: p.status,
        firestoreStatus: f.status,
        issue: 'status_mismatch',
      });
    } else {
      matchedCount++;
    }
  }

  for (const f of firestoreTxs) {
    if (!f.reference) continue;
    if (!psMap.has(f.reference) && f.status.toLowerCase() === 'success') {
      unmatchedInPaystack.push({
        reference: f.reference,
        currency: (f.currency || 'KES').toUpperCase(),
        firestoreAmount: Number(Number(f.amount || 0).toFixed(2)),
        firestoreStatus: f.status,
        issue: 'unmatched_in_paystack',
      });
    }
  }

  return {
    matchedCount,
    unmatchedInFirestore,
    unmatchedInPaystack,
    amountMismatches,
    statusMismatches,
  };
}

