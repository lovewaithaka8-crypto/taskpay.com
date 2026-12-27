import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminConfigStatus, getAdminDbOrNull } from './firebaseAdmin.js';
import { BOOTSTRAP_SUPER_ADMIN_EMAIL, type HttpResult, type VerifiedActor, requireFirebaseAuth } from './paystackCore.js';
import {
  EMAIL_CATEGORY_LABELS,
  EMAIL_EVENT_CATALOG,
  type EmailEventType,
  type EmailTemplateOverride,
  getEventDefinition,
  isMandatoryEventType,
  renderEmailTemplate,
} from './emailTemplates.js';
import {
  type EmailDeliveryStatus,
  computeNextRetryIso,
  formatFromHeader,
  isValidEmailAddress,
  makeEmailEventId,
  mapResendWebhookEventToStatus,
  normalizeAdminAlertEmails,
  sanitizeEmailAddress,
  sanitizeHeaderText,
  verifyResendWebhookSignature,
} from './emailUtils.js';

const RESEND_API_URL = 'https://api.resend.com/emails';

export interface EmailSystemSettings {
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

export interface EmailProviderStatus {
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

export const DEFAULT_EMAIL_SYSTEM_SETTINGS: EmailSystemSettings = {
  senderName: 'TASKPAY Notifications',
  senderEmail: '',
  supportEmail: BOOTSTRAP_SUPER_ADMIN_EMAIL,
  autoNotificationsEnabled: true,
  maxRetries: 5,
  retryBaseMinutes: 1,
  adminAlertEmails: [BOOTSTRAP_SUPER_ADMIN_EMAIL],
};

function getAppBaseUrl(): string {
  const configured = (process.env['APP_BASE_URL'] || '').trim().replace(/\/+$/, '');
  return configured || 'https://taskpaycom.vercel.app';
}

export function getEmailProviderStatus(): EmailProviderStatus {
  const adminStatus = getAdminConfigStatus();
  const hasApiKey = Boolean((process.env['RESEND_API_KEY'] || '').trim());
  const envFrom = sanitizeEmailAddress(process.env['RESEND_FROM_EMAIL'] || '');
  const hasFromEmail = Boolean(envFrom);
  const hasWebhookSecret = Boolean((process.env['RESEND_WEBHOOK_SECRET'] || '').trim());
  const hasAppBaseUrl = Boolean((process.env['APP_BASE_URL'] || '').trim());

  const missingEnvVars: string[] = [];
  if (!hasApiKey) missingEnvVars.push('RESEND_API_KEY');
  if (!hasFromEmail) missingEnvVars.push('RESEND_FROM_EMAIL');
  if (!hasWebhookSecret) missingEnvVars.push('RESEND_WEBHOOK_SECRET');
  for (const v of adminStatus.missingVars) {
    if (!missingEnvVars.includes(v)) missingEnvVars.push(v);
  }
  if (!hasAppBaseUrl) missingEnvVars.push('APP_BASE_URL');

  return {
    provider: 'resend',
    resendApiKeyConfigured: hasApiKey,
    resendFromEmailConfigured: hasFromEmail,
    resendWebhookSecretConfigured: hasWebhookSecret,
    firebaseAdminFirestoreConfigured: adminStatus.hasAdminFirestoreAccess,
    appBaseUrlConfigured: hasAppBaseUrl,
    appBaseUrl: getAppBaseUrl(),
    effectiveSenderEmail: envFrom,
    missingEnvVars,
    readyToSend: hasApiKey && hasFromEmail,
    readyForWebhooks: hasWebhookSecret && adminStatus.hasAdminFirestoreAccess,
  };
}

async function isAdminOrEmailStaff(actor: VerifiedActor, db: Firestore | null): Promise<boolean> {
  if (actor.emailVerified && actor.email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  if (!db || !actor.emailVerified) return false;
  const staffSnap = await db.collection('staffProfiles').doc(actor.uid).get();
  if (!staffSnap.exists) return false;
  const data = staffSnap.data() || {};
  if (data['active'] !== true) return false;
  const role = String(data['role'] || '');
  const perms = Array.isArray(data['permissions']) ? data['permissions'].map(String) : [];
  return (
    role === 'super_admin' ||
    role === 'admin' ||
    perms.includes('manage_support') ||
    perms.includes('send_notifications') ||
    perms.includes('manage_settings')
  );
}

async function isSuperAdminOrSettingsAdmin(actor: VerifiedActor, db: Firestore | null): Promise<boolean> {
  if (actor.emailVerified && actor.email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  if (!db || !actor.emailVerified) return false;
  const staffSnap = await db.collection('staffProfiles').doc(actor.uid).get();
  if (!staffSnap.exists) return false;
  const data = staffSnap.data() || {};
  if (data['active'] !== true) return false;
  const role = String(data['role'] || '');
  const perms = Array.isArray(data['permissions']) ? data['permissions'].map(String) : [];
  return role === 'super_admin' || (role === 'admin' && perms.includes('manage_settings'));
}

export async function getEmailSystemSettings(db: Firestore | null): Promise<EmailSystemSettings> {
  const envFrom = sanitizeEmailAddress(process.env['RESEND_FROM_EMAIL'] || '');
  if (!db) {
    return {
      ...DEFAULT_EMAIL_SYSTEM_SETTINGS,
      senderEmail: envFrom,
    };
  }
  try {
    const snap = await db.collection('emailSystemSettings').doc('global').get();
    if (!snap.exists) {
      return {
        ...DEFAULT_EMAIL_SYSTEM_SETTINGS,
        senderEmail: envFrom,
      };
    }
    const d = snap.data() || {};
    const maxRetries = Number(d['maxRetries']);
    const retryBase = Number(d['retryBaseMinutes']);
    const adminAlerts = normalizeAdminAlertEmails(d['adminAlertEmails']);
    const storedFrom = sanitizeEmailAddress(d['senderEmail'] || '');
    return {
      senderName: sanitizeHeaderText(d['senderName'] || DEFAULT_EMAIL_SYSTEM_SETTINGS.senderName, 80),
      senderEmail: envFrom || storedFrom,
      supportEmail: sanitizeEmailAddress(d['supportEmail'] || '') || BOOTSTRAP_SUPER_ADMIN_EMAIL,
      autoNotificationsEnabled:
        typeof d['autoNotificationsEnabled'] === 'boolean'
          ? d['autoNotificationsEnabled']
          : true,
      maxRetries: Number.isFinite(maxRetries) && maxRetries >= 1 && maxRetries <= 10 ? Math.floor(maxRetries) : 5,
      retryBaseMinutes: Number.isFinite(retryBase) && retryBase >= 1 && retryBase <= 60 ? Math.floor(retryBase) : 1,
      adminAlertEmails: adminAlerts.length > 0 ? adminAlerts : [BOOTSTRAP_SUPER_ADMIN_EMAIL],
      updatedAt: typeof d['updatedAt'] === 'string' ? d['updatedAt'] : undefined,
      updatedBy: typeof d['updatedBy'] === 'string' ? d['updatedBy'] : undefined,
    };
  } catch {
    return {
      ...DEFAULT_EMAIL_SYSTEM_SETTINGS,
      senderEmail: envFrom,
    };
  }
}

async function getTemplateOverride(
  db: Firestore | null,
  eventType: EmailEventType
): Promise<EmailTemplateOverride | null> {
  if (!db) return null;
  try {
    const docId = eventType.replace(/\./g, '_');
    const snap = await db.collection('emailTemplates').doc(docId).get();
    if (!snap.exists) return null;
    const d = snap.data() || {};
    return {
      subject: typeof d['subject'] === 'string' ? d['subject'] : undefined,
      heading: typeof d['heading'] === 'string' ? d['heading'] : undefined,
      body: typeof d['body'] === 'string' ? d['body'] : undefined,
      ctaLabel: typeof d['ctaLabel'] === 'string' ? d['ctaLabel'] : undefined,
      ctaPath: typeof d['ctaPath'] === 'string' ? d['ctaPath'] : undefined,
      active: typeof d['active'] === 'boolean' ? d['active'] : true,
    };
  } catch {
    return null;
  }
}

async function shouldSendByUserPreference(
  db: Firestore | null,
  userId: string | undefined,
  eventType: EmailEventType
): Promise<boolean> {
  const def = getEventDefinition(eventType);
  if (!def || def.mandatory || def.preferenceKey === 'mandatory') return true;
  if (!db || !userId) return true;
  try {
    const snap = await db.collection('emailPreferences').doc(userId).get();
    if (!snap.exists) return true;
    const data = snap.data() || {};
    if (def.preferenceKey === 'taskUpdates') return data['taskUpdates'] !== false;
    if (def.preferenceKey === 'platformUpdates') return data['platformUpdates'] !== false;
    if (def.preferenceKey === 'marketingAnnouncements') return data['marketingAnnouncements'] !== false;
    return true;
  } catch {
    return true;
  }
}

export interface ProviderSendResult {
  ok: boolean;
  providerMessageId?: string;
  httpStatus?: number;
  error?: string;
  retryable: boolean;
}

/**
 * Sends a real email via Resend REST API (zero external SDK dependency).
 * Returns honest errors when unconfigured — NEVER fabricates delivery success.
 */
export async function sendViaResend(params: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  idempotencyKey?: string;
}): Promise<ProviderSendResult> {
  const apiKey = (process.env['RESEND_API_KEY'] || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      error: 'RESEND_API_KEY is not configured in server environment.',
      retryable: false,
    };
  }
  const safeTo = sanitizeEmailAddress(params.to);
  if (!safeTo) {
    return { ok: false, error: 'Invalid recipient email address.', retryable: false };
  }
  if (!params.from) {
    return {
      ok: false,
      error: 'RESEND_FROM_EMAIL is not configured in server environment.',
      retryable: false,
    };
  }

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    if (params.idempotencyKey) {
      headers['Idempotency-Key'] = params.idempotencyKey.slice(0, 128);
    }

    const payload: Record<string, unknown> = {
      from: params.from,
      to: [safeTo],
      subject: sanitizeHeaderText(params.subject, 180),
      html: params.html,
      text: params.text,
    };
    if (params.replyTo && isValidEmailAddress(params.replyTo)) {
      payload['reply_to'] = sanitizeEmailAddress(params.replyTo);
    }

    const resp = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    let body: Record<string, unknown> = {};
    try {
      body = (await resp.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }

    if (!resp.ok) {
      const msg =
        typeof body['message'] === 'string'
          ? body['message']
          : typeof body['error'] === 'string'
          ? body['error']
          : `Resend API returned HTTP ${resp.status}.`;
      const retryable = resp.status === 429 || resp.status >= 500;
      return { ok: false, httpStatus: resp.status, error: msg.slice(0, 400), retryable };
    }

    const messageId = typeof body['id'] === 'string' ? body['id'] : '';
    if (!messageId) {
      return {
        ok: false,
        httpStatus: resp.status,
        error: 'Resend accepted request without returning a message ID.',
        retryable: true,
      };
    }

    return { ok: true, httpStatus: resp.status, providerMessageId: messageId, retryable: false };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 400) : 'Network error calling Resend API.',
      retryable: true,
    };
  }
}

async function appendDeliveryLog(
  db: Firestore,
  entry: {
    eventId: string;
    eventType: string;
    recipientEmail: string;
    status: EmailDeliveryStatus;
    attempt: number;
    provider: string;
    providerMessageId?: string;
    httpStatus?: number;
    error?: string;
    source: 'engine' | 'retry_worker' | 'admin_retry' | 'webhook' | 'test';
  }
) {
  const logId = `elog_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  await db.collection('emailDeliveryLogs').doc(logId).set({
    id: logId,
    eventId: entry.eventId,
    eventType: entry.eventType,
    recipientEmail: entry.recipientEmail,
    status: entry.status,
    attempt: entry.attempt,
    provider: entry.provider,
    providerMessageId: entry.providerMessageId || '',
    httpStatus: entry.httpStatus ?? null,
    error: (entry.error || '').slice(0, 500),
    source: entry.source,
    createdAt: new Date().toISOString(),
  });
}

export interface EnqueueEmailParams {
  eventType: EmailEventType;
  entityId: string;
  recipientEmail: string;
  recipientName: string;
  userId?: string;
  discriminator?: string;
  statusLabel?: string;
  metadata?: Array<{ label: string; value: string }>;
  variables?: Record<string, string | number | undefined | null>;
  forceBypassPreference?: boolean;
  skipAdminFailureAlert?: boolean;
}

export interface EnqueueEmailResult {
  eventId: string;
  status: EmailDeliveryStatus;
  duplicate?: boolean;
  providerMessageId?: string;
  error?: string;
}

/**
 * Core centralized automated email engine.
 * Safe by design: NEVER throws exceptions back into task, submission, payment, or wallet flows.
 */
export async function enqueueAndSendEmail(
  params: EnqueueEmailParams,
  dbOverride?: Firestore | null
): Promise<EnqueueEmailResult> {
  const recipientEmail = sanitizeEmailAddress(params.recipientEmail);
  const eventId = makeEmailEventId({
    eventType: params.eventType,
    entityId: params.entityId || 'global',
    recipientEmail: recipientEmail || 'invalid',
    discriminator: params.discriminator,
  });

  try {
    const def = getEventDefinition(params.eventType);
    if (!def) {
      return { eventId, status: 'failed', error: `Unknown email event type: ${params.eventType}` };
    }
    if (!recipientEmail) {
      return { eventId, status: 'failed', error: 'Recipient email address is missing or invalid.' };
    }

    const db = dbOverride !== undefined ? dbOverride : getAdminDbOrNull();
    const settings = await getEmailSystemSettings(db);
    const now = new Date().toISOString();

    if (db) {
      const existingSnap = await db.collection('emailNotifications').doc(eventId).get();
      if (existingSnap.exists) {
        const existingData = existingSnap.data() || {};
        return {
          eventId,
          status: (existingData['status'] as EmailDeliveryStatus) || 'queued',
          duplicate: true,
          providerMessageId: String(existingData['providerMessageId'] || '') || undefined,
        };
      }
    }

    const templateOverride = await getTemplateOverride(db, params.eventType);
    if (templateOverride && templateOverride.active === false && !def.mandatory) {
      if (db) {
        await db.collection('emailNotifications').doc(eventId).set({
          id: eventId,
          eventId,
          eventType: params.eventType,
          category: def.category,
          userId: params.userId || '',
          recipientEmail,
          recipientName: params.recipientName.slice(0, 120),
          subject: def.defaultSubject,
          status: 'skipped_disabled',
          attempts: 0,
          provider: 'resend',
          createdAt: now,
          updatedAt: now,
        });
      }
      return { eventId, status: 'skipped_disabled' };
    }

    if (!settings.autoNotificationsEnabled && !def.mandatory) {
      if (db) {
        await db.collection('emailNotifications').doc(eventId).set({
          id: eventId,
          eventId,
          eventType: params.eventType,
          category: def.category,
          userId: params.userId || '',
          recipientEmail,
          recipientName: params.recipientName.slice(0, 120),
          subject: def.defaultSubject,
          status: 'skipped_disabled',
          attempts: 0,
          provider: 'resend',
          createdAt: now,
          updatedAt: now,
        });
      }
      return { eventId, status: 'skipped_disabled' };
    }

    if (!params.forceBypassPreference) {
      const allowed = await shouldSendByUserPreference(db, params.userId, params.eventType);
      if (!allowed) {
        if (db) {
          await db.collection('emailNotifications').doc(eventId).set({
            id: eventId,
            eventId,
            eventType: params.eventType,
            category: def.category,
            userId: params.userId || '',
            recipientEmail,
            recipientName: params.recipientName.slice(0, 120),
            subject: def.defaultSubject,
            status: 'skipped_preference',
            attempts: 0,
            provider: 'resend',
            createdAt: now,
            updatedAt: now,
          });
        }
        return { eventId, status: 'skipped_preference' };
      }
    }

    const rendered = renderEmailTemplate({
      eventType: params.eventType,
      recipientName: params.recipientName,
      appBaseUrl: getAppBaseUrl(),
      supportEmail: settings.supportEmail,
      senderName: settings.senderName,
      statusLabel: params.statusLabel || def.label,
      timestampIso: now,
      metadata: params.metadata,
      variables: params.variables,
      override: templateOverride,
    });

    const fromHeader = formatFromHeader(settings.senderName, settings.senderEmail);
    const providerConfigured = Boolean((process.env['RESEND_API_KEY'] || '').trim() && fromHeader);

    if (db) {
      const baseNotif = {
        id: eventId,
        eventId,
        eventType: params.eventType,
        category: def.category,
        userId: params.userId || '',
        recipientEmail,
        recipientName: params.recipientName.slice(0, 120),
        subject: rendered.subject,
        status: (providerConfigured ? 'processing' : 'failed') as EmailDeliveryStatus,
        attempts: providerConfigured ? 1 : 0,
        maxRetries: settings.maxRetries,
        provider: 'resend',
        providerMessageId: '',
        lastError: providerConfigured ? '' : 'Email provider env vars (RESEND_API_KEY / RESEND_FROM_EMAIL) are not configured.',
        entityId: params.entityId,
        createdAt: now,
        updatedAt: now,
      };
      await db.collection('emailNotifications').doc(eventId).set(baseNotif);
      await db.collection('emailQueue').doc(eventId).set({
        id: eventId,
        eventId,
        eventType: params.eventType,
        category: def.category,
        userId: params.userId || '',
        recipientEmail,
        recipientName: params.recipientName.slice(0, 120),
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        fromHeader,
        replyTo: settings.supportEmail,
        status: (providerConfigured ? 'processing' : 'failed') as EmailDeliveryStatus,
        attempts: providerConfigured ? 1 : 0,
        maxRetries: settings.maxRetries,
        nextRetryAt: null,
        providerMessageId: '',
        lastError: baseNotif.lastError,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (!providerConfigured) {
      if (db) {
        await appendDeliveryLog(db, {
          eventId,
          eventType: params.eventType,
          recipientEmail,
          status: 'failed',
          attempt: 0,
          provider: 'resend',
          error: 'Email provider not configured (missing RESEND_API_KEY or RESEND_FROM_EMAIL).',
          source: 'engine',
        });
      }
      return {
        eventId,
        status: 'failed',
        error: 'Email provider not configured (missing RESEND_API_KEY or RESEND_FROM_EMAIL).',
      };
    }

    const sendRes = await sendViaResend({
      from: fromHeader,
      to: recipientEmail,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      replyTo: settings.supportEmail,
      idempotencyKey: eventId,
    });

    const finalTime = new Date().toISOString();
    let finalStatus: EmailDeliveryStatus;
    let nextRetryAt: string | null = null;

    if (sendRes.ok && sendRes.providerMessageId) {
      finalStatus = 'sent_to_provider';
    } else if (sendRes.retryable && settings.maxRetries > 1) {
      finalStatus = 'retry_scheduled';
      nextRetryAt = computeNextRetryIso(1, settings.retryBaseMinutes);
    } else {
      finalStatus = 'failed';
    }

    if (db) {
      const updatePayload: Record<string, unknown> = {
        status: finalStatus,
        providerMessageId: sendRes.providerMessageId || '',
        lastError: sendRes.error || '',
        nextRetryAt,
        updatedAt: finalTime,
      };
      if (finalStatus === 'sent_to_provider') {
        updatePayload['sentAt'] = finalTime;
      }
      await db.collection('emailNotifications').doc(eventId).set(updatePayload, { merge: true });
      await db.collection('emailQueue').doc(eventId).set(updatePayload, { merge: true });
      await appendDeliveryLog(db, {
        eventId,
        eventType: params.eventType,
        recipientEmail,
        status: finalStatus,
        attempt: 1,
        provider: 'resend',
        providerMessageId: sendRes.providerMessageId,
        httpStatus: sendRes.httpStatus,
        error: sendRes.error,
        source: 'engine',
      });

      if (
        finalStatus === 'failed' &&
        !params.skipAdminFailureAlert &&
        params.eventType !== 'admin.failed_email_delivery'
      ) {
        await notifyAdminsByEmail({
          db,
          eventType: 'admin.failed_email_delivery',
          entityId: eventId,
          variables: {
            reference: eventId,
            details: `Event ${params.eventType} to ${recipientEmail} failed: ${sendRes.error || 'Unknown error'}`,
          },
          metadata: [
            { label: 'Failed Event', value: params.eventType },
            { label: 'Recipient', value: recipientEmail },
            { label: 'Error', value: (sendRes.error || 'Unknown error').slice(0, 180) },
          ],
          skipAdminFailureAlert: true,
        });
      }
    }

    return {
      eventId,
      status: finalStatus,
      providerMessageId: sendRes.providerMessageId,
      error: sendRes.error,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected email engine error';
    console.error('[TASKPAY Email Engine]', msg);
    return { eventId, status: 'failed', error: msg };
  }
}

/**
 * Resolves configured authorized admin alert addresses and sends non-blocking alerts.
 */
export async function notifyAdminsByEmail(params: {
  db?: Firestore | null;
  eventType: EmailEventType;
  entityId: string;
  variables?: Record<string, string | number | undefined | null>;
  metadata?: Array<{ label: string; value: string }>;
  discriminator?: string;
  skipAdminFailureAlert?: boolean;
}): Promise<void> {
  try {
    const db = params.db !== undefined ? params.db : getAdminDbOrNull();
    const settings = await getEmailSystemSettings(db);
    const targets = new Set<string>(settings.adminAlertEmails);
    if (targets.size === 0) targets.add(BOOTSTRAP_SUPER_ADMIN_EMAIL);

    for (const email of targets) {
      await enqueueAndSendEmail(
        {
          eventType: params.eventType,
          entityId: params.entityId,
          recipientEmail: email,
          recipientName: 'TASKPAY Administrator',
          discriminator: params.discriminator,
          variables: params.variables,
          metadata: params.metadata,
          forceBypassPreference: true,
          skipAdminFailureAlert: params.skipAdminFailureAlert ?? true,
        },
        db
      );
    }
  } catch (err) {
    console.error('[TASKPAY Admin Email Alert]', err instanceof Error ? err.message : 'unknown');
  }
}

async function resolveUserEmailAndName(
  db: Firestore,
  uid: string
): Promise<{ email: string; name: string }> {
  if (!uid) return { email: '', name: 'TASKPAY User' };
  const userSnap = await db.collection('users').doc(uid).get();
  if (userSnap.exists) {
    const d = userSnap.data() || {};
    const email = sanitizeEmailAddress(d['email'] || '');
    const name = String(d['fullName'] || '').trim() || 'TASKPAY User';
    if (email) return { email, name };
  }
  try {
    const authUser = await getAdminAuth().getUser(uid);
    return {
      email: sanitizeEmailAddress(authUser.email || ''),
      name: authUser.displayName || 'TASKPAY User',
    };
  } catch {
    return { email: '', name: 'TASKPAY User' };
  }
}

/**
 * POST /api/emails/trigger
 * Authenticated endpoint for client-initiated Firestore events.
 * Strictly re-reads authoritative Firestore docs server-side — NEVER trusts client-supplied
 * recipient emails, amounts, or payment statuses!
 */
export async function handleProcessEmailTrigger(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const eventType = String(body?.['eventType'] || '').trim() as EmailEventType;
  const entityId = String(body?.['entityId'] || '').trim().slice(0, 128);
  const discriminator = String(body?.['discriminator'] || '').trim().slice(0, 64);

  if (!eventType || !getEventDefinition(eventType)) {
    return { status: 400, body: { error: 'Unsupported or missing email eventType.' } };
  }

  // Strictly block payment success/credit events from being triggered by the browser!
  if (eventType.startsWith('payment.')) {
    return {
      status: 403,
      body: { error: 'Payment and wallet emails are strictly triggered by backend-verified events only.' },
    };
  }

  const db = getAdminDbOrNull();
  if (!db) {
    return {
      status: 503,
      body: {
        error: 'Email automation is awaiting Firebase Admin server credentials.',
        configurationRequired: true,
        missingEnvVars: getEmailProviderStatus().missingEnvVars,
      },
    };
  }

  const isStaffActor = await isAdminOrEmailStaff(actor, db);
  const results: EnqueueEmailResult[] = [];

  try {
    // --- Account events ---
    if (eventType === 'account.registered') {
      const userSnap = await db.collection('users').doc(actor.uid).get();
      const userData = userSnap.exists ? userSnap.data() || {} : {};
      const role = String(userData['role'] || 'student');
      const recipientEmail = sanitizeEmailAddress(actor.email || userData['email'] || '');
      const recipientName = String(userData['fullName'] || actor.name || 'Member');
      if (recipientEmail) {
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'account.registered',
              entityId: actor.uid,
              userId: actor.uid,
              recipientEmail,
              recipientName,
              metadata: [
                { label: 'Account Type', value: role.replace(/_/g, ' ') },
                { label: 'Email', value: recipientEmail },
                { label: 'Status', value: String(userData['accountStatus'] || 'pending_approval').replace(/_/g, ' ') },
              ],
            },
            db
          )
        );
        if (!actor.emailVerified) {
          results.push(
            await enqueueAndSendEmail(
              {
                eventType: 'account.email_verification_required',
                entityId: actor.uid,
                userId: actor.uid,
                recipientEmail,
                recipientName,
              },
              db
            )
          );
        }
        if (String(userData['accountStatus'] || '') === 'pending_approval') {
          results.push(
            await enqueueAndSendEmail(
              {
                eventType: 'account.awaiting_approval',
                entityId: actor.uid,
                userId: actor.uid,
                recipientEmail,
                recipientName,
              },
              db
            )
          );
        }
        const adminEvent: EmailEventType =
          role === 'client'
            ? 'admin.new_client_registered'
            : role === 'worker'
            ? 'admin.new_worker_registered'
            : 'admin.new_user_registered';
        await notifyAdminsByEmail({
          db,
          eventType: adminEvent,
          entityId: actor.uid,
          variables: { details: role, recipientName },
          metadata: [
            { label: 'Name', value: recipientName },
            { label: 'Email', value: recipientEmail },
            { label: 'Role', value: role },
          ],
        });
      }
      return { status: 200, body: { ok: true, results } };
    }

    if (eventType === 'account.new_login_detected') {
      const target = await resolveUserEmailAndName(db, actor.uid);
      const loginMethod = discriminator === 'google' ? 'Google Sign-In' : 'Email & Password';
      const hourBucket = new Date().toISOString().slice(0, 13);
      results.push(
        await enqueueAndSendEmail(
          {
            eventType: 'account.new_login_detected',
            entityId: actor.uid,
            userId: actor.uid,
            recipientEmail: target.email,
            recipientName: target.name,
            discriminator: `${discriminator || 'auth'}_${hourBucket}`,
            variables: { details: loginMethod },
            metadata: [
              { label: 'Sign-In Method', value: loginMethod },
              { label: 'Account', value: target.email },
            ],
          },
          db
        )
      );
      return { status: 200, body: { ok: true, results } };
    }

    if (eventType === 'account.email_verified' && actor.emailVerified) {
      const target = await resolveUserEmailAndName(db, actor.uid);
      results.push(
        await enqueueAndSendEmail(
          {
            eventType: 'account.email_verified',
            entityId: actor.uid,
            userId: actor.uid,
            recipientEmail: target.email,
            recipientName: target.name,
          },
          db
        )
      );
      return { status: 200, body: { ok: true, results } };
    }

    if (eventType === 'account.profile_updated' || eventType === 'account.phone_updated') {
      const target = await resolveUserEmailAndName(db, actor.uid);
      results.push(
        await enqueueAndSendEmail(
          {
            eventType,
            entityId: actor.uid,
            userId: actor.uid,
            recipientEmail: target.email,
            recipientName: target.name,
            discriminator: discriminator || new Date().toISOString().slice(0, 16),
          },
          db
        )
      );
      return { status: 200, body: { ok: true, results } };
    }

    if (
      ['account.approved', 'account.rejected', 'account.suspended', 'account.restored'].includes(eventType)
    ) {
      if (!isStaffActor) {
        return { status: 403, body: { error: 'Authorized staff permissions required.' } };
      }
      if (!entityId) return { status: 400, body: { error: 'Target user entityId required.' } };
      const target = await resolveUserEmailAndName(db, entityId);
      const userSnap = await db.collection('users').doc(entityId).get();
      const userData = userSnap.data() || {};
      const reason = String(userData['rejectionReason'] || userData['restrictedReason'] || '');
      results.push(
        await enqueueAndSendEmail(
          {
            eventType,
            entityId,
            userId: entityId,
            recipientEmail: target.email,
            recipientName: target.name,
            discriminator: discriminator || String(userData['updatedAt'] || '').slice(0, 16),
            variables: { reason },
            metadata: [
              { label: 'Account Status', value: String(userData['accountStatus'] || '').replace(/_/g, ' ') },
              { label: 'Account Email', value: target.email },
            ],
          },
          db
        )
      );
      return { status: 200, body: { ok: true, results } };
    }

    // --- Marketplace Task Events ---
    if (
      eventType.startsWith('task.') ||
      eventType.startsWith('client.')
    ) {
      if (!entityId) return { status: 400, body: { error: 'Task or proposal entityId required.' } };
      const taskSnap = await db.collection('marketplaceTasks').doc(entityId).get();
      if (!taskSnap.exists) {
        return { status: 404, body: { error: 'Referenced task not found.' } };
      }
      const task = taskSnap.data() || {};
      const clientId = String(task['clientId'] || '');
      const workerId = String(task['assignedWorkerId'] || '');
      const taskTitle = String(task['title'] || 'Marketplace Task');
      const amountText = `${String(task['currency'] || 'KES')} ${Number(task['agreedAmount'] ?? task['budget'] ?? 0).toLocaleString()}`;

      const isParticipant = actor.uid === clientId || actor.uid === workerId;
      if (!isParticipant && !isStaffActor && eventType !== 'task.proposal_received') {
        return { status: 403, body: { error: 'Not authorized to trigger notifications for this task.' } };
      }

      if (eventType === 'task.posted_by_client') {
        if (actor.uid !== clientId && !isStaffActor) {
          return { status: 403, body: { error: 'Only the task owner can trigger task posted notification.' } };
        }
        const client = await resolveUserEmailAndName(db, clientId);
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'task.posted_by_client',
              entityId,
              userId: clientId,
              recipientEmail: client.email,
              recipientName: client.name,
              variables: { taskTitle, amount: amountText },
              metadata: [
                { label: 'Task', value: taskTitle },
                { label: 'Budget', value: amountText },
                { label: 'Status', value: String(task['status'] || 'open') },
              ],
            },
            db
          )
        );
        await notifyAdminsByEmail({
          db,
          eventType: 'admin.new_task_posted',
          entityId,
          variables: { taskTitle, amount: amountText },
          metadata: [
            { label: 'Task', value: taskTitle },
            { label: 'Client', value: client.name },
            { label: 'Budget', value: amountText },
          ],
        });
        return { status: 200, body: { ok: true, results } };
      }

      if (eventType === 'task.proposal_received' || eventType === 'client.new_worker_proposal') {
        const client = await resolveUserEmailAndName(db, clientId);
        const proposalSnap = await db
          .collection('taskProposals')
          .where('taskId', '==', entityId)
          .where('workerId', '==', actor.uid)
          .limit(1)
          .get();
        const prop = !proposalSnap.empty ? proposalSnap.docs[0].data() || {} : {};
        const propId = !proposalSnap.empty ? proposalSnap.docs[0].id : discriminator || actor.uid;
        const propAmount = `${String(prop['currency'] || task['currency'] || 'KES')} ${Number(prop['proposedAmount'] ?? task['budget'] ?? 0).toLocaleString()}`;
        const workerName = String(prop['workerName'] || actor.name || 'Worker');

        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'client.new_worker_proposal',
              entityId: propId,
              userId: clientId,
              recipientEmail: client.email,
              recipientName: client.name,
              variables: { taskTitle, workerName, amount: propAmount },
              metadata: [
                { label: 'Task', value: taskTitle },
                { label: 'Worker', value: workerName },
                { label: 'Proposed Amount', value: propAmount },
              ],
            },
            db
          )
        );
        await notifyAdminsByEmail({
          db,
          eventType: 'admin.new_proposal_submitted',
          entityId: propId,
          variables: { taskTitle, workerName, amount: propAmount },
        });
        return { status: 200, body: { ok: true, results } };
      }

      if (eventType === 'task.proposal_accepted' && workerId) {
        const worker = await resolveUserEmailAndName(db, workerId);
        const client = await resolveUserEmailAndName(db, clientId);
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'task.proposal_accepted',
              entityId,
              userId: workerId,
              recipientEmail: worker.email,
              recipientName: worker.name,
              variables: { taskTitle, amount: amountText },
            },
            db
          )
        );
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'task.assigned_to_worker',
              entityId,
              userId: workerId,
              recipientEmail: worker.email,
              recipientName: worker.name,
              variables: { taskTitle, amount: amountText },
            },
            db
          )
        );
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'client.worker_assigned',
              entityId,
              userId: clientId,
              recipientEmail: client.email,
              recipientName: client.name,
              variables: { taskTitle, workerName: worker.name, amount: amountText },
            },
            db
          )
        );
        return { status: 200, body: { ok: true, results } };
      }

      if (eventType === 'task.started') {
        const client = await resolveUserEmailAndName(db, clientId);
        const workerName = String(task['assignedWorkerName'] || actor.name || 'Worker');
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'task.started',
              entityId,
              userId: clientId,
              recipientEmail: client.email,
              recipientName: client.name,
              variables: { taskTitle, workerName },
            },
            db
          )
        );
        return { status: 200, body: { ok: true, results } };
      }

      if (eventType === 'task.completed' || eventType === 'client.task_completed') {
        const client = await resolveUserEmailAndName(db, clientId);
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'client.task_completed',
              entityId,
              userId: clientId,
              recipientEmail: client.email,
              recipientName: client.name,
              variables: { taskTitle, amount: amountText },
            },
            db
          )
        );
        if (workerId) {
          const worker = await resolveUserEmailAndName(db, workerId);
          results.push(
            await enqueueAndSendEmail(
              {
                eventType: 'task.completed',
                entityId,
                userId: workerId,
                recipientEmail: worker.email,
                recipientName: worker.name,
                variables: { taskTitle, amount: amountText },
              },
              db
            )
          );
        }
        return { status: 200, body: { ok: true, results } };
      }

      if (eventType === 'task.cancelled') {
        const reason = String(task['cancellationReason'] || '');
        if (workerId) {
          const worker = await resolveUserEmailAndName(db, workerId);
          results.push(
            await enqueueAndSendEmail(
              {
                eventType: 'task.cancelled',
                entityId,
                userId: workerId,
                recipientEmail: worker.email,
                recipientName: worker.name,
                variables: { taskTitle, reason },
              },
              db
            )
          );
        }
        const client = await resolveUserEmailAndName(db, clientId);
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'task.cancelled',
              entityId,
              userId: clientId,
              recipientEmail: client.email,
              recipientName: client.name,
              variables: { taskTitle, reason },
            },
            db
          )
        );
        return { status: 200, body: { ok: true, results } };
      }

      if (eventType === 'client.submission_received' && task['clientId']) {
        const client = await resolveUserEmailAndName(db, clientId);
        const workerName = String(task['assignedWorkerName'] || 'Worker');
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'client.submission_received',
              entityId,
              userId: clientId,
              recipientEmail: client.email,
              recipientName: client.name,
              discriminator: discriminator || String(task['submittedAt'] || '').slice(0, 16),
              variables: { taskTitle, workerName },
            },
            db
          )
        );
        await notifyAdminsByEmail({
          db,
          eventType: 'admin.submission_awaiting_review',
          entityId,
          discriminator: discriminator || String(task['submittedAt'] || '').slice(0, 16),
          variables: { taskTitle, workerName },
        });
        return { status: 200, body: { ok: true, results } };
      }

      if (eventType === 'task.updated' || eventType === 'task.reassigned' || eventType === 'client.requires_attention') {
        const targetUid = workerId && actor.uid !== workerId ? workerId : clientId;
        const target = await resolveUserEmailAndName(db, targetUid);
        results.push(
          await enqueueAndSendEmail(
            {
              eventType,
              entityId,
              userId: targetUid,
              recipientEmail: target.email,
              recipientName: target.name,
              discriminator: discriminator || String(task['updatedAt'] || '').slice(0, 16),
              variables: { taskTitle, details: String(task['correctionNotes'] || task['adminNotes'] || '') },
            },
            db
          )
        );
        return { status: 200, body: { ok: true, results } };
      }
    }

    // --- Submission events ---
    if (eventType.startsWith('submission.')) {
      if (!entityId) return { status: 400, body: { error: 'Submission entityId required.' } };
      const subSnap = await db.collection('assignmentSubmissions').doc(entityId).get();
      if (!subSnap.exists) {
        return { status: 404, body: { error: 'Referenced submission not found.' } };
      }
      const sub = subSnap.data() || {};
      const studentId = String(sub['studentId'] || '');
      const taskTitle = String(sub['assignmentTitle'] || 'Assignment');
      const amountText = `${String(sub['currency'] || 'KES')} ${Number(sub['rewardAmount'] || 0).toLocaleString()}`;
      const feedback = String(sub['reviewerFeedback'] || '');

      if (actor.uid !== studentId && !isStaffActor) {
        return { status: 403, body: { error: 'Not authorized to trigger notifications for this submission.' } };
      }

      const student = await resolveUserEmailAndName(db, studentId);

      if (eventType === 'submission.received' || eventType === 'submission.resubmitted') {
        results.push(
          await enqueueAndSendEmail(
            {
              eventType,
              entityId,
              userId: studentId,
              recipientEmail: student.email,
              recipientName: student.name,
              discriminator: discriminator || String(sub['updatedAt'] || '').slice(0, 16),
              variables: { taskTitle, amount: amountText },
            },
            db
          )
        );
        await notifyAdminsByEmail({
          db,
          eventType:
            eventType === 'submission.resubmitted'
              ? 'admin.submission_awaiting_approval'
              : 'admin.submission_awaiting_review',
          entityId,
          discriminator: discriminator || String(sub['updatedAt'] || '').slice(0, 16),
          variables: { taskTitle, amount: amountText },
        });
        return { status: 200, body: { ok: true, results } };
      }

      if (!isStaffActor) {
        return { status: 403, body: { error: 'Reviewer or admin permissions required for review outcome emails.' } };
      }

      const creditStatus = sub['rewardCredited'] === true ? 'Credited to Wallet' : 'Pending Verification';
      results.push(
        await enqueueAndSendEmail(
          {
            eventType,
            entityId,
            userId: studentId,
            recipientEmail: student.email,
            recipientName: student.name,
            discriminator: discriminator || String(sub['status'] || ''),
            statusLabel: String(sub['status'] || '').replace(/_/g, ' '),
            variables: {
              taskTitle,
              amount: amountText,
              creditStatus,
              reason: feedback || 'Review feedback is available in your submissions portal.',
              statusLabel: String(sub['status'] || '').replace(/_/g, ' '),
            },
            metadata: [
              { label: 'Assignment', value: taskTitle },
              { label: 'Approved Amount', value: amountText },
              { label: 'Wallet Credit Status', value: creditStatus },
              { label: 'Review Status', value: String(sub['status'] || '').replace(/_/g, ' ') },
            ],
          },
          db
        )
      );
      if (eventType === 'submission.approved' && sub['rewardCredited'] === true) {
        results.push(
          await enqueueAndSendEmail(
            {
              eventType: 'payment.earnings_received',
              entityId: String(sub['transactionId'] || entityId),
              userId: studentId,
              recipientEmail: student.email,
              recipientName: student.name,
              variables: {
                taskTitle,
                amount: amountText,
                reference: String(sub['transactionId'] || entityId),
              },
            },
            db
          )
        );
      }
      return { status: 200, body: { ok: true, results } };
    }

    return { status: 400, body: { error: `Event ${eventType} cannot be triggered via this route.` } };
  } catch (err) {
    return {
      status: 500,
      body: { error: err instanceof Error ? err.message : 'Unable to process email trigger.' },
    };
  }
}

/**
 * Retries a single queued/failed email notification using stored rendered HTML/text.
 * NEVER fabricates delivered status.
 */
async function executeQueueRetry(
  db: Firestore,
  eventId: string,
  source: 'retry_worker' | 'admin_retry'
): Promise<HttpResult> {
  const qRef = db.collection('emailQueue').doc(eventId);
  const qSnap = await qRef.get();
  if (!qSnap.exists) {
    return { status: 404, body: { error: 'Email queue record not found.' } };
  }
  const q = qSnap.data() || {};
  const currentStatus = String(q['status'] || '');
  if (currentStatus === 'delivered' || currentStatus === 'sent_to_provider') {
    return { status: 409, body: { error: `Email already has status "${currentStatus}" and cannot be retried.` } };
  }

  const settings = await getEmailSystemSettings(db);
  const envFrom = formatFromHeader(settings.senderName, settings.senderEmail);
  const fromHeader = envFrom || String(q['fromHeader'] || '');
  const apiKey = (process.env['RESEND_API_KEY'] || '').trim();
  const attempt = Number(q['attempts'] || 0) + 1;
  const maxRetries = Number(q['maxRetries'] || settings.maxRetries || 5);
  const now = new Date().toISOString();

  if (!apiKey || !fromHeader) {
    await db.collection('emailNotifications').doc(eventId).set(
      { lastError: 'Email provider env vars (RESEND_API_KEY / RESEND_FROM_EMAIL) are not configured.', updatedAt: now },
      { merge: true }
    );
    return {
      status: 503,
      body: {
        error: 'Email provider not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL on the server.',
        configurationRequired: true,
      },
    };
  }

  await qRef.set({ status: 'processing', attempts: attempt, updatedAt: now }, { merge: true });
  await db.collection('emailNotifications').doc(eventId).set(
    { status: 'processing', attempts: attempt, updatedAt: now },
    { merge: true }
  );

  const sendRes = await sendViaResend({
    from: fromHeader,
    to: String(q['recipientEmail'] || ''),
    subject: String(q['subject'] || 'TASKPAY Notification'),
    html: String(q['html'] || ''),
    text: String(q['text'] || ''),
    replyTo: String(q['replyTo'] || settings.supportEmail),
    idempotencyKey: `${eventId}_r${attempt}`,
  });

  const doneAt = new Date().toISOString();
  let newStatus: EmailDeliveryStatus;
  let nextRetryAt: string | null = null;

  if (sendRes.ok && sendRes.providerMessageId) {
    newStatus = 'sent_to_provider';
  } else if (sendRes.retryable && attempt < maxRetries) {
    newStatus = 'retry_scheduled';
    nextRetryAt = computeNextRetryIso(attempt, settings.retryBaseMinutes);
  } else {
    newStatus = 'failed';
  }

  const updateFields: Record<string, unknown> = {
    status: newStatus,
    attempts: attempt,
    providerMessageId: sendRes.providerMessageId || String(q['providerMessageId'] || ''),
    lastError: sendRes.error || '',
    nextRetryAt,
    updatedAt: doneAt,
  };
  if (newStatus === 'sent_to_provider') updateFields['sentAt'] = doneAt;

  await qRef.set(updateFields, { merge: true });
  await db.collection('emailNotifications').doc(eventId).set(updateFields, { merge: true });
  await appendDeliveryLog(db, {
    eventId,
    eventType: String(q['eventType'] || ''),
    recipientEmail: String(q['recipientEmail'] || ''),
    status: newStatus,
    attempt,
    provider: 'resend',
    providerMessageId: sendRes.providerMessageId,
    httpStatus: sendRes.httpStatus,
    error: sendRes.error,
    source,
  });

  return {
    status: sendRes.ok ? 200 : 502,
    body: {
      ok: sendRes.ok,
      eventId,
      status: newStatus,
      attempts: attempt,
      providerMessageId: sendRes.providerMessageId || null,
      error: sendRes.error || null,
      nextRetryAt,
    },
  };
}

/**
 * POST /api/emails/retry-queue
 * Processes due `retry_scheduled` queue items (authenticated by Admin ID token OR EMAIL_CRON_SECRET).
 */
export async function handleProcessRetryQueue(
  authorizationHeader: string | undefined
): Promise<HttpResult> {
  const db = getAdminDbOrNull();
  if (!db) {
    return { status: 503, body: { error: 'Firebase Admin Firestore is not configured.' } };
  }

  const cronSecret = (process.env['EMAIL_CRON_SECRET'] || '').trim();
  const token = (authorizationHeader || '').replace(/^Bearer\s+/i, '').trim();
  let authorized = false;

  if (cronSecret && token && token.length === cronSecret.length) {
    try {
      authorized = crypto.timingSafeEqual(Buffer.from(token, 'utf8'), Buffer.from(cronSecret, 'utf8'));
    } catch {
      authorized = false;
    }
  }

  if (!authorized) {
    const authRes = await requireFirebaseAuth(authorizationHeader);
    if (authRes.error || !authRes.actor) return authRes.error!;
    if (!(await isAdminOrEmailStaff(authRes.actor, db))) {
      return { status: 403, body: { error: 'Admin permissions required to process email retry queue.' } };
    }
  }

  const nowIso = new Date().toISOString();
  const dueSnap = await db
    .collection('emailQueue')
    .where('status', '==', 'retry_scheduled')
    .limit(25)
    .get();

  const processed: Array<{ eventId: string; status: unknown }> = [];
  for (const docSnap of dueSnap.docs) {
    const data = docSnap.data() || {};
    const nextRetryAt = typeof data['nextRetryAt'] === 'string' ? data['nextRetryAt'] : '';
    if (nextRetryAt && nextRetryAt > nowIso) continue;
    const res = await executeQueueRetry(db, docSnap.id, 'retry_worker');
    processed.push({ eventId: docSnap.id, status: res.body['status'] || res.status });
  }

  return { status: 200, body: { ok: true, processedCount: processed.length, processed } };
}

/**
 * POST /api/webhooks/resend
 * Verifies Svix/Resend HMAC-SHA256 signature against exact raw request body
 * and updates delivery records ONLY from verified provider webhook events.
 */
export async function handleResendWebhook(
  rawBody: Buffer,
  headers: {
    svixId?: string;
    svixTimestamp?: string;
    svixSignature?: string;
  }
): Promise<HttpResult> {
  const secret = (process.env['RESEND_WEBHOOK_SECRET'] || '').trim();
  if (!secret) {
    return {
      status: 503,
      body: { error: 'RESEND_WEBHOOK_SECRET is not configured.', configurationRequired: true },
    };
  }

  const verify = verifyResendWebhookSignature({
    rawBody,
    svixId: headers.svixId,
    svixTimestamp: headers.svixTimestamp,
    svixSignature: headers.svixSignature,
    secret,
  });
  if (!verify.valid) {
    return { status: 401, body: { error: verify.reason || 'Invalid Resend webhook signature.' } };
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { error: 'Invalid JSON payload.' } };
  }

  const webhookType = String(payload['type'] || '').trim().toLowerCase();
  const data = (payload['data'] || {}) as Record<string, unknown>;
  const providerMessageId = String(data['email_id'] || data['id'] || '').trim();
  const newStatus = mapResendWebhookEventToStatus(webhookType);

  if (!newStatus || !providerMessageId) {
    return { status: 200, body: { received: true, ignored: true, type: webhookType } };
  }

  const db = getAdminDbOrNull();
  if (!db) {
    return { status: 503, body: { error: 'Firebase Admin Firestore is not configured.' } };
  }

  const matchSnap = await db
    .collection('emailNotifications')
    .where('providerMessageId', '==', providerMessageId)
    .limit(1)
    .get();

  const now = new Date().toISOString();
  if (matchSnap.empty) {
    return { status: 200, body: { received: true, matched: false, providerMessageId } };
  }

  const docSnap = matchSnap.docs[0];
  const eventId = docSnap.id;
  const existing = docSnap.data() || {};
  const bounceInfo = (data['bounce'] || {}) as Record<string, unknown>;
  const errorMsg =
    typeof bounceInfo['message'] === 'string'
      ? bounceInfo['message']
      : webhookType === 'email.complained'
      ? 'Recipient marked email as spam/complaint.'
      : webhookType === 'email.delivery_delayed'
      ? 'Delivery delayed by recipient mail server.'
      : '';

  const updateFields: Record<string, unknown> = {
    status: newStatus,
    lastWebhookEvent: webhookType,
    updatedAt: now,
  };
  if (newStatus === 'delivered') updateFields['deliveredAt'] = now;
  if (errorMsg) updateFields['lastError'] = errorMsg.slice(0, 400);

  await db.collection('emailNotifications').doc(eventId).set(updateFields, { merge: true });
  await db.collection('emailQueue').doc(eventId).set(updateFields, { merge: true });
  await appendDeliveryLog(db, {
    eventId,
    eventType: String(existing['eventType'] || ''),
    recipientEmail: String(existing['recipientEmail'] || ''),
    status: newStatus,
    attempt: Number(existing['attempts'] || 1),
    provider: 'resend',
    providerMessageId,
    error: errorMsg,
    source: 'webhook',
  });

  if (newStatus === 'bounced') {
    await notifyAdminsByEmail({
      db,
      eventType: 'admin.failed_email_delivery',
      entityId: `${eventId}_bounce`,
      variables: {
        reference: eventId,
        details: `Email to ${String(existing['recipientEmail'] || '')} reported ${webhookType}. ${errorMsg}`,
      },
      skipAdminFailureAlert: true,
    });
  }

  return { status: 200, body: { received: true, matched: true, eventId, status: newStatus } };
}

/**
 * GET /api/emails/overview
 * Returns honest KPI counts, recent email activity/queue/logs, settings, and env status for Admin UI.
 */
export async function handleEmailOverview(
  authorizationHeader: string | undefined,
  params?: { status?: string; eventType?: string; search?: string }
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const db = getAdminDbOrNull();
  if (!(await isAdminOrEmailStaff(authRes.actor, db))) {
    return { status: 403, body: { error: 'Authorized admin or staff permissions required.' } };
  }

  const providerStatus = getEmailProviderStatus();
  const settings = await getEmailSystemSettings(db);

  if (!db) {
    return {
      status: 200,
      body: {
        providerStatus,
        settings,
        metrics: {
          totalSent: 0,
          delivered: 0,
          pending: 0,
          failed: 0,
          retryScheduled: 0,
          todayActivity: 0,
        },
        notifications: [],
        logs: [],
        catalog: EMAIL_EVENT_CATALOG.map((c) => ({ ...c, categoryLabel: EMAIL_CATEGORY_LABELS[c.category] })),
        templates: [],
      },
    };
  }

  const [notifSnap, logSnap, tplSnap] = await Promise.all([
    db.collection('emailNotifications').orderBy('createdAt', 'desc').limit(200).get(),
    db.collection('emailDeliveryLogs').orderBy('createdAt', 'desc').limit(150).get(),
    db.collection('emailTemplates').get(),
  ]);

  const allNotifs: Array<Record<string, unknown>> = notifSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Record<string, unknown>),
  }));
  const todayPrefix = new Date().toISOString().slice(0, 10);

  const metrics = {
    totalSent: allNotifs.filter((n) => n['status'] === 'sent_to_provider' || n['status'] === 'delivered').length,
    delivered: allNotifs.filter((n) => n['status'] === 'delivered').length,
    pending: allNotifs.filter((n) => n['status'] === 'queued' || n['status'] === 'processing').length,
    failed: allNotifs.filter((n) => n['status'] === 'failed' || n['status'] === 'bounced').length,
    retryScheduled: allNotifs.filter((n) => n['status'] === 'retry_scheduled').length,
    todayActivity: allNotifs.filter((n) => String(n['createdAt'] || '').startsWith(todayPrefix)).length,
  };

  const statusFilter = (params?.status || '').trim().toLowerCase();
  const eventFilter = (params?.eventType || '').trim().toLowerCase();
  const search = (params?.search || '').trim().toLowerCase();

  const filteredNotifs = allNotifs.filter((n) => {
    if (statusFilter && statusFilter !== 'all' && String(n['status'] || '').toLowerCase() !== statusFilter) return false;
    if (eventFilter && eventFilter !== 'all' && !String(n['eventType'] || '').toLowerCase().includes(eventFilter)) return false;
    if (search) {
      const hay = `${String(n['recipientEmail'] || '')} ${String(n['subject'] || '')} ${String(n['eventType'] || '')} ${String(n['id'] || '')}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const logs = logSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));
  const templates = tplSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));

  return {
    status: 200,
    body: {
      providerStatus,
      settings,
      metrics,
      notifications: filteredNotifs,
      logs,
      catalog: EMAIL_EVENT_CATALOG.map((c) => ({ ...c, categoryLabel: EMAIL_CATEGORY_LABELS[c.category] })),
      templates,
    },
  };
}

/**
 * POST /api/emails/admin/retry
 * Retries one failed or retry_scheduled email record.
 */
export async function handleEmailAdminRetry(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const db = getAdminDbOrNull();
  if (!db) return { status: 503, body: { error: 'Firebase Admin Firestore is not configured.' } };
  if (!(await isAdminOrEmailStaff(authRes.actor, db))) {
    return { status: 403, body: { error: 'Admin permissions required.' } };
  }
  const eventId = String(body?.['eventId'] || '').trim();
  if (!eventId) return { status: 400, body: { error: 'eventId is required.' } };
  return executeQueueRetry(db, eventId, 'admin_retry');
}

/**
 * POST /api/emails/admin/templates
 * Saves or toggles an email template override in Firestore.
 */
export async function handleEmailAdminSaveTemplate(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const db = getAdminDbOrNull();
  if (!db) return { status: 503, body: { error: 'Firebase Admin Firestore is not configured.' } };
  if (!(await isSuperAdminOrSettingsAdmin(authRes.actor, db))) {
    return { status: 403, body: { error: 'Super Admin or settings admin permissions required.' } };
  }

  const eventType = String(body?.['eventType'] || '').trim();
  const def = getEventDefinition(eventType);
  if (!def) return { status: 400, body: { error: 'Invalid eventType.' } };

  const active = isMandatoryEventType(eventType) ? true : body?.['active'] !== false;
  const docId = eventType.replace(/\./g, '_');
  const now = new Date().toISOString();
  const payload = {
    id: docId,
    eventType,
    category: def.category,
    label: def.label,
    subject: sanitizeHeaderText(body?.['subject'] || def.defaultSubject, 180),
    heading: String(body?.['heading'] || def.defaultHeading).trim().slice(0, 120),
    body: String(body?.['body'] || def.defaultBody).trim().slice(0, 4000),
    ctaLabel: String(body?.['ctaLabel'] || def.defaultCtaLabel).trim().slice(0, 60),
    ctaPath: String(body?.['ctaPath'] || def.defaultCtaPath).trim().slice(0, 300),
    active,
    mandatory: def.mandatory,
    updatedAt: now,
    updatedBy: authRes.actor.uid,
  };

  await db.collection('emailTemplates').doc(docId).set(payload, { merge: true });
  return { status: 200, body: { ok: true, template: payload } };
}

/**
 * POST /api/emails/admin/preview
 * Safely renders a template preview with sample escaped variables (zero raw injection).
 */
export async function handleEmailAdminPreview(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const db = getAdminDbOrNull();
  if (!(await isAdminOrEmailStaff(authRes.actor, db))) {
    return { status: 403, body: { error: 'Admin permissions required.' } };
  }

  const eventType = String(body?.['eventType'] || '').trim() as EmailEventType;
  if (!getEventDefinition(eventType)) {
    return { status: 400, body: { error: 'Invalid eventType.' } };
  }

  const settings = await getEmailSystemSettings(db);
  const rendered = renderEmailTemplate({
    eventType,
    recipientName: authRes.actor.name || 'Preview Recipient',
    appBaseUrl: getAppBaseUrl(),
    supportEmail: settings.supportEmail,
    senderName: settings.senderName,
    statusLabel: 'Template Preview',
    metadata: [
      { label: 'Event Key', value: eventType },
      { label: 'Reference', value: 'TP-PREVIEW-001' },
      { label: 'Amount', value: 'KES 1,500' },
    ],
    variables: {
      taskTitle: 'Sample Academic Research Brief',
      workerName: 'Jane Doe',
      clientName: 'John Smith',
      amount: 'KES 1,500',
      charge: 'KES 375',
      netAmount: 'KES 1,125',
      creditStatus: 'Credited to Wallet',
      deadline: '2026-12-31',
      reference: 'TP-PREVIEW-001',
      reason: 'Sample reviewer feedback note for preview.',
      details: 'Sample operational notification detail.',
      statusLabel: 'Approved',
    },
    override: {
      subject: typeof body?.['subject'] === 'string' ? body['subject'] : undefined,
      heading: typeof body?.['heading'] === 'string' ? body['heading'] : undefined,
      body: typeof body?.['body'] === 'string' ? body['body'] : undefined,
      ctaLabel: typeof body?.['ctaLabel'] === 'string' ? body['ctaLabel'] : undefined,
      ctaPath: typeof body?.['ctaPath'] === 'string' ? body['ctaPath'] : undefined,
    },
  });

  return { status: 200, body: { ok: true, preview: rendered } };
}

/**
 * POST /api/emails/admin/test
 * Sends a real test email strictly to the authenticated admin's own verified email address.
 * Never fabricates success if RESEND_API_KEY / RESEND_FROM_EMAIL are missing.
 */
export async function handleEmailAdminSendTest(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;
  const db = getAdminDbOrNull();
  if (!(await isAdminOrEmailStaff(actor, db))) {
    return { status: 403, body: { error: 'Authorized admin permissions required.' } };
  }
  if (!actor.emailVerified || !actor.email) {
    return { status: 403, body: { error: 'A verified administrator email is required to send a test email.' } };
  }

  const requestedEvent = String(body?.['eventType'] || 'submission.approved').trim() as EmailEventType;
  const eventType: EmailEventType = getEventDefinition(requestedEvent) ? requestedEvent : 'submission.approved';
  const status = getEmailProviderStatus();
  if (!status.readyToSend) {
    return {
      status: 503,
      body: {
        ok: false,
        error: 'Cannot send live test email: RESEND_API_KEY and RESEND_FROM_EMAIL must be configured on the server.',
        configurationRequired: true,
        missingEnvVars: status.missingEnvVars,
      },
    };
  }

  const res = await enqueueAndSendEmail(
    {
      eventType,
      entityId: `test_${Date.now()}`,
      recipientEmail: actor.email,
      recipientName: actor.name || 'TASKPAY Admin',
      userId: actor.uid,
      statusLabel: 'Live Test Email',
      forceBypassPreference: true,
      skipAdminFailureAlert: true,
      metadata: [
        { label: 'Test Triggered By', value: actor.email },
        { label: 'Template Tested', value: eventType },
        { label: 'Provider', value: 'Resend API' },
      ],
      variables: {
        taskTitle: 'TASKPAY Email Engine Diagnostic Test',
        amount: 'KES 1,000',
        charge: 'KES 250',
        netAmount: 'KES 750',
        creditStatus: 'Diagnostic Only (No Wallet Mutation)',
        reference: `TEST-${Date.now().toString(36).toUpperCase()}`,
        reason: 'This is a live delivery diagnostic triggered from the Admin Email Control Centre.',
        details: 'No real task, payment, or wallet balance was modified.',
        statusLabel: 'Test Successful',
      },
    },
    db
  );

  return {
    status: res.status === 'sent_to_provider' ? 200 : 502,
    body: {
      ok: res.status === 'sent_to_provider',
      eventId: res.eventId,
      status: res.status,
      recipientEmail: actor.email,
      providerMessageId: res.providerMessageId || null,
      error: res.error || null,
    },
  };
}

/**
 * POST /api/emails/admin/settings
 * Updates global email notification settings (never writes secrets to Firestore!).
 */
export async function handleEmailAdminSaveSettings(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const db = getAdminDbOrNull();
  if (!db) return { status: 503, body: { error: 'Firebase Admin Firestore is not configured.' } };
  if (!(await isSuperAdminOrSettingsAdmin(authRes.actor, db))) {
    return { status: 403, body: { error: 'Super Admin or settings admin permissions required.' } };
  }

  const maxRetries = Number(body?.['maxRetries']);
  const retryBase = Number(body?.['retryBaseMinutes']);
  const adminAlertEmails = normalizeAdminAlertEmails(body?.['adminAlertEmails']);
  const payload: EmailSystemSettings = {
    senderName: sanitizeHeaderText(body?.['senderName'] || 'TASKPAY Notifications', 80),
    senderEmail: sanitizeEmailAddress(body?.['senderEmail'] || '') || sanitizeEmailAddress(process.env['RESEND_FROM_EMAIL'] || ''),
    supportEmail: sanitizeEmailAddress(body?.['supportEmail'] || '') || BOOTSTRAP_SUPER_ADMIN_EMAIL,
    autoNotificationsEnabled: body?.['autoNotificationsEnabled'] !== false,
    maxRetries: Number.isFinite(maxRetries) && maxRetries >= 1 && maxRetries <= 10 ? Math.floor(maxRetries) : 5,
    retryBaseMinutes: Number.isFinite(retryBase) && retryBase >= 1 && retryBase <= 60 ? Math.floor(retryBase) : 1,
    adminAlertEmails: adminAlertEmails.length > 0 ? adminAlertEmails : [BOOTSTRAP_SUPER_ADMIN_EMAIL],
    updatedAt: new Date().toISOString(),
    updatedBy: authRes.actor.uid,
  };

  await db.collection('emailSystemSettings').doc('global').set(payload, { merge: true });
  return { status: 200, body: { ok: true, settings: payload } };
}
