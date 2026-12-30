import crypto from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminConfigStatus, getAdminDbOrNull } from './firebaseAdmin.js';
import {
  DEFAULT_ACTIVATION_FEE_KES,
  DEFAULT_WITHDRAWAL_CHARGE_PERCENT,
  buildWebhookEventId,
  detectPaystackKeyMode,
  generatePaymentReference,
  isValidPaymentReference,
  normalizeKenyanPhone,
  type PaystackKeyMode,
  validateActivationVerification,
  verifyAnyPaystackWebhookSignature,
} from './paystackUtils.js';
import { checkClientOnboardingAccess } from './onboardingGuard.js';

export const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'sswastasksorg@gmail.com';
const PAYSTACK_API_BASE = 'https://api.paystack.co';

export interface HttpResult {
  status: number;
  body: Record<string, unknown>;
}

export interface PaymentPlatformConfig {
  activationFeeKes: number;
  withdrawalChargePercent: number;
  activationRequired: boolean;
  paystackTransfersApproved: boolean;
  minWithdrawalKes: number;
  maxWithdrawalKes: number;
  currency: 'KES';
  updatedAt?: string;
  updatedBy?: string;
}

export interface IntegrationStatusReport {
  paystackSecretConfigured: boolean;
  paystackPublicConfigured: boolean;
  paystackWebhookSecretConfigured: boolean;
  paystackTransfersEnabledEnv: boolean;
  paystackDvaEnabledEnv: boolean;
  paystackAirtelEnabledEnv: boolean;
  keyMode: PaystackKeyMode;
  firebaseProjectIdConfigured: boolean;
  firebaseAdminFirestoreConfigured: boolean;
  appBaseUrlConfigured: boolean;
  appBaseUrl: string;
  missingEnvVars: string[];
  readyForLiveCollections: boolean;
  readyForLiveWithdrawals: boolean;
  readyForDva: boolean;
}

export interface VerifiedActor {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

const DEFAULT_CONFIG: PaymentPlatformConfig = {
  activationFeeKes: DEFAULT_ACTIVATION_FEE_KES,
  withdrawalChargePercent: DEFAULT_WITHDRAWAL_CHARGE_PERCENT,
  activationRequired: true,
  paystackTransfersApproved: false,
  minWithdrawalKes: 100,
  maxWithdrawalKes: 150000,
  currency: 'KES',
};

export function getAppBaseUrl(): string {
  const configured = (process.env['APP_BASE_URL'] || '').trim().replace(/\/+$/, '');
  return configured || 'https://taskpaycom.vercel.app';
}

export function getIntegrationStatus(): IntegrationStatusReport {
  const adminStatus = getAdminConfigStatus();
  const rawSecret = (process.env['PAYSTACK_SECRET_KEY'] || '').trim();
  const rawPublic = (process.env['PAYSTACK_PUBLIC_KEY'] || '').trim();
  const hasSecret = Boolean(rawSecret);
  const hasPublic = Boolean(rawPublic);
  const hasWebhookSecret = Boolean((process.env['PAYSTACK_WEBHOOK_SECRET'] || '').trim());
  const transfersEnabledEnv = (process.env['PAYSTACK_TRANSFERS_ENABLED'] || '').trim().toLowerCase() === 'true';
  const dvaEnabledEnv = (process.env['PAYSTACK_DVA_ENABLED'] || '').trim().toLowerCase() === 'true';
  const airtelEnabledEnv = (process.env['PAYSTACK_AIRTEL_ENABLED'] || '').trim().toLowerCase() === 'true';
  const hasAppBaseUrl = Boolean((process.env['APP_BASE_URL'] || '').trim());
  const keyMode = detectPaystackKeyMode(rawSecret, rawPublic);

  const missingEnvVars: string[] = [];
  if (!hasSecret) missingEnvVars.push('PAYSTACK_SECRET_KEY');
  if (!hasPublic) missingEnvVars.push('PAYSTACK_PUBLIC_KEY');
  if (!hasWebhookSecret) missingEnvVars.push('PAYSTACK_WEBHOOK_SECRET');
  if (!transfersEnabledEnv) missingEnvVars.push('PAYSTACK_TRANSFERS_ENABLED="true" (only after Paystack enables Transfers)');
  if (!dvaEnabledEnv) missingEnvVars.push('PAYSTACK_DVA_ENABLED="true" (only for approved Nigerian DVA merchants)');
  for (const v of adminStatus.missingVars) {
    if (!missingEnvVars.includes(v)) missingEnvVars.push(v);
  }
  if (!hasAppBaseUrl) missingEnvVars.push('APP_BASE_URL');

  const readyForLiveCollections = hasSecret && adminStatus.hasAdminFirestoreAccess;
  const readyForLiveWithdrawals = readyForLiveCollections && transfersEnabledEnv;
  const readyForDva = readyForLiveCollections && dvaEnabledEnv;

  return {
    paystackSecretConfigured: hasSecret,
    paystackPublicConfigured: hasPublic,
    paystackWebhookSecretConfigured: hasWebhookSecret,
    paystackTransfersEnabledEnv: transfersEnabledEnv,
    paystackDvaEnabledEnv: dvaEnabledEnv,
    paystackAirtelEnabledEnv: airtelEnabledEnv,
    keyMode,
    firebaseProjectIdConfigured: Boolean(process.env['FIREBASE_PROJECT_ID']),
    firebaseAdminFirestoreConfigured: adminStatus.hasAdminFirestoreAccess,
    appBaseUrlConfigured: hasAppBaseUrl,
    appBaseUrl: getAppBaseUrl(),
    missingEnvVars,
    readyForLiveCollections,
    readyForLiveWithdrawals,
    readyForDva,
  };
}

function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader || typeof authorizationHeader !== 'string') return null;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function requireFirebaseAuth(
  authorizationHeader: string | undefined
): Promise<{ actor?: VerifiedActor; error?: HttpResult }> {
  const token = extractBearerToken(authorizationHeader);
  if (!token) {
    return {
      error: {
        status: 401,
        body: { error: 'Authentication required. Missing Bearer ID token.' },
      },
    };
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    return {
      actor: {
        uid: decoded.uid,
        email: (decoded.email || '').toLowerCase(),
        emailVerified: Boolean(decoded.email_verified),
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
      },
    };
  } catch {
    return {
      error: {
        status: 401,
        body: { error: 'Invalid or expired authentication token.' },
      },
    };
  }
}

export async function isSuperAdminActor(actor: VerifiedActor, db: Firestore): Promise<boolean> {
  if (actor.emailVerified && actor.email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  if (!actor.emailVerified) return false;
  const staffSnap = await db.collection('staffProfiles').doc(actor.uid).get();
  if (!staffSnap.exists) return false;
  const data = staffSnap.data() || {};
  return data['active'] === true && data['role'] === 'super_admin';
}

export async function isFinanceOrAdminActor(actor: VerifiedActor, db: Firestore): Promise<boolean> {
  if (await isSuperAdminActor(actor, db)) return true;
  if (!actor.emailVerified) return false;
  const staffSnap = await db.collection('staffProfiles').doc(actor.uid).get();
  if (!staffSnap.exists) return false;
  const data = staffSnap.data() || {};
  if (data['active'] !== true) return false;
  const role = String(data['role'] || '');
  const perms = Array.isArray(data['permissions']) ? data['permissions'].map(String) : [];
  return (
    role === 'admin' ||
    role === 'finance_officer' ||
    perms.includes('view_finance') ||
    perms.includes('manage_withdrawals')
  );
}

export async function getPaymentConfig(db: Firestore | null): Promise<PaymentPlatformConfig> {
  if (!db) return { ...DEFAULT_CONFIG };
  try {
    const snap = await db.collection('platformSettings').doc('payments').get();
    if (!snap.exists) return { ...DEFAULT_CONFIG };
    const data = snap.data() || {};
    const fee = Number(data['activationFeeKes']);
    const charge = Number(data['withdrawalChargePercent']);
    const minW = Number(data['minWithdrawalKes']);
    const maxW = Number(data['maxWithdrawalKes']);
    return {
      activationFeeKes: Number.isFinite(fee) && fee >= 1 ? Number(fee.toFixed(2)) : DEFAULT_CONFIG.activationFeeKes,
      withdrawalChargePercent:
        Number.isFinite(charge) && charge >= 0 && charge <= 90
          ? Number(charge.toFixed(2))
          : DEFAULT_CONFIG.withdrawalChargePercent,
      activationRequired:
        typeof data['activationRequired'] === 'boolean'
          ? data['activationRequired']
          : DEFAULT_CONFIG.activationRequired,
      paystackTransfersApproved:
        typeof data['paystackTransfersApproved'] === 'boolean'
          ? data['paystackTransfersApproved']
          : DEFAULT_CONFIG.paystackTransfersApproved,
      minWithdrawalKes: Number.isFinite(minW) && minW >= 1 ? Number(minW.toFixed(2)) : DEFAULT_CONFIG.minWithdrawalKes,
      maxWithdrawalKes:
        Number.isFinite(maxW) && maxW >= (Number.isFinite(minW) ? minW : 1)
          ? Number(maxW.toFixed(2))
          : DEFAULT_CONFIG.maxWithdrawalKes,
      currency: 'KES',
      updatedAt: typeof data['updatedAt'] === 'string' ? data['updatedAt'] : undefined,
      updatedBy: typeof data['updatedBy'] === 'string' ? data['updatedBy'] : undefined,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function callPaystack<T = Record<string, unknown>>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {}
): Promise<{ ok: boolean; status: number; message?: string; data?: T }> {
  const secretKey = (process.env['PAYSTACK_SECRET_KEY'] || '').trim();
  if (!secretKey) {
    return { ok: false, status: 503, message: 'PAYSTACK_SECRET_KEY is not configured.' };
  }
  const resp = await fetch(`${PAYSTACK_API_BASE}${path}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let parsed: Record<string, unknown> = {};
  try {
    parsed = (await resp.json()) as Record<string, unknown>;
  } catch {
    return { ok: false, status: resp.status, message: 'Unexpected non-JSON response from Paystack.' };
  }
  if (!resp.ok || parsed['status'] !== true) {
    return {
      ok: false,
      status: resp.status || 502,
      message: typeof parsed['message'] === 'string' ? parsed['message'] : 'Paystack request failed.',
    };
  }
  return { ok: true, status: resp.status, data: parsed['data'] as T };
}

function getAuditId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

export async function writePaymentAudit(
  db: Firestore,
  entry: {
    actorId: string;
    actorEmail?: string;
    action: string;
    reference?: string;
    targetType: string;
    targetId: string;
    amountKes?: number;
    details: string;
    tx?: Transaction;
  }
) {
  const id = getAuditId('paud');
  const payload = {
    id,
    actorId: entry.actorId,
    actorEmail: entry.actorEmail || '',
    action: entry.action,
    reference: entry.reference || '',
    targetType: entry.targetType,
    targetId: entry.targetId,
    amountKes: entry.amountKes ?? 0,
    details: entry.details.slice(0, 600),
    createdAt: new Date().toISOString(),
  };
  const ref = db.collection('paymentAuditLogs').doc(id);
  if (entry.tx) {
    entry.tx.set(ref, payload);
  } else {
    await ref.set(payload);
  }
}

export function missingConfigResponse(missingEnvVars: string[], message: string): HttpResult {
  return {
    status: 503,
    body: {
      error: message,
      configurationRequired: true,
      missingEnvVars,
    },
  };
}

export async function emitPaymentEmailSafe(
  db: Firestore,
  params: {
    eventType:
      | 'payment.activation_initiated'
      | 'payment.activation_successful'
      | 'payment.activation_failed'
      | 'payment.verified'
      | 'payment.wallet_debited'
      | 'payment.withdrawal_submitted'
      | 'payment.withdrawal_approved'
      | 'payment.withdrawal_rejected'
      | 'payment.withdrawal_processing'
      | 'payment.withdrawal_completed'
      | 'payment.withdrawal_failed'
      | 'payment.reversal_refund_processed';
    entityId: string;
    recipientEmail: string;
    recipientName: string;
    userId?: string;
    discriminator?: string;
    variables?: Record<string, string | number | undefined | null>;
    metadata?: Array<{ label: string; value: string }>;
  }
) {
  if (!params.recipientEmail) return;
  try {
    const { enqueueAndSendEmail } = await import('./emailCore.js');
    await enqueueAndSendEmail(
      {
        ...params,
        forceBypassPreference: true,
      },
      db
    );
  } catch (err) {
    console.error('[TASKPAY Email Hook]', err instanceof Error ? err.message : 'unknown');
  }
}

export async function emitAdminPaymentAlertEmailSafe(
  db: Firestore,
  params: {
    eventType: 'admin.withdrawal_awaiting_approval' | 'admin.payment_verification_issue';
    entityId: string;
    discriminator?: string;
    variables?: Record<string, string | number | undefined | null>;
    metadata?: Array<{ label: string; value: string }>;
  }
) {
  try {
    const { notifyAdminsByEmail } = await import('./emailCore.js');
    await notifyAdminsByEmail({ db, ...params });
  } catch (err) {
    console.error('[TASKPAY Admin Email Hook]', err instanceof Error ? err.message : 'unknown');
  }
}

/**
 * GET /api/payments/status
 * Public callers get safe fee/charge config only. Authenticated finance/admin gets env checklist.
 */
export async function handlePaymentStatus(authorizationHeader?: string): Promise<HttpResult> {
  const db = getAdminDbOrNull();
  const config = await getPaymentConfig(db);
  const baseBody: Record<string, unknown> = {
    config: {
      activationFeeKes: config.activationFeeKes,
      withdrawalChargePercent: config.withdrawalChargePercent,
      activationRequired: config.activationRequired,
      paystackTransfersApproved: config.paystackTransfersApproved,
      minWithdrawalKes: config.minWithdrawalKes,
      maxWithdrawalKes: config.maxWithdrawalKes,
      currency: config.currency,
      updatedAt: config.updatedAt || null,
    },
  };

  if (authorizationHeader) {
    const authRes = await requireFirebaseAuth(authorizationHeader);
    if (authRes.actor && db && (await isFinanceOrAdminActor(authRes.actor, db))) {
      baseBody['integration'] = getIntegrationStatus();
    } else if (authRes.actor && !db) {
      const isBootstrap =
        authRes.actor.emailVerified && authRes.actor.email === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase();
      if (isBootstrap) {
        baseBody['integration'] = getIntegrationStatus();
      }
    }
  }

  return { status: 200, body: baseBody };
}

/**
 * POST /api/payments/initialize-activation
 * Initializes a server-authored KSh 50 (or configured fee) Paystack activation payment.
 */
export async function handleInitializeActivation(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  if (!actor.emailVerified) {
    return {
      status: 403,
      body: { error: 'Please verify your email address before activating your workplace.' },
    };
  }

  const normalizedPhone = normalizeKenyanPhone(String(body?.['phone'] || ''));
  if (!normalizedPhone) {
    return {
      status: 400,
      body: { error: 'Enter a valid Kenyan phone number (e.g. 0712345678 or +254712345678).' },
    };
  }

  const status = getIntegrationStatus();
  const db = getAdminDbOrNull();
  const onboardingCheck = await checkClientOnboardingAccess(actor, db);
  if (!onboardingCheck.allowed) {
    return { status: onboardingCheck.status, body: onboardingCheck.body };
  }
  if (!status.readyForLiveCollections || !db) {
    const missing = status.missingEnvVars.filter(
      (v) => v.startsWith('PAYSTACK_SECRET_KEY') || v.startsWith('FIREBASE_')
    );
    return missingConfigResponse(
      missing,
      'Live Paystack activation is awaiting server configuration. No charge was initiated.'
    );
  }

  const userRef = db.collection('users').doc(actor.uid);
  const userSnap = await userRef.get();
  if (userSnap.exists && userSnap.data()?.['accountStatus'] === 'suspended') {
    return { status: 403, body: { error: 'Suspended accounts cannot initialize activation payments.' } };
  }
  if (userSnap.exists && userSnap.data()?.['workplaceActivated'] === true) {
    return {
      status: 409,
      body: { error: 'Your workplace is already activated.', alreadyActivated: true },
    };
  }

  const config = await getPaymentConfig(db);
  const amountKes = config.activationFeeKes;
  const amountSubunit = Math.round(amountKes * 100);
  const reference = generatePaymentReference('TP-ACT');
  const callbackUrl = `${getAppBaseUrl()}/payment-success`;

  const initRes = await callPaystack<{
    authorization_url: string;
    access_code: string;
    reference: string;
  }>('/transaction/initialize', {
    method: 'POST',
    body: {
      email: actor.email,
      amount: amountSubunit,
      currency: 'KES',
      reference,
      callback_url: callbackUrl,
      metadata: {
        purpose: 'workplace_activation',
        userId: actor.uid,
        phone: normalizedPhone,
        amountKes,
        custom_fields: [
          { display_name: 'Purpose', variable_name: 'purpose', value: 'Workplace Activation' },
          { display_name: 'Phone', variable_name: 'phone', value: normalizedPhone },
        ],
      },
    },
  });

  if (!initRes.ok || !initRes.data?.authorization_url) {
    await writePaymentAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'activation_init_failed',
      reference,
      targetType: 'activationPayments',
      targetId: reference,
      amountKes,
      details: initRes.message || 'Paystack transaction initialize failed.',
    });
    return {
      status: initRes.status >= 400 && initRes.status < 600 ? initRes.status : 502,
      body: { error: initRes.message || 'Unable to initialize Paystack checkout.' },
    };
  }

  const now = new Date().toISOString();
  const batch = db.batch();
  batch.set(db.collection('activationPayments').doc(reference), {
    id: reference,
    reference,
    userId: actor.uid,
    userEmail: actor.email,
    userName: actor.name || (userSnap.data()?.['fullName'] as string) || '',
    phone: normalizedPhone,
    amountKes,
    amountSubunit,
    currency: 'KES',
    provider: 'paystack',
    status: 'pending',
    accessCode: initRes.data.access_code || '',
    authorizationUrl: initRes.data.authorization_url,
    verifiedServerSide: false,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(db.collection('transactions').doc(reference), {
    id: reference,
    reference,
    userId: actor.uid,
    userEmail: actor.email,
    phone: normalizedPhone,
    type: 'workplace_activation',
    provider: 'paystack',
    amountKes,
    chargeKes: 0,
    netKes: amountKes,
    currency: 'KES',
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  });
  await batch.commit();

  await writePaymentAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'activation_initialized',
    reference,
    targetType: 'activationPayments',
    targetId: reference,
    amountKes,
    details: `Initialized KSh ${amountKes} workplace activation checkout for ${normalizedPhone}.`,
  });

  await emitPaymentEmailSafe(db, {
    eventType: 'payment.activation_initiated',
    entityId: reference,
    userId: actor.uid,
    recipientEmail: actor.email,
    recipientName: actor.name || String(userSnap.data()?.['fullName'] || 'Member'),
    variables: { amount: `KES ${amountKes}`, reference },
    metadata: [
      { label: 'Reference', value: reference },
      { label: 'Amount', value: `KES ${amountKes}` },
      { label: 'Phone', value: normalizedPhone },
      { label: 'Status', value: 'Pending Checkout' },
    ],
  });

  return {
    status: 200,
    body: {
      reference,
      authorizationUrl: initRes.data.authorization_url,
      accessCode: initRes.data.access_code,
      amountKes,
      currency: 'KES',
      phone: normalizedPhone,
    },
  };
}

/**
 * Shared atomic finalizer for activation payments (idempotent across verify endpoint and webhooks).
 */
async function finalizeVerifiedActivation(params: {
  db: Firestore;
  reference: string;
  verifiedByActorId: string;
  verifiedByEmail?: string;
  paystackData: Record<string, unknown>;
  source: 'verify_endpoint' | 'webhook' | 'admin_manual_verify';
  expectedUserIdOverride?: string;
}): Promise<HttpResult> {
  const { db, reference, verifiedByActorId, verifiedByEmail, paystackData, source } = params;
  const actRef = db.collection('activationPayments').doc(reference);
  const actSnap = await actRef.get();
  if (!actSnap.exists) {
    return { status: 404, body: { error: 'Activation payment reference not found.' } };
  }
  const actData = actSnap.data() || {};
  const recordUserId = String(actData['userId'] || '');
  const expectedUserId = params.expectedUserIdOverride || recordUserId;

  const metadata = (paystackData['metadata'] || {}) as Record<string, unknown>;
  const check = validateActivationVerification({
    paystackStatus: String(paystackData['status'] || ''),
    paystackReference: String(paystackData['reference'] || ''),
    paystackCurrency: String(paystackData['currency'] || ''),
    paystackAmountSubunit: Number(paystackData['amount']),
    paystackMetadataUserId: metadata['userId'] ? String(metadata['userId']) : undefined,
    expectedReference: reference,
    expectedCurrency: String(actData['currency'] || 'KES'),
    expectedAmountSubunit: Number(actData['amountSubunit']),
    expectedUserId,
    storedRecordUserId: recordUserId,
  });

  const now = new Date().toISOString();
  const paystackStatus = String(paystackData['status'] || 'unknown').toLowerCase();
  const paystackId = paystackData['id'] ? String(paystackData['id']) : '';
  const channel = paystackData['channel'] ? String(paystackData['channel']) : '';

  if (!check.valid) {
    const newStatus =
      paystackStatus === 'abandoned'
        ? 'cancelled'
        : paystackStatus === 'failed'
        ? 'failed'
        : 'failed_verification';
    if (actData['status'] !== 'success') {
      await actRef.set(
        {
          status: newStatus,
          paystackStatus,
          paystackTransactionId: paystackId,
          failureReason: check.reason || 'Verification mismatch.',
          updatedAt: now,
        },
        { merge: true }
      );
      await db.collection('transactions').doc(reference).set(
        {
          status: newStatus,
          paystackTransactionId: paystackId,
          failureReason: check.reason || 'Verification mismatch.',
          updatedAt: now,
        },
        { merge: true }
      );
    }
    await writePaymentAudit(db, {
      actorId: verifiedByActorId,
      actorEmail: verifiedByEmail,
      action: 'activation_verification_rejected',
      reference,
      targetType: 'activationPayments',
      targetId: reference,
      amountKes: Number(actData['amountKes'] || 0),
      details: `[${source}] ${check.reason || 'Rejected'}`,
    });
    if (actData['status'] !== 'success') {
      await emitPaymentEmailSafe(db, {
        eventType: 'payment.activation_failed',
        entityId: reference,
        userId: recordUserId,
        recipientEmail: String(actData['userEmail'] || ''),
        recipientName: String(actData['userName'] || 'Member'),
        discriminator: newStatus,
        variables: { reference, reason: check.reason || 'Verification mismatch.' },
        metadata: [
          { label: 'Reference', value: reference },
          { label: 'Amount', value: `KES ${Number(actData['amountKes'] || 0)}` },
          { label: 'Status', value: newStatus },
        ],
      });
      await emitAdminPaymentAlertEmailSafe(db, {
        eventType: 'admin.payment_verification_issue',
        entityId: reference,
        discriminator: newStatus,
        variables: { reference, details: `[${source}] ${check.reason || 'Activation verification failed'}` },
      });
    }
    return {
      status: 400,
      body: {
        verified: false,
        status: newStatus,
        reference,
        error: check.reason || 'Payment verification failed.',
      },
    };
  }

  let alreadyProcessed = false;
  await db.runTransaction(async (tx) => {
    const freshAct = await tx.get(actRef);
    const freshData = freshAct.data() || {};
    if (freshData['status'] === 'success' && freshData['verifiedServerSide'] === true) {
      alreadyProcessed = true;
      return;
    }

    const amountKes = Number(freshData['amountKes'] || 0);
    const phone = String(freshData['phone'] || '');

    tx.set(
      actRef,
      {
        status: 'success',
        verifiedServerSide: true,
        paystackStatus: 'success',
        paystackTransactionId: paystackId,
        channel,
        paidAt: typeof paystackData['paid_at'] === 'string' ? paystackData['paid_at'] : now,
        verifiedAt: now,
        verifiedSource: source,
        updatedAt: now,
      },
      { merge: true }
    );

    tx.set(
      db.collection('transactions').doc(reference),
      {
        status: 'success',
        paystackTransactionId: paystackId,
        channel,
        verifiedAt: now,
        updatedAt: now,
      },
      { merge: true }
    );

    tx.set(
      db.collection('users').doc(recordUserId),
      {
        workplaceActivated: true,
        workplaceActivatedAt: now,
        activationPaymentRef: reference,
        activationPhone: phone,
        updatedAt: now,
      },
      { merge: true }
    );

    tx.set(
      db.collection('studentProfiles').doc(recordUserId),
      {
        workplaceActivated: true,
        workplaceActivatedAt: now,
        activationPaymentRef: reference,
        activationPhone: phone,
        updatedAt: now,
      },
      { merge: true }
    );

    const ledgerId = `led_act_${reference}`;
    tx.set(db.collection('walletLedger').doc(ledgerId), {
      id: ledgerId,
      userId: recordUserId,
      reference,
      type: 'activation_payment',
      direction: 'credit_platform',
      amountKes,
      currency: 'KES',
      status: 'completed',
      description: `One-time workplace activation payment verified via Paystack (${source}).`,
      createdAt: now,
    });

    await writePaymentAudit(db, {
      actorId: verifiedByActorId,
      actorEmail: verifiedByEmail,
      action: 'activation_verified_and_unlocked',
      reference,
      targetType: 'activationPayments',
      targetId: reference,
      amountKes,
      details: `[${source}] Verified KSh ${amountKes} and unlocked workplace for user ${recordUserId}.`,
      tx,
    });
  });

  if (!alreadyProcessed) {
    const actAmountKes = Number(actData['amountKes'] || 0);
    await emitPaymentEmailSafe(db, {
      eventType: 'payment.activation_successful',
      entityId: reference,
      userId: recordUserId,
      recipientEmail: String(actData['userEmail'] || ''),
      recipientName: String(actData['userName'] || 'Member'),
      variables: { amount: `KES ${actAmountKes}`, reference },
      metadata: [
        { label: 'Reference', value: reference },
        { label: 'Amount Paid', value: `KES ${actAmountKes}` },
        { label: 'Verified Source', value: source },
        { label: 'Workplace Status', value: 'Active & Unlocked' },
      ],
    });
  }

  return {
    status: 200,
    body: {
      verified: true,
      alreadyProcessed,
      status: 'success',
      reference,
      workplaceActivated: true,
      amountKes: Number(actData['amountKes'] || 0),
      currency: 'KES',
    },
  };
}

/**
 * POST /api/payments/verify-activation
 * Verifies a payment reference with Paystack server-side and unlocks workplace only if valid.
 */
export async function handleVerifyActivation(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const reference = String(body?.['reference'] || '').trim();
  if (!isValidPaymentReference(reference)) {
    return { status: 400, body: { error: 'Invalid payment reference format.' } };
  }

  const status = getIntegrationStatus();
  const db = getAdminDbOrNull();
  if (!status.readyForLiveCollections || !db) {
    const missing = status.missingEnvVars.filter(
      (v) => v.startsWith('PAYSTACK_SECRET_KEY') || v.startsWith('FIREBASE_')
    );
    return missingConfigResponse(
      missing,
      'Server payment verification is not yet configured. Workplace remains locked until live verification succeeds.'
    );
  }

  const actSnap = await db.collection('activationPayments').doc(reference).get();
  if (!actSnap.exists) {
    return { status: 404, body: { error: 'Payment reference not found.' } };
  }
  const actData = actSnap.data() || {};
  if (String(actData['userId'] || '') !== actor.uid) {
    return { status: 403, body: { error: 'You are not authorized to verify this payment reference.' } };
  }

  if (actData['status'] === 'success' && actData['verifiedServerSide'] === true) {
    return {
      status: 200,
      body: {
        verified: true,
        alreadyProcessed: true,
        status: 'success',
        reference,
        workplaceActivated: true,
        amountKes: Number(actData['amountKes'] || 0),
        currency: 'KES',
      },
    };
  }

  const verifyRes = await callPaystack<Record<string, unknown>>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
    { method: 'GET' }
  );
  if (!verifyRes.ok || !verifyRes.data) {
    return {
      status: verifyRes.status >= 400 && verifyRes.status < 600 ? verifyRes.status : 502,
      body: { verified: false, error: verifyRes.message || 'Unable to verify payment with Paystack.' },
    };
  }

  return finalizeVerifiedActivation({
    db,
    reference,
    verifiedByActorId: actor.uid,
    verifiedByEmail: actor.email,
    paystackData: verifyRes.data,
    source: 'verify_endpoint',
    expectedUserIdOverride: actor.uid,
  });
}

/**
 * POST /api/payments/admin/verify
 * Super Admin / Finance manual re-verification of a payment reference.
 */
export async function handleAdminManualVerify(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const db = getAdminDbOrNull();
  if (!db) {
    return missingConfigResponse(getAdminConfigStatus().missingVars, 'Firebase Admin Firestore is not configured.');
  }
  if (!(await isFinanceOrAdminActor(actor, db))) {
    return { status: 403, body: { error: 'Finance or Admin permissions required.' } };
  }

  const reference = String(body?.['reference'] || '').trim();
  if (!isValidPaymentReference(reference)) {
    return { status: 400, body: { error: 'Invalid payment reference format.' } };
  }

  if (!getIntegrationStatus().paystackSecretConfigured) {
    return missingConfigResponse(['PAYSTACK_SECRET_KEY'], 'PAYSTACK_SECRET_KEY is required to verify transactions.');
  }

  const verifyRes = await callPaystack<Record<string, unknown>>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
    { method: 'GET' }
  );
  if (!verifyRes.ok || !verifyRes.data) {
    return {
      status: verifyRes.status >= 400 && verifyRes.status < 600 ? verifyRes.status : 502,
      body: { verified: false, error: verifyRes.message || 'Paystack verification failed.' },
    };
  }

  return finalizeVerifiedActivation({
    db,
    reference,
    verifiedByActorId: actor.uid,
    verifiedByEmail: actor.email,
    paystackData: verifyRes.data,
    source: 'admin_manual_verify',
  });
}

/**
 * POST /api/payments/withdrawals/request
 * Creates a server-validated KES withdrawal request applying the configured 25% charge.
 */
export async function handleRequestWithdrawal(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  if (!actor.emailVerified) {
    return { status: 403, body: { error: 'Verify your email address before requesting a withdrawal.' } };
  }

  const db = getAdminDbOrNull();
  const onboardingCheck = await checkClientOnboardingAccess(actor, db);
  if (!onboardingCheck.allowed) {
    return { status: onboardingCheck.status, body: onboardingCheck.body };
  }
  if (!db) {
    return missingConfigResponse(
      getAdminConfigStatus().missingVars,
      'Server withdrawal processing is awaiting Firebase Admin credentials.'
    );
  }

  const requestedAmount = Number(body?.['amountKes']);
  const payoutChannel = String(body?.['payoutChannel'] || 'mpesa').toLowerCase();
  const accountName = String(body?.['accountName'] || '').trim().slice(0, 120);
  const bankCode = String(body?.['bankCode'] || '').trim().slice(0, 20);
  const rawAccountNumber = String(body?.['accountNumber'] || '').trim();

  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    return { status: 400, body: { error: 'Enter a valid withdrawal amount in KES.' } };
  }
  if (!['mpesa', 'bank'].includes(payoutChannel)) {
    return { status: 400, body: { error: 'Choose a valid payout channel (M-Pesa or Bank).' } };
  }

  let destinationAccount = rawAccountNumber;
  if (payoutChannel === 'mpesa') {
    const normalized = normalizeKenyanPhone(rawAccountNumber);
    if (!normalized) {
      return { status: 400, body: { error: 'Enter a valid Kenyan M-Pesa phone number.' } };
    }
    destinationAccount = normalized;
  } else if (!rawAccountNumber || rawAccountNumber.length < 5 || !bankCode) {
    return { status: 400, body: { error: 'Provide both bank code and valid bank account number.' } };
  }

  const config = await getPaymentConfig(db);
  const { getCommercialSettings } = await import('./commercialCore.js');
  const { computeCommercialWithdrawalFee } = await import('./commercialUtils.js');
  const commercial = await getCommercialSettings(db);
  const commercialBreakdown = computeCommercialWithdrawalFee(requestedAmount, 'KES', commercial);
  const minW = commercialBreakdown.minWithdrawal || config.minWithdrawalKes;
  const maxW = commercialBreakdown.maxWithdrawal || config.maxWithdrawalKes;

  if (requestedAmount < minW) {
    return { status: 400, body: { error: `Minimum withdrawal is KSh ${minW}.` } };
  }
  if (requestedAmount > maxW) {
    return { status: 400, body: { error: `Maximum withdrawal is KSh ${maxW}.` } };
  }

  const breakdown = {
    requestedAmount: commercialBreakdown.requestedAmount,
    chargePercent: commercialBreakdown.effectivePercent,
    chargeAmount: commercialBreakdown.appliedFee,
    payableAmount: commercialBreakdown.payableAmount,
  };
  const reference = generatePaymentReference('TP-WD');
  const now = new Date().toISOString();

  try {
    await db.runTransaction(async (tx) => {
      const userSnap = await tx.get(db.collection('users').doc(actor.uid));
      const userData = userSnap.data() || {};
      if (userData['accountStatus'] === 'suspended') {
        throw new Error('ACCOUNT_SUSPENDED');
      }
      if (config.activationRequired && userData['workplaceActivated'] !== true) {
        throw new Error('WORKPLACE_NOT_ACTIVATED');
      }

      const walletRef = db.collection('wallets').doc(actor.uid);
      const walletSnap = await tx.get(walletRef);
      const walletData = walletSnap.data() || {};
      const walletCurrency = String(walletData['currency'] || 'KES').toUpperCase();
      const available = Number(walletData['availableBalance'] || 0);
      if (walletCurrency !== 'KES') {
        throw new Error('WALLET_CURRENCY_MISMATCH');
      }
      if (available < breakdown.requestedAmount) {
        throw new Error('INSUFFICIENT_BALANCE');
      }

      tx.update(walletRef, {
        availableBalance: Number((available - breakdown.requestedAmount).toFixed(2)),
        reservedBalance: Number((Number(walletData['reservedBalance'] || 0) + breakdown.requestedAmount).toFixed(2)),
        updatedAt: now,
      });

      tx.set(db.collection('withdrawalRequests').doc(reference), {
        id: reference,
        reference,
        userId: actor.uid,
        userEmail: actor.email,
        userName: actor.name || String(userData['fullName'] || ''),
        payoutChannel,
        accountName: accountName || actor.name || '',
        bankCode: payoutChannel === 'bank' ? bankCode : 'MPESA',
        destinationAccount,
        requestedAmountKes: breakdown.requestedAmount,
        chargePercent: breakdown.chargePercent,
        chargeAmountKes: breakdown.chargeAmount,
        payableAmountKes: breakdown.payableAmount,
        currency: 'KES',
        status: 'pending_approval',
        fundsReserved: true,
        refundRestored: false,
        transferCode: '',
        transferReference: '',
        createdAt: now,
        updatedAt: now,
      });

      tx.set(db.collection('transactions').doc(reference), {
        id: reference,
        reference,
        userId: actor.uid,
        userEmail: actor.email,
        phone: payoutChannel === 'mpesa' ? destinationAccount : '',
        type: 'withdrawal_request',
        provider: 'paystack',
        amountKes: breakdown.requestedAmount,
        chargeKes: breakdown.chargeAmount,
        netKes: breakdown.payableAmount,
        currency: 'KES',
        status: 'pending_approval',
        createdAt: now,
        updatedAt: now,
      });

      const ledgerId = `led_wd_res_${reference}`;
      tx.set(db.collection('walletLedger').doc(ledgerId), {
        id: ledgerId,
        userId: actor.uid,
        reference,
        type: 'withdrawal_reserve',
        direction: 'debit',
        amountKes: breakdown.requestedAmount,
        chargeKes: breakdown.chargeAmount,
        netKes: breakdown.payableAmount,
        currency: 'KES',
        status: 'pending',
        description: `Reserved KSh ${breakdown.requestedAmount} (25% charge: KSh ${breakdown.chargeAmount}, payable: KSh ${breakdown.payableAmount}).`,
        createdAt: now,
      });

      await writePaymentAudit(db, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: 'withdrawal_requested',
        reference,
        targetType: 'withdrawalRequests',
        targetId: reference,
        amountKes: breakdown.requestedAmount,
        details: `Requested KSh ${breakdown.requestedAmount} via ${payoutChannel} (${breakdown.chargePercent}% fee = KSh ${breakdown.chargeAmount}, payable = KSh ${breakdown.payableAmount}).`,
        tx,
      });
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'ACCOUNT_SUSPENDED') {
      return { status: 403, body: { error: 'Suspended accounts cannot request withdrawals.' } };
    }
    if (code === 'WORKPLACE_NOT_ACTIVATED') {
      return { status: 403, body: { error: 'Activate your workplace before requesting withdrawals.' } };
    }
    if (code === 'WALLET_CURRENCY_MISMATCH') {
      return {
        status: 400,
        body: {
          error: 'Your wallet accounting currency is not KES. Use the USD multi-gateway withdrawal form or ask Finance to migrate your wallet currency.',
        },
      };
    }
    if (code === 'INSUFFICIENT_BALANCE') {
      return { status: 400, body: { error: 'Insufficient available KES wallet balance.' } };
    }
    return { status: 500, body: { error: 'Unable to record withdrawal request.' } };
  }

  await emitPaymentEmailSafe(db, {
    eventType: 'payment.withdrawal_submitted',
    entityId: reference,
    userId: actor.uid,
    recipientEmail: actor.email,
    recipientName: actor.name || accountName || 'Member',
    variables: {
      reference,
      amount: `KES ${breakdown.requestedAmount}`,
      charge: `KES ${breakdown.chargeAmount} (${breakdown.chargePercent}%)`,
      netAmount: `KES ${breakdown.payableAmount}`,
    },
    metadata: [
      { label: 'Reference', value: reference },
      { label: 'Requested Amount', value: `KES ${breakdown.requestedAmount}` },
      { label: 'Transaction Charge', value: `KES ${breakdown.chargeAmount} (${breakdown.chargePercent}%)` },
      { label: 'Net Payable', value: `KES ${breakdown.payableAmount}` },
      { label: 'Channel', value: payoutChannel.toUpperCase() },
    ],
  });
  await emitAdminPaymentAlertEmailSafe(db, {
    eventType: 'admin.withdrawal_awaiting_approval',
    entityId: reference,
    variables: {
      reference,
      amount: `KES ${breakdown.requestedAmount}`,
      netAmount: `KES ${breakdown.payableAmount}`,
    },
    metadata: [
      { label: 'User', value: actor.email },
      { label: 'Requested', value: `KES ${breakdown.requestedAmount}` },
      { label: 'Net Payable', value: `KES ${breakdown.payableAmount}` },
    ],
  });

  return {
    status: 201,
    body: {
      reference,
      status: 'pending_approval',
      ...breakdown,
      currency: 'KES',
    },
  };
}

/**
 * Atomic helper to restore reserved withdrawal funds on rejection, transfer failure, or reversal.
 */
async function restoreWithdrawalFunds(params: {
  db: Firestore;
  reference: string;
  newStatus: 'rejected' | 'failed' | 'reversed';
  reason: string;
  actorId: string;
  actorEmail?: string;
}): Promise<{ restored: boolean }> {
  const { db, reference, newStatus, reason, actorId, actorEmail } = params;
  const now = new Date().toISOString();
  let restored = false;

  await db.runTransaction(async (tx) => {
    const wdRef = db.collection('withdrawalRequests').doc(reference);
    const wdSnap = await tx.get(wdRef);
    if (!wdSnap.exists) return;
    const wd = wdSnap.data() || {};
    if (wd['refundRestored'] === true || wd['status'] === 'paid') return;

    const userId = String(wd['userId'] || '');
    const amountKes = Number(wd['requestedAmountKes'] || 0);
    const walletRef = db.collection('wallets').doc(userId);
    const walletSnap = await tx.get(walletRef);
    if (walletSnap.exists && wd['fundsReserved'] === true) {
      const w = walletSnap.data() || {};
      tx.update(walletRef, {
        availableBalance: Number((Number(w['availableBalance'] || 0) + amountKes).toFixed(2)),
        reservedBalance: Number(Math.max(0, Number(w['reservedBalance'] || 0) - amountKes).toFixed(2)),
        updatedAt: now,
      });
      restored = true;
    }

    tx.set(
      wdRef,
      {
        status: newStatus,
        refundRestored: true,
        failureReason: reason.slice(0, 400),
        updatedAt: now,
      },
      { merge: true }
    );

    tx.set(
      db.collection('transactions').doc(reference),
      {
        status: newStatus,
        failureReason: reason.slice(0, 400),
        updatedAt: now,
      },
      { merge: true }
    );

    const ledgerId = `led_wd_ref_${reference}`;
    tx.set(db.collection('walletLedger').doc(ledgerId), {
      id: ledgerId,
      userId,
      reference,
      type: 'withdrawal_refund',
      direction: 'credit',
      amountKes,
      currency: 'KES',
      status: 'completed',
      description: `Restored KSh ${amountKes} due to withdrawal ${newStatus}: ${reason}`,
      createdAt: now,
    });

    await writePaymentAudit(db, {
      actorId,
      actorEmail,
      action: `withdrawal_${newStatus}_refunded`,
      reference,
      targetType: 'withdrawalRequests',
      targetId: reference,
      amountKes,
      details: `Status set to ${newStatus}. Funds restored: ${restored}. Reason: ${reason}`,
      tx,
    });
  });

  return { restored };
}

/**
 * POST /api/payments/withdrawals/review
 * Super Admin approves, rejects, or initiates a Paystack Transfer (only when enabled!).
 */
export async function handleAdminReviewWithdrawal(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const db = getAdminDbOrNull();
  if (!db) {
    return missingConfigResponse(getAdminConfigStatus().missingVars, 'Firebase Admin Firestore is not configured.');
  }
  if (!(await isSuperAdminActor(actor, db))) {
    return { status: 403, body: { error: 'Only the Super Admin can approve, reject, or disburse withdrawals.' } };
  }

  const reference = String(body?.['reference'] || '').trim();
  const action = String(body?.['action'] || '').trim().toLowerCase();
  const reason = String(body?.['reason'] || '').trim();
  if (!isValidPaymentReference(reference)) {
    return { status: 400, body: { error: 'Invalid withdrawal reference.' } };
  }
  if (!['approve', 'reject', 'initiate_transfer'].includes(action)) {
    return { status: 400, body: { error: 'Action must be approve, reject, or initiate_transfer.' } };
  }

  const wdRef = db.collection('withdrawalRequests').doc(reference);
  const wdSnap = await wdRef.get();
  if (!wdSnap.exists) {
    return { status: 404, body: { error: 'Withdrawal request not found.' } };
  }
  const wd = wdSnap.data() || {};
  const now = new Date().toISOString();

  if (action === 'reject') {
    if (['paid', 'rejected', 'processing'].includes(String(wd['status'] || ''))) {
      return { status: 409, body: { error: `Cannot reject withdrawal in status "${wd['status']}".` } };
    }
    const result = await restoreWithdrawalFunds({
      db,
      reference,
      newStatus: 'rejected',
      reason: reason || 'Rejected by Super Admin.',
      actorId: actor.uid,
      actorEmail: actor.email,
    });
    await emitPaymentEmailSafe(db, {
      eventType: 'payment.withdrawal_rejected',
      entityId: reference,
      userId: String(wd['userId'] || ''),
      recipientEmail: String(wd['userEmail'] || ''),
      recipientName: String(wd['userName'] || 'Member'),
      variables: {
        reference,
        amount: `KES ${Number(wd['requestedAmountKes'] || 0)}`,
        reason: reason || 'Rejected by Super Admin.',
      },
    });
    return { status: 200, body: { reference, status: 'rejected', refundRestored: result.restored } };
  }

  if (action === 'approve') {
    if (wd['status'] !== 'pending_approval') {
      return { status: 409, body: { error: `Cannot approve withdrawal in status "${wd['status']}".` } };
    }
    await wdRef.set(
      {
        status: 'approved',
        approvedBy: actor.uid,
        approvedAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
    await db.collection('transactions').doc(reference).set({ status: 'approved', updatedAt: now }, { merge: true });
    await writePaymentAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'withdrawal_approved',
      reference,
      targetType: 'withdrawalRequests',
      targetId: reference,
      amountKes: Number(wd['requestedAmountKes'] || 0),
      details: `Approved withdrawal of KSh ${wd['requestedAmountKes']} (payable KSh ${wd['payableAmountKes']}).`,
    });
    await emitPaymentEmailSafe(db, {
      eventType: 'payment.withdrawal_approved',
      entityId: reference,
      userId: String(wd['userId'] || ''),
      recipientEmail: String(wd['userEmail'] || ''),
      recipientName: String(wd['userName'] || 'Member'),
      variables: {
        reference,
        amount: `KES ${Number(wd['requestedAmountKes'] || 0)}`,
        netAmount: `KES ${Number(wd['payableAmountKes'] || 0)}`,
      },
    });
    return { status: 200, body: { reference, status: 'approved' } };
  }

  // initiate_transfer — STRICTLY gated by PAYSTACK_TRANSFERS_ENABLED="true" and PAYSTACK_SECRET_KEY
  const status = getIntegrationStatus();
  const config = await getPaymentConfig(db);
  if (!status.paystackSecretConfigured || !status.paystackTransfersEnabledEnv) {
    return missingConfigResponse(
      [
        ...(!status.paystackSecretConfigured ? ['PAYSTACK_SECRET_KEY'] : []),
        ...(!status.paystackTransfersEnabledEnv ? ['PAYSTACK_TRANSFERS_ENABLED="true"'] : []),
      ],
      'Paystack Transfers are disabled until approved on your Paystack dashboard and PAYSTACK_TRANSFERS_ENABLED="true" is set. No transfer was simulated.'
    );
  }
  if (!config.paystackTransfersApproved) {
    return {
      status: 403,
      body: {
        error: 'Enable "Paystack Transfers Approved" in Admin Payment Settings once Paystack confirms live Transfer access.',
      },
    };
  }
  if (wd['status'] !== 'approved') {
    return { status: 409, body: { error: 'Withdrawal must be approved before initiating a Paystack transfer.' } };
  }

  const recipientRes = await callPaystack<{ recipient_code: string }>('/transferrecipient', {
    method: 'POST',
    body: {
      type: wd['payoutChannel'] === 'mpesa' ? 'mobile_money' : 'nuban',
      name: String(wd['accountName'] || wd['userName'] || 'TaskPay User'),
      account_number: String(wd['destinationAccount'] || ''),
      bank_code: String(wd['payoutChannel'] === 'mpesa' ? 'MPESA' : wd['bankCode'] || ''),
      currency: 'KES',
    },
  });

  if (!recipientRes.ok || !recipientRes.data?.recipient_code) {
    await writePaymentAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'transfer_recipient_failed',
      reference,
      targetType: 'withdrawalRequests',
      targetId: reference,
      amountKes: Number(wd['payableAmountKes'] || 0),
      details: recipientRes.message || 'Failed creating Paystack transfer recipient.',
    });
    return {
      status: recipientRes.status || 502,
      body: { error: recipientRes.message || 'Failed creating Paystack transfer recipient.' },
    };
  }

  const payableSubunit = Math.round(Number(wd['payableAmountKes'] || 0) * 100);
  const transferRef = `${reference}-TRF`;
  const transferRes = await callPaystack<{ transfer_code: string; reference: string; status: string }>('/transfer', {
    method: 'POST',
    body: {
      source: 'balance',
      amount: payableSubunit,
      currency: 'KES',
      recipient: recipientRes.data.recipient_code,
      reference: transferRef,
      reason: `TASKPAY withdrawal ${reference}`,
    },
  });

  if (!transferRes.ok || !transferRes.data?.transfer_code) {
    await restoreWithdrawalFunds({
      db,
      reference,
      newStatus: 'failed',
      reason: transferRes.message || 'Paystack transfer initiation failed.',
      actorId: actor.uid,
      actorEmail: actor.email,
    });
    await emitPaymentEmailSafe(db, {
      eventType: 'payment.withdrawal_failed',
      entityId: reference,
      userId: String(wd['userId'] || ''),
      recipientEmail: String(wd['userEmail'] || ''),
      recipientName: String(wd['userName'] || 'Member'),
      discriminator: 'transfer_init_failed',
      variables: {
        reference,
        amount: `KES ${Number(wd['requestedAmountKes'] || 0)}`,
        reason: transferRes.message || 'Paystack transfer initiation failed.',
      },
    });
    await emitAdminPaymentAlertEmailSafe(db, {
      eventType: 'admin.payment_verification_issue',
      entityId: reference,
      discriminator: 'transfer_init_failed',
      variables: { reference, details: transferRes.message || 'Paystack transfer initiation failed.' },
    });
    return {
      status: transferRes.status || 502,
      body: {
        error: transferRes.message || 'Paystack transfer initiation failed. Reserved funds restored.',
        refundRestored: true,
      },
    };
  }

  await wdRef.set(
    {
      status: 'processing',
      recipientCode: recipientRes.data.recipient_code,
      transferCode: transferRes.data.transfer_code,
      transferReference: transferRes.data.reference || transferRef,
      initiatedBy: actor.uid,
      updatedAt: now,
    },
    { merge: true }
  );
  await db.collection('transactions').doc(reference).set({ status: 'processing', updatedAt: now }, { merge: true });
  await writePaymentAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'withdrawal_transfer_initiated',
    reference,
    targetType: 'withdrawalRequests',
    targetId: reference,
    amountKes: Number(wd['payableAmountKes'] || 0),
    details: `Initiated Paystack transfer ${transferRes.data.transfer_code} for KSh ${wd['payableAmountKes']}.`,
  });
  await emitPaymentEmailSafe(db, {
    eventType: 'payment.withdrawal_processing',
    entityId: reference,
    userId: String(wd['userId'] || ''),
    recipientEmail: String(wd['userEmail'] || ''),
    recipientName: String(wd['userName'] || 'Member'),
    variables: {
      reference,
      netAmount: `KES ${Number(wd['payableAmountKes'] || 0)}`,
    },
  });

  return {
    status: 200,
    body: {
      reference,
      status: 'processing',
      transferCode: transferRes.data.transfer_code,
      transferReference: transferRes.data.reference || transferRef,
    },
  };
}

/**
 * Sends deterministic-ID notifications to active Super Admins, Admins, and Finance Officers
 * so duplicate webhook retries never spam staff inboxes.
 */
export async function notifyAdminsOfPaymentAlert(
  db: Firestore,
  params: {
    eventId: string;
    title: string;
    message: string;
    category: 'payment_alert' | 'dispute' | 'refund' | 'withdrawal';
  }
) {
  try {
    const recipientIds = new Set<string>();
    const staffSnap = await db.collection('staffProfiles').where('active', '==', true).get();
    for (const docSnap of staffSnap.docs) {
      const role = String(docSnap.data()?.['role'] || '');
      if (role === 'super_admin' || role === 'admin' || role === 'finance_officer') {
        recipientIds.add(docSnap.id);
      }
    }
    if (recipientIds.size === 0) {
      const bootstrapSnap = await db
        .collection('users')
        .where('email', '==', BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase())
        .limit(1)
        .get();
      for (const docSnap of bootstrapSnap.docs) {
        recipientIds.add(docSnap.id);
      }
    }

    const now = new Date().toISOString();
    const batch = db.batch();
    for (const uid of recipientIds) {
      const notifId = `notif_wh_${params.eventId}_${uid}`.slice(0, 120);
      batch.set(
        db.collection('notifications').doc(notifId),
        {
          id: notifId,
          userId: uid,
          title: params.title.slice(0, 120),
          message: params.message.slice(0, 600),
          category: params.category,
          read: false,
          createdAt: now,
        },
        { merge: true }
      );
    }
    if (recipientIds.size > 0) {
      await batch.commit();
    }
  } catch (err) {
    console.error('[TASKPAY Webhook] Admin notification warning:', err instanceof Error ? err.message : 'unknown');
  }
}

export interface WebhookProcessContext {
  db: Firestore;
  eventId: string;
  eventType: string;
  data: Record<string, unknown>;
  rawReference: string;
  signatureFormat: string;
  signatureTimestamp?: number;
}

/**
 * Safely processes a verified, deduplicated Paystack webhook event.
 * Never credits wallets twice, never unlocks on unverified data, and alerts admins on failures/disputes.
 */
async function processVerifiedPaystackEvent(ctx: WebhookProcessContext): Promise<void> {
  const { db, eventId, eventType, data, rawReference } = ctx;
  const eventRef = db.collection('paymentWebhookEvents').doc(eventId);
  const now = new Date().toISOString();

  try {
    // 1. Ping events
    if (eventType === 'ping') {
      await eventRef.set({ status: 'processed_ping', updatedAt: new Date().toISOString() }, { merge: true });
      return;
    }

    // 2. charge.success — route cleanly between workplace activation, wallet deposits, and DVA inflows
    if (eventType === 'charge.success' && isValidPaymentReference(rawReference)) {
      const verifyRes = await callPaystack<Record<string, unknown>>(
        `/transaction/verify/${encodeURIComponent(rawReference)}`,
        { method: 'GET' }
      );
      if (!verifyRes.ok || !verifyRes.data) {
        await eventRef.set(
          { status: 'failed_reverify', error: verifyRes.message || 'Paystack verify failed', updatedAt: new Date().toISOString() },
          { merge: true }
        );
        await notifyAdminsOfPaymentAlert(db, {
          eventId,
          title: 'Payment Verification Pending',
          message: `Paystack sent charge.success for ${rawReference}, but server re-verification failed. Review and retry manually in Admin Finance.`,
          category: 'payment_alert',
        });
        await emitAdminPaymentAlertEmailSafe(db, {
          eventType: 'admin.payment_verification_issue',
          entityId: rawReference,
          discriminator: 'charge_success_reverify_failed',
          variables: { reference: rawReference, details: verifyRes.message || 'Paystack verify failed during webhook.' },
        });
        return;
      }

      const actSnap = await db.collection('activationPayments').doc(rawReference).get();
      if (actSnap.exists) {
        const result = await finalizeVerifiedActivation({
          db,
          reference: rawReference,
          verifiedByActorId: 'paystack_webhook',
          paystackData: verifyRes.data,
          source: 'webhook',
        });
        await eventRef.set(
          {
            status: result.status === 200 ? 'processed' : 'rejected',
            processedStatus: result.status,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        return;
      }

      const { processPaystackDepositWebhook } = await import('./paystackInfra.js');
      const depResult = await processPaystackDepositWebhook({
        db,
        reference: rawReference,
        paystackData: verifyRes.data,
        eventId,
      });
      await eventRef.set(
        {
          status: depResult.status === 200 ? 'processed' : 'unmatched',
          processedStatus: depResult.status,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      return;
    }

    // 2b. charge.failed — record failure honestly without touching balances
    if (eventType === 'charge.failed' && isValidPaymentReference(rawReference)) {
      const reason = String(data['gateway_response'] || data['message'] || 'Charge failed at Paystack.');
      const { processPaystackChargeFailedWebhook } = await import('./paystackInfra.js');
      await processPaystackChargeFailedWebhook({ db, reference: rawReference, reason });
      await eventRef.set({ status: 'processed', updatedAt: new Date().toISOString() }, { merge: true });
      return;
    }

    // 2c. Dedicated Virtual Account & Customer Identification events
    if (
      [
        'customeridentification.success',
        'customeridentification.failed',
        'dedicatedaccount.assign.success',
        'dedicatedaccount.assign.failed',
      ].includes(eventType)
    ) {
      const { processPaystackDvaWebhook } = await import('./paystackInfra.js');
      await processPaystackDvaWebhook({ db, eventId, eventType, data });
      await eventRef.set({ status: 'processed', updatedAt: new Date().toISOString() }, { merge: true });
      return;
    }

    // 3. transfer.success / transfer.failed / transfer.reversed
    const baseWithdrawalRef = rawReference.endsWith('-TRF') ? rawReference.slice(0, -4) : rawReference;
    if (
      ['transfer.success', 'transfer.failed', 'transfer.reversed'].includes(eventType) &&
      isValidPaymentReference(baseWithdrawalRef)
    ) {
      const wdRef = db.collection('withdrawalRequests').doc(baseWithdrawalRef);
      const wdSnap = await wdRef.get();
      if (wdSnap.exists) {
        const wd = wdSnap.data() || {};
        if (eventType === 'transfer.success') {
          await db.runTransaction(async (tx) => {
            const freshWd = await tx.get(wdRef);
            const f = freshWd.data() || {};
            if (f['status'] === 'paid') return;
            const userId = String(f['userId'] || '');
            const requestedKes = Number(f['requestedAmountKes'] || 0);
            const walletRef = db.collection('wallets').doc(userId);
            const wSnap = await tx.get(walletRef);
            if (wSnap.exists) {
              const w = wSnap.data() || {};
              tx.update(walletRef, {
                reservedBalance: Number(Math.max(0, Number(w['reservedBalance'] || 0) - requestedKes).toFixed(2)),
                totalWithdrawn: Number((Number(w['totalWithdrawn'] || 0) + requestedKes).toFixed(2)),
                updatedAt: now,
              });
            }
            tx.set(wdRef, { status: 'paid', paidAt: now, updatedAt: now }, { merge: true });
            tx.set(db.collection('transactions').doc(baseWithdrawalRef), { status: 'paid', updatedAt: now }, { merge: true });
            const ledgerId = `led_wd_paid_${baseWithdrawalRef}`;
            tx.set(db.collection('walletLedger').doc(ledgerId), {
              id: ledgerId,
              userId,
              reference: baseWithdrawalRef,
              type: 'withdrawal_paid',
              direction: 'debit',
              amountKes: requestedKes,
              chargeKes: Number(f['chargeAmountKes'] || 0),
              netKes: Number(f['payableAmountKes'] || 0),
              currency: 'KES',
              status: 'completed',
              description: `Paystack transfer completed (${rawReference}).`,
              createdAt: now,
            });
            await writePaymentAudit(db, {
              actorId: 'paystack_webhook',
              action: 'withdrawal_transfer_paid',
              reference: baseWithdrawalRef,
              targetType: 'withdrawalRequests',
              targetId: baseWithdrawalRef,
              amountKes: Number(f['payableAmountKes'] || wd['payableAmountKes'] || 0),
              details: `Confirmed transfer.success for ${rawReference}.`,
              tx,
            });
          });
          await emitPaymentEmailSafe(db, {
            eventType: 'payment.withdrawal_completed',
            entityId: baseWithdrawalRef,
            userId: String(wd['userId'] || ''),
            recipientEmail: String(wd['userEmail'] || ''),
            recipientName: String(wd['userName'] || 'Member'),
            variables: {
              reference: baseWithdrawalRef,
              amount: `KES ${Number(wd['requestedAmountKes'] || 0)}`,
              charge: `KES ${Number(wd['chargeAmountKes'] || 0)}`,
              netAmount: `KES ${Number(wd['payableAmountKes'] || 0)}`,
            },
          });
        } else {
          const reason = String(data['reason'] || `Paystack event ${eventType}`);
          const newStatus = eventType === 'transfer.reversed' ? 'reversed' : 'failed';
          await restoreWithdrawalFunds({
            db,
            reference: baseWithdrawalRef,
            newStatus,
            reason,
            actorId: 'paystack_webhook',
          });
          await notifyAdminsOfPaymentAlert(db, {
            eventId,
            title: `Withdrawal Transfer ${newStatus === 'reversed' ? 'Reversed' : 'Failed'}`,
            message: `Transfer for ${baseWithdrawalRef} (${rawReference}) ${newStatus}. Reserved funds were automatically restored. Reason: ${reason}`,
            category: 'withdrawal',
          });
          await emitPaymentEmailSafe(db, {
            eventType: 'payment.withdrawal_failed',
            entityId: baseWithdrawalRef,
            userId: String(wd['userId'] || ''),
            recipientEmail: String(wd['userEmail'] || ''),
            recipientName: String(wd['userName'] || 'Member'),
            discriminator: newStatus,
            variables: {
              reference: baseWithdrawalRef,
              amount: `KES ${Number(wd['requestedAmountKes'] || 0)}`,
              reason,
            },
          });
          await emitAdminPaymentAlertEmailSafe(db, {
            eventType: 'admin.payment_verification_issue',
            entityId: baseWithdrawalRef,
            discriminator: newStatus,
            variables: { reference: baseWithdrawalRef, details: `Transfer ${newStatus}: ${reason}` },
          });
        }
      } else {
        await writePaymentAudit(db, {
          actorId: 'paystack_webhook',
          action: `${eventType}_unmatched`,
          reference: rawReference,
          targetType: 'withdrawalRequests',
          targetId: baseWithdrawalRef || 'unknown',
          details: `Received ${eventType} with no matching withdrawalRequest record.`,
        });
      }
      await eventRef.set({ status: 'processed', updatedAt: new Date().toISOString() }, { merge: true });
      return;
    }

    // 4. refund.pending / refund.processing / refund.processed / refund.failed
    if (['refund.pending', 'refund.processing', 'refund.processed', 'refund.failed'].includes(eventType)) {
      const refundRef = String(data['transaction_reference'] || rawReference || '').trim();
      const refundId = String(data['id'] || eventId);
      const statusText =
        eventType === 'refund.processed'
          ? 'refunded'
          : eventType === 'refund.failed'
          ? 'refund_failed'
          : eventType === 'refund.processing'
          ? 'refund_processing'
          : 'refund_pending';
      const amountSubunit = Number(data['amount'] || 0);
      const amountKes = Number.isFinite(amountSubunit) && amountSubunit > 0 ? Number((amountSubunit / 100).toFixed(2)) : 0;

      if (isValidPaymentReference(refundRef)) {
        const txRef = db.collection('transactions').doc(refundRef);
        const txSnap = await txRef.get();
        if (txSnap.exists) {
          await txRef.set({ status: statusText, refundId, updatedAt: now }, { merge: true });
        }
        const actRef = db.collection('activationPayments').doc(refundRef);
        const actSnap = await actRef.get();
        if (actSnap.exists) {
          await actRef.set({ refundStatus: statusText, refundId, updatedAt: now }, { merge: true });
        }
        const refundDocRef = db.collection('paymentRefunds').doc(`rfd_${refundId}`);
        const refundDocSnap = await refundDocRef.get();
        if (refundDocSnap.exists) {
          await refundDocRef.set(
            { status: statusText, paystackStatus: eventType, updatedAt: now },
            { merge: true }
          );
        }
        const ledgerId = `led_ref_${eventId}`;
        await db.collection('walletLedger').doc(ledgerId).set(
          {
            id: ledgerId,
            userId: txSnap.exists ? String(txSnap.data()?.['userId'] || '') : '',
            reference: refundRef,
            type: eventType,
            direction: 'refund',
            amountKes,
            currency: String(data['currency'] || 'KES').toUpperCase(),
            status: eventType === 'refund.processed' ? 'completed' : 'failed',
            description: `Paystack ${eventType} (refund ID: ${refundId}).`,
            createdAt: now,
          },
          { merge: true }
        );
      }

      await writePaymentAudit(db, {
        actorId: 'paystack_webhook',
        action: eventType.replace('.', '_'),
        reference: refundRef,
        targetType: 'paymentRefunds',
        targetId: refundId,
        amountKes,
        details: `Paystack reported ${eventType} for ${refundRef || 'unknown reference'}.`,
      });

      if (isValidPaymentReference(refundRef)) {
        const txSnapForEmail = await db.collection('transactions').doc(refundRef).get();
        if (txSnapForEmail.exists) {
          const txD = txSnapForEmail.data() || {};
          await emitPaymentEmailSafe(db, {
            eventType: 'payment.reversal_refund_processed',
            entityId: refundRef,
            userId: String(txD['userId'] || ''),
            recipientEmail: String(txD['userEmail'] || ''),
            recipientName: 'TASKPAY Member',
            discriminator: eventType,
            variables: {
              reference: refundRef,
              amount: `KES ${amountKes}`,
              details: `Provider reported ${eventType} (Refund ID: ${refundId}).`,
            },
          });
        }
      }

      if (eventType === 'refund.failed') {
        await notifyAdminsOfPaymentAlert(db, {
          eventId,
          title: 'Paystack Refund Failed',
          message: `Refund ${refundId} for reference ${refundRef || 'unknown'} failed (KSh ${amountKes}). Please review in Paystack and Admin Paystack.`,
          category: 'refund',
        });
        await emitAdminPaymentAlertEmailSafe(db, {
          eventType: 'admin.payment_verification_issue',
          entityId: refundId,
          discriminator: 'refund_failed',
          variables: { reference: refundRef || refundId, details: `Refund failed for KES ${amountKes}.` },
        });
      }

      await eventRef.set({ status: 'processed', updatedAt: new Date().toISOString() }, { merge: true });
      return;
    }

    // 5. charge.dispute.create / charge.dispute.resolve
    if (eventType === 'charge.dispute.create' || eventType === 'charge.dispute.resolve') {
      const txObj = (data['transaction'] || {}) as Record<string, unknown>;
      const disputeRef = String(txObj['reference'] || data['transaction_reference'] || rawReference || '').trim();
      const disputeId = String(data['id'] || eventId);
      const disputeStatus = String(data['status'] || (eventType === 'charge.dispute.create' ? 'pending' : 'resolved'));
      const resolution = String(data['resolution'] || '');
      const amountSubunit = Number(data['amount'] || 0);
      const amountKes = Number.isFinite(amountSubunit) && amountSubunit > 0 ? Number((amountSubunit / 100).toFixed(2)) : 0;

      if (isValidPaymentReference(disputeRef)) {
        const updatePayload: Record<string, unknown> = {
          disputeId,
          disputeStatus,
          disputeUpdatedAt: now,
          updatedAt: now,
        };
        if (resolution) updatePayload['disputeResolution'] = resolution.slice(0, 120);
        const txRef = db.collection('transactions').doc(disputeRef);
        const txSnap = await txRef.get();
        if (txSnap.exists) await txRef.set(updatePayload, { merge: true });
        const actRef = db.collection('activationPayments').doc(disputeRef);
        const actSnap = await actRef.get();
        if (actSnap.exists) await actRef.set(updatePayload, { merge: true });
      }

      await writePaymentAudit(db, {
        actorId: 'paystack_webhook',
        action: eventType.replace(/\./g, '_'),
        reference: disputeRef,
        targetType: 'disputes',
        targetId: disputeId,
        amountKes,
        details: `Dispute ${disputeId} (${disputeStatus}${resolution ? `, resolution: ${resolution}` : ''}) for ${disputeRef || 'unknown'}.`,
      });

      await notifyAdminsOfPaymentAlert(db, {
        eventId,
        title: eventType === 'charge.dispute.create' ? 'New Payment Dispute Raised' : 'Payment Dispute Resolved',
        message: `Dispute ${disputeId} for ${disputeRef || 'unknown reference'} (KSh ${amountKes}) is now "${disputeStatus}"${resolution ? ` (${resolution})` : ''}.`,
        category: 'dispute',
      });

      await eventRef.set({ status: 'processed', updatedAt: new Date().toISOString() }, { merge: true });
      return;
    }

    // Unhandled valid event — safely logged & acknowledged
    await eventRef.set({ status: 'ignored_unhandled_event', updatedAt: new Date().toISOString() }, { merge: true });
  } catch (err) {
    console.error('[TASKPAY Webhook] Processing error:', err instanceof Error ? err.message : 'unknown');
    await eventRef.set(
      {
        status: 'processing_error',
        error: err instanceof Error ? err.message.slice(0, 300) : 'Unknown error',
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  }
}

export interface HandleWebhookOptions {
  paystackSignatureHeader?: string;
  legacySignatureHeader?: string;
  asyncDispatch?: boolean;
}

/**
 * Shared Paystack webhook handler used by both POST /api/webhooks/paystack and POST /api/payments/webhook.
 * - Verifies Paystack-Signature (timestamp <= 300s + multiple v1 HMAC-SHA512) or legacy x-paystack-signature
 *   against the EXACT raw request bytes.
 * - Rejects invalid/expired signatures with HTTP 401.
 * - Returns HTTP 200 immediately for valid events (including ping, unhandled, and duplicate events).
 */
export async function handlePaystackWebhook(
  rawBody: Buffer,
  optionsOrLegacySig: string | HandleWebhookOptions | undefined
): Promise<HttpResult> {
  const options: HandleWebhookOptions =
    typeof optionsOrLegacySig === 'string'
      ? { legacySignatureHeader: optionsOrLegacySig }
      : optionsOrLegacySig || {};

  const signingSecret = (
    process.env['PAYSTACK_WEBHOOK_SECRET'] ||
    process.env['PAYSTACK_SECRET_KEY'] ||
    ''
  ).trim();
  if (!signingSecret) {
    return missingConfigResponse(
      ['PAYSTACK_WEBHOOK_SECRET'],
      'Webhook signing secret is not configured.'
    );
  }

  const sigCheck = verifyAnyPaystackWebhookSignature({
    rawBody,
    paystackSignatureHeader: options.paystackSignatureHeader,
    legacySignatureHeader: options.legacySignatureHeader,
    signingSecret,
  });

  if (!sigCheck.valid) {
    return {
      status: 401,
      body: { error: sigCheck.reason || 'Invalid Paystack webhook signature.' },
    };
  }

  let payload: Record<string, unknown>;
  try {
    const text = rawBody.toString('utf8').trim();
    payload = text ? (JSON.parse(text) as Record<string, unknown>) : { event: 'ping' };
  } catch {
    return { status: 400, body: { error: 'Invalid webhook JSON payload.' } };
  }

  const eventType = String(payload['event'] || 'ping').trim();
  const data = (payload['data'] || {}) as Record<string, unknown>;
  const txObj = (data['transaction'] || {}) as Record<string, unknown>;
  const rawReference = String(data['reference'] || data['transaction_reference'] || txObj['reference'] || '').trim();
  const externalId = String(payload['id'] || data['id'] || '');

  // Acknowledge ping immediately even if Admin Firestore is not yet configured
  const db = getAdminDbOrNull();
  if (!db) {
    if (eventType === 'ping') {
      return {
        status: 200,
        body: {
          received: true,
          event: 'ping',
          signatureFormat: sigCheck.format,
          persistenceConfigured: false,
        },
      };
    }
    return missingConfigResponse(
      getAdminConfigStatus().missingVars,
      'Firebase Admin Firestore is not configured.'
    );
  }

  const eventId = buildWebhookEventId(eventType, rawReference || 'no_ref', externalId || String(sigCheck.timestamp || ''));
  const eventRef = db.collection('paymentWebhookEvents').doc(eventId);
  const existingEvent = await eventRef.get();
  if (existingEvent.exists) {
    return {
      status: 200,
      body: { received: true, duplicate: true, eventId },
    };
  }

  const now = new Date().toISOString();
  await eventRef.set({
    id: eventId,
    eventType,
    reference: rawReference,
    externalId,
    signatureVerified: true,
    signatureFormat: sigCheck.format,
    signatureTimestamp: sigCheck.timestamp || null,
    status: 'received',
    createdAt: now,
    updatedAt: now,
  });

  const ctx: WebhookProcessContext = {
    db,
    eventId,
    eventType,
    data,
    rawReference,
    signatureFormat: sigCheck.format,
    signatureTimestamp: sigCheck.timestamp,
  };

  if (options.asyncDispatch) {
    // Express server stays alive: return HTTP 200 immediately and process safely in background
    setImmediate(() => {
      void processVerifiedPaystackEvent(ctx);
    });
    return {
      status: 200,
      body: { received: true, accepted: true, eventId, event: eventType },
    };
  }

  // Serverless mode (Vercel): complete Firestore/Paystack work before handler terminates
  await processVerifiedPaystackEvent(ctx);
  return {
    status: 200,
    body: { received: true, eventId, event: eventType },
  };
}
