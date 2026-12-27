import crypto from 'node:crypto';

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

const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Strictly escapes untrusted values before interpolating into HTML email templates.
 */
export function escapeHtml(value: unknown): string {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Strips CR/LF to eliminate email header injection and validates RFC-like email format.
 */
export function sanitizeEmailAddress(raw: unknown): string {
  const cleaned = String(raw ?? '').replace(/[\r\n\0]/g, '').trim().toLowerCase();
  if (!cleaned || cleaned.length > 254) return '';
  return EMAIL_RE.test(cleaned) ? cleaned : '';
}

export function isValidEmailAddress(raw: unknown): boolean {
  return Boolean(sanitizeEmailAddress(raw));
}

/**
 * Strips CR/LF from email subjects and display names to prevent header injection.
 */
export function sanitizeHeaderText(raw: unknown, maxLen = 200): string {
  return String(raw ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates CTA URLs strictly to http: or https: schemes.
 */
export function sanitizeEmailUrl(raw: unknown, fallback = 'https://taskpaycom.vercel.app'): string {
  const candidate = String(raw ?? '').trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * Formats sender header safely: "TASKPAY Notifications <noreply@example.com>"
 */
export function formatFromHeader(displayName: string, fromEmail: string): string {
  const safeEmail = sanitizeEmailAddress(fromEmail);
  if (!safeEmail) return '';
  const safeName = sanitizeHeaderText(displayName || 'TASKPAY Notifications', 80).replace(/["<>]/g, '');
  return safeName ? `${safeName} <${safeEmail}>` : safeEmail;
}

/**
 * Produces a deterministic, Firestore-safe idempotency key for an email event.
 */
export function makeEmailEventId(parts: {
  eventType: string;
  entityId: string;
  recipientEmail: string;
  discriminator?: string;
}): string {
  const raw = [
    parts.eventType.trim().toLowerCase(),
    parts.entityId.trim(),
    parts.recipientEmail.trim().toLowerCase(),
    (parts.discriminator || '').trim(),
  ].join('|');
  const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
  const prefix = parts.eventType
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 28)
    .toLowerCase();
  return `em_${prefix}_${hash}`;
}

/**
 * Controlled exponential backoff schedule in minutes: base * [1, 5, 15, 60, 180].
 */
export function computeRetryDelayMinutes(attempt: number, baseMinutes = 1): number {
  const safeBase = Number.isFinite(baseMinutes) && baseMinutes > 0 ? Math.min(baseMinutes, 30) : 1;
  const multipliers = [1, 5, 15, 60, 180];
  const idx = Math.max(0, Math.min(attempt - 1, multipliers.length - 1));
  return Math.round(safeBase * multipliers[idx]);
}

export function computeNextRetryIso(attempt: number, baseMinutes = 1, nowMs = Date.now()): string {
  const delayMin = computeRetryDelayMinutes(attempt, baseMinutes);
  return new Date(nowMs + delayMin * 60_000).toISOString();
}

export function normalizeAdminAlertEmails(raw: unknown): string[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(/[\s,;]+/)
    : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const email = sanitizeEmailAddress(item);
    if (email && !seen.has(email)) {
      seen.add(email);
      out.push(email);
    }
    if (out.length >= 20) break;
  }
  return out;
}

export interface WebhookVerifyResult {
  valid: boolean;
  reason?: string;
  timestamp?: number;
}

/**
 * Verifies Resend / Svix webhook HMAC-SHA256 signatures against EXACT raw request bytes.
 * Headers: svix-id, svix-timestamp, svix-signature (or webhook-id, webhook-timestamp, webhook-signature).
 * Supports `whsec_` base64-encoded secret prefix and rotated multiple `v1,<sig>` entries.
 */
export function verifyResendWebhookSignature(params: {
  rawBody: Buffer;
  svixId?: string;
  svixTimestamp?: string;
  svixSignature?: string;
  secret: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): WebhookVerifyResult {
  const secret = (params.secret || '').trim();
  if (!secret) {
    return { valid: false, reason: 'RESEND_WEBHOOK_SECRET is not configured.' };
  }
  const msgId = (params.svixId || '').trim();
  const msgTs = (params.svixTimestamp || '').trim();
  const sigHeader = (params.svixSignature || '').trim();

  if (!msgId || !msgTs || !sigHeader) {
    return { valid: false, reason: 'Missing required webhook signature headers.' };
  }

  const tsNum = Number(msgTs);
  if (!Number.isFinite(tsNum) || !Number.isInteger(tsNum) || tsNum <= 0) {
    return { valid: false, reason: 'Invalid webhook signature timestamp.' };
  }

  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = params.toleranceSeconds ?? 300;
  if (Math.abs(nowSec - tsNum) > tolerance) {
    return { valid: false, reason: 'Webhook signature timestamp outside tolerance window.' };
  }

  let keyBytes: Buffer;
  if (secret.startsWith('whsec_')) {
    try {
      keyBytes = Buffer.from(secret.slice('whsec_'.length), 'base64');
    } catch {
      return { valid: false, reason: 'Invalid webhook signing secret format.' };
    }
  } else {
    keyBytes = Buffer.from(secret, 'utf8');
  }

  if (keyBytes.length === 0) {
    return { valid: false, reason: 'Empty webhook signing key.' };
  }

  const signedContent = Buffer.concat([
    Buffer.from(`${msgId}.${msgTs}.`, 'utf8'),
    params.rawBody,
  ]);
  const expectedBase64 = crypto
    .createHmac('sha256', keyBytes)
    .update(signedContent)
    .digest('base64');
  const expectedBuf = Buffer.from(expectedBase64, 'utf8');

  const candidates = sigHeader
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1,'))
    .map((part) => part.slice(3).trim())
    .filter(Boolean);

  if (candidates.length === 0) {
    return { valid: false, reason: 'No v1 signature found in header.' };
  }

  for (const sig of candidates) {
    const sigBuf = Buffer.from(sig, 'utf8');
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return { valid: true, timestamp: tsNum };
    }
  }

  return { valid: false, reason: 'Webhook signature verification failed.' };
}

/**
 * Maps Resend webhook event types strictly to truthful delivery statuses.
 */
export function mapResendWebhookEventToStatus(eventType: string): EmailDeliveryStatus | null {
  switch (eventType.trim().toLowerCase()) {
    case 'email.sent':
      return 'sent_to_provider';
    case 'email.delivered':
      return 'delivered';
    case 'email.bounced':
    case 'email.complained':
      return 'bounced';
    case 'email.delivery_delayed':
      return 'retry_scheduled';
    default:
      return null;
  }
}
