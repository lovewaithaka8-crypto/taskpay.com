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

export function generatePaymentReference(prefix: 'TP-ACT' | 'TP-WD' = 'TP-ACT'): string {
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
