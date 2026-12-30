import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminConfigStatus, getAdminDbOrNull } from './firebaseAdmin.js';
import {
  type HttpResult,
  callPaystack,
  getAppBaseUrl,
  getIntegrationStatus,
  isFinanceOrAdminActor,
  isSuperAdminActor,
  missingConfigResponse,
  requireFirebaseAuth,
  writePaymentAudit,
} from './paystackCore.js';
import { checkClientOnboardingAccess } from './onboardingGuard.js';
import { generatePaymentReference, isValidPaymentReference, validateActivationVerification } from './paystackUtils.js';
import {
  type CommercialControlSettings,
  DEFAULT_COMMERCIAL_SETTINGS,
  computeCommercialSettingsDiff,
  computeCommercialWithdrawalFee,
  sanitizeCommercialSettingsInput,
} from './commercialUtils.js';

export async function getCommercialSettings(db: Firestore | null): Promise<CommercialControlSettings> {
  if (!db) return { ...DEFAULT_COMMERCIAL_SETTINGS };
  try {
    const snap = await db.collection('platformSettings').doc('commercial').get();
    if (!snap.exists) return { ...DEFAULT_COMMERCIAL_SETTINGS };
    const data = snap.data() || {};
    const sanitized = sanitizeCommercialSettingsInput(data, DEFAULT_COMMERCIAL_SETTINGS);
    return {
      ...sanitized,
      updatedAt: typeof data['updatedAt'] === 'string' ? data['updatedAt'] : undefined,
      updatedBy: typeof data['updatedBy'] === 'string' ? data['updatedBy'] : undefined,
      updatedByEmail: typeof data['updatedByEmail'] === 'string' ? data['updatedByEmail'] : undefined,
    };
  } catch {
    return { ...DEFAULT_COMMERCIAL_SETTINGS };
  }
}

async function writeCommercialAudit(
  db: Firestore,
  entry: {
    actorId: string;
    actorEmail: string;
    action: string;
    reason: string;
    changes: Array<{ field: string; previousValue: unknown; newValue: unknown }>;
    targetId?: string;
  }
) {
  const id = `caud_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  await db.collection('commercialAuditLogs').doc(id).set({
    id,
    actorId: entry.actorId,
    actorEmail: entry.actorEmail,
    action: entry.action,
    targetId: entry.targetId || 'global',
    reason: entry.reason.slice(0, 400),
    changes: entry.changes.slice(0, 50),
    createdAt: new Date().toISOString(),
  });
}

/**
 * GET /api/commercial/policy
 * Safe public commercial policy read (registration status, fee rules, premium enforcement).
 */
export async function handleGetPublicCommercialPolicy(): Promise<HttpResult> {
  const db = getAdminDbOrNull();
  const s = await getCommercialSettings(db);
  return {
    status: 200,
    body: {
      registrationStatus: s.registrationStatus,
      registrationMode: s.registrationMode,
      activationFeeKes: s.globalFreeRegistration || s.registrationMode === 'free' ? 0 : s.activationFeeKes,
      activationCurrency: s.activationCurrency,
      registrationSuspensionMessage: s.registrationSuspensionMessage,
      premiumEnabled: s.premiumEnabled,
      premiumIsFree: s.premiumIsFree || s.globalFreePremium,
      premiumPriceKes: s.premiumPriceKes,
      premiumCurrency: s.premiumCurrency,
      premiumDurationDays: s.premiumDurationDays,
      enforcementStage: s.enforcementStage,
      freePeriodDays: s.freePeriodDays,
      withdrawalFeeMandatoryDefault: s.withdrawalFeeMandatoryDefault,
      withdrawalFeeType: s.withdrawalFeeType,
      withdrawalPercentageFee: s.withdrawalPercentageFee,
      withdrawalFixedFee: s.withdrawalFixedFee,
      withdrawalMinFee: s.withdrawalMinFee,
      withdrawalMaxFee: s.withdrawalMaxFee,
      minWithdrawalAmount: s.minWithdrawalAmount,
      maxWithdrawalAmount: s.maxWithdrawalAmount,
      currencyFees: s.currencyFees,
      globalFreeRegistration: s.globalFreeRegistration,
      globalFreePremium: s.globalFreePremium,
      globalFreePremiumExpiresAt: s.globalFreePremiumExpiresAt,
    },
  };
}

/**
 * POST /api/commercial/withdrawal-preview
 * Displays exact server-calculated withdrawal fee and net payable amount before confirmation.
 */
export async function handleWithdrawalFeePreview(body: Record<string, unknown> | undefined): Promise<HttpResult> {
  const db = getAdminDbOrNull();
  const settings = await getCommercialSettings(db);
  const amount = Number(body?.['amount']);
  const currency = String(body?.['currency'] || 'KES').toUpperCase();
  const breakdown = computeCommercialWithdrawalFee(amount, currency, settings);
  return { status: 200, body: { ...breakdown } };
}

/**
 * GET /api/commercial/admin/settings
 * Full Commercial Control payload for authorized Admin / Finance staff.
 */
export async function handleAdminGetCommercialControl(authorizationHeader: string | undefined): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const db = getAdminDbOrNull();
  if (!db) {
    return {
      status: 200,
      body: {
        settings: DEFAULT_COMMERCIAL_SETTINGS,
        subscriptions: [],
        grants: [],
        auditLogs: [],
        transactions: [],
        persistenceConfigured: false,
      },
    };
  }
  if (!(await isFinanceOrAdminActor(actor, db))) {
    return { status: 403, body: { error: 'Admin or Finance authorization required.' } };
  }

  const [settings, subsSnap, grantsSnap, auditSnap, txSnap] = await Promise.all([
    getCommercialSettings(db),
    db.collection('premiumSubscriptions').orderBy('updatedAt', 'desc').limit(150).get(),
    db.collection('commercialAccessGrants').orderBy('createdAt', 'desc').limit(150).get(),
    db.collection('commercialAuditLogs').orderBy('createdAt', 'desc').limit(150).get(),
    db.collection('transactions').orderBy('createdAt', 'desc').limit(150).get(),
  ]);

  return {
    status: 200,
    body: {
      settings,
      subscriptions: subsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      grants: grantsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      auditLogs: auditSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      transactions: txSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      persistenceConfigured: true,
    },
  };
}

/**
 * POST /api/commercial/admin/settings
 * Super Admin ONLY: updates commercial controls, syncs platformSettings/payments, logs field-by-field diff.
 */
export async function handleAdminSaveCommercialSettings(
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
    return { status: 403, body: { error: 'Only the Super Admin can change global commercial settings.' } };
  }

  const reason = String(body?.['reason'] || '').trim().slice(0, 400);
  if (reason.length < 3) {
    return { status: 400, body: { error: 'Provide a clear reason for this commercial policy change.' } };
  }

  const previous = await getCommercialSettings(db);
  const rawSettings = (body?.['settings'] || body || {}) as Record<string, unknown>;
  const next = sanitizeCommercialSettingsInput(rawSettings, previous);
  const changes = computeCommercialSettingsDiff(previous, next);
  const now = new Date().toISOString();

  const savedPayload = {
    ...next,
    updatedAt: now,
    updatedBy: actor.uid,
    updatedByEmail: actor.email,
  };

  // Atomically persist commercial controls AND keep existing platformSettings/payments in sync
  const batch = db.batch();
  batch.set(db.collection('platformSettings').doc('commercial'), savedPayload, { merge: true });
  batch.set(
    db.collection('platformSettings').doc('payments'),
    {
      activationFeeKes: next.registrationMode === 'free' || next.globalFreeRegistration ? 0 : next.activationFeeKes,
      activationRequired: next.registrationMode === 'paid' && !next.globalFreeRegistration && next.activationFeeKes > 0,
      withdrawalChargePercent: next.withdrawalFeeType === 'fixed' ? 0 : next.withdrawalPercentageFee,
      minWithdrawalKes: next.minWithdrawalAmount,
      maxWithdrawalKes: next.maxWithdrawalAmount,
      updatedAt: now,
      updatedBy: actor.email,
    },
    { merge: true }
  );
  await batch.commit();

  await writeCommercialAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'commercial_settings_updated',
    targetId: 'platformSettings/commercial',
    reason,
    changes: changes.length > 0 ? changes : [{ field: 'no_op', previousValue: null, newValue: null }],
  });

  return { status: 200, body: { settings: savedPayload, changesCount: changes.length } };
}

/**
 * POST /api/commercial/admin/grants
 * Super Admin ONLY: grant free registration, free premium, or temporary promotional access (NO fake Paystack tx!).
 */
export async function handleAdminCreateAccessGrant(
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
    return { status: 403, body: { error: 'Only the Super Admin can grant free access exemptions.' } };
  }

  const grantType = String(body?.['grantType'] || '').trim();
  const scope = String(body?.['scope'] || 'individual').trim();
  const targetUserId = String(body?.['targetUserId'] || '').trim();
  const targetEmail = String(body?.['targetEmail'] || '').trim().toLowerCase();
  const expiresAtRaw = body?.['expiresAt'];
  const reason = String(body?.['reason'] || '').trim().slice(0, 400);

  if (!['free_registration', 'free_premium', 'temporary_premium'].includes(grantType)) {
    return { status: 400, body: { error: 'Invalid grant type.' } };
  }
  if (!['individual', 'all_customers'].includes(scope)) {
    return { status: 400, body: { error: 'Invalid grant scope.' } };
  }
  if (scope === 'individual' && !targetUserId && !targetEmail) {
    return { status: 400, body: { error: 'Provide a customer user ID or email for individual grants.' } };
  }
  if (reason.length < 3) {
    return { status: 400, body: { error: 'Provide a reason for granting free access.' } };
  }

  const expiresAt =
    typeof expiresAtRaw === 'string' && expiresAtRaw.trim() && Number.isFinite(Date.parse(expiresAtRaw))
      ? new Date(expiresAtRaw).toISOString()
      : null;

  let resolvedUserId = scope === 'all_customers' ? 'ALL' : targetUserId;
  let resolvedEmail = targetEmail;
  if (scope === 'individual' && !resolvedUserId && targetEmail) {
    const userSnap = await db.collection('users').where('email', '==', targetEmail).limit(1).get();
    if (!userSnap.empty) {
      resolvedUserId = userSnap.docs[0].id;
    }
  } else if (scope === 'individual' && resolvedUserId && !resolvedEmail) {
    const uSnap = await db.collection('users').doc(resolvedUserId).get();
    if (uSnap.exists) resolvedEmail = String(uSnap.data()?.['email'] || '');
  }

  const now = new Date().toISOString();
  const id = `grt_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const grantPayload = {
    id,
    grantType,
    scope,
    targetUserId: resolvedUserId || '',
    targetEmail: resolvedEmail || '',
    status: 'active',
    expiresAt,
    reason,
    grantedBy: actor.uid,
    grantedByEmail: actor.email,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection('commercialAccessGrants').doc(id).set(grantPayload);

  // Apply honest exemption state WITHOUT creating any fake Paystack payment transaction!
  if (scope === 'individual' && resolvedUserId && resolvedUserId !== 'ALL') {
    if (grantType === 'free_registration') {
      await db.collection('users').doc(resolvedUserId).set(
        { workplaceActivated: true, activationExempt: true, activationExemptGrantId: id, updatedAt: now },
        { merge: true }
      );
      await db.collection('studentProfiles').doc(resolvedUserId).set(
        { workplaceActivated: true, activationExempt: true, updatedAt: now },
        { merge: true }
      );
    } else {
      await db.collection('premiumSubscriptions').doc(resolvedUserId).set(
        {
          id: resolvedUserId,
          userId: resolvedUserId,
          userEmail: resolvedEmail,
          status: 'active',
          source: grantType === 'temporary_premium' ? 'temporary_grant' : 'free_grant',
          paymentVerified: false, // Honest: no payment occurred!
          grantId: id,
          expiresAt,
          updatedAt: now,
          updatedBy: actor.email,
        },
        { merge: true }
      );
    }
  }

  await writeCommercialAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'access_grant_created',
    targetId: id,
    reason,
    changes: [{ field: grantType, previousValue: 'none', newValue: `${scope}:${resolvedEmail || resolvedUserId}` }],
  });

  return { status: 201, body: grantPayload };
}

/**
 * POST /api/commercial/admin/grants/revoke
 */
export async function handleAdminRevokeAccessGrant(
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
    return { status: 403, body: { error: 'Only the Super Admin can revoke access grants.' } };
  }

  const grantId = String(body?.['grantId'] || '').trim();
  const reason = String(body?.['reason'] || '').trim().slice(0, 400);
  if (!grantId) return { status: 400, body: { error: 'Grant ID is required.' } };
  if (reason.length < 3) return { status: 400, body: { error: 'Provide a reason for revoking this grant.' } };

  const grantRef = db.collection('commercialAccessGrants').doc(grantId);
  const snap = await grantRef.get();
  if (!snap.exists) return { status: 404, body: { error: 'Access grant not found.' } };
  const data = snap.data() || {};
  const now = new Date().toISOString();

  await grantRef.set(
    { status: 'revoked', revokedBy: actor.uid, revokedByEmail: actor.email, revokedReason: reason, revokedAt: now, updatedAt: now },
    { merge: true }
  );

  // If grant powered a free/temporary premium subscription, revoke it cleanly
  if (data['scope'] === 'individual' && data['targetUserId'] && data['grantType'] !== 'free_registration') {
    const subRef = db.collection('premiumSubscriptions').doc(String(data['targetUserId']));
    const subSnap = await subRef.get();
    if (subSnap.exists && subSnap.data()?.['grantId'] === grantId) {
      await subRef.set({ status: 'revoked', updatedAt: now, updatedBy: actor.email }, { merge: true });
    }
  }

  await writeCommercialAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'access_grant_revoked',
    targetId: grantId,
    reason,
    changes: [{ field: 'status', previousValue: String(data['status'] || 'active'), newValue: 'revoked' }],
  });

  return { status: 200, body: { id: grantId, status: 'revoked' } };
}

/**
 * POST /api/commercial/admin/premium/manage
 * Manual premium activation, extension (+days), or expiration with audit trail.
 */
export async function handleAdminManagePremium(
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
    return { status: 403, body: { error: 'Only the Super Admin can manually manage premium subscriptions.' } };
  }

  const targetUserId = String(body?.['userId'] || '').trim();
  const targetEmail = String(body?.['email'] || '').trim().toLowerCase();
  const action = String(body?.['action'] || '').trim();
  const extendDays = Math.min(3650, Math.max(1, Math.floor(Number(body?.['days'] || 30))));
  const reason = String(body?.['reason'] || '').trim().slice(0, 400);

  if (!['activate', 'extend', 'expire'].includes(action)) {
    return { status: 400, body: { error: 'Action must be activate, extend, or expire.' } };
  }
  if (reason.length < 3) {
    return { status: 400, body: { error: 'Provide a reason for this subscription action.' } };
  }

  let uid = targetUserId;
  let email = targetEmail;
  if (!uid && email) {
    const q = await db.collection('users').where('email', '==', email).limit(1).get();
    if (!q.empty) uid = q.docs[0].id;
  }
  if (!uid) {
    return { status: 404, body: { error: 'Customer account not found.' } };
  }
  if (!email) {
    const uSnap = await db.collection('users').doc(uid).get();
    if (uSnap.exists) email = String(uSnap.data()?.['email'] || '');
  }

  const subRef = db.collection('premiumSubscriptions').doc(uid);
  const prevSnap = await subRef.get();
  const prev = prevSnap.exists ? prevSnap.data() || {} : {};
  const now = new Date().toISOString();
  const nowMs = Date.now();

  let nextStatus = 'active';
  let nextExpiresAt: string | null = null;
  if (action === 'expire') {
    nextStatus = 'expired';
    nextExpiresAt = now;
  } else if (action === 'extend') {
    const prevExpiryMs = prev['expiresAt'] ? Date.parse(String(prev['expiresAt'])) : nowMs;
    const baseMs = Number.isFinite(prevExpiryMs) && prevExpiryMs > nowMs ? prevExpiryMs : nowMs;
    nextExpiresAt = new Date(baseMs + extendDays * 24 * 60 * 60 * 1000).toISOString();
    nextStatus = 'active';
  } else {
    nextExpiresAt = new Date(nowMs + extendDays * 24 * 60 * 60 * 1000).toISOString();
    nextStatus = 'active';
  }

  await subRef.set(
    {
      id: uid,
      userId: uid,
      userEmail: email,
      status: nextStatus,
      source: 'manual_admin',
      paymentVerified: prev['paymentVerified'] === true,
      expiresAt: nextExpiresAt,
      updatedAt: now,
      updatedBy: actor.email,
      createdAt: String(prev['createdAt'] || now),
    },
    { merge: true }
  );

  await writeCommercialAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: `premium_${action}`,
    targetId: uid,
    reason,
    changes: [
      { field: 'status', previousValue: prev['status'] || 'none', newValue: nextStatus },
      { field: 'expiresAt', previousValue: prev['expiresAt'] || null, newValue: nextExpiresAt },
    ],
  });

  return { status: 200, body: { userId: uid, status: nextStatus, expiresAt: nextExpiresAt } };
}

/**
 * POST /api/commercial/premium/initialize
 * Starts real Paystack checkout for a paid Premium subscription.
 */
export async function handleInitializePremiumCheckout(
  authorizationHeader: string | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;
  if (!actor.emailVerified) {
    return { status: 403, body: { error: 'Verify your email address before purchasing Premium.' } };
  }

  const db = getAdminDbOrNull();
  const onboardingCheck = await checkClientOnboardingAccess(actor, db);
  if (!onboardingCheck.allowed) {
    return { status: onboardingCheck.status, body: onboardingCheck.body };
  }
  const status = getIntegrationStatus();
  if (!db || !status.readyForLiveCollections) {
    return missingConfigResponse(
      status.missingEnvVars.filter((v) => v.startsWith('PAYSTACK_SECRET_KEY') || v.startsWith('FIREBASE_')),
      'Paystack checkout is awaiting server configuration. No charge was initiated.'
    );
  }

  const settings = await getCommercialSettings(db);
  if (!settings.premiumEnabled || settings.premiumIsFree || settings.globalFreePremium || settings.premiumPriceKes <= 0) {
    return { status: 400, body: { error: 'Paid premium checkout is not currently required or enabled.' } };
  }

  const amount = settings.premiumPriceKes;
  const currency = settings.premiumCurrency;
  const amountSubunit = Math.round(amount * 100);
  const reference = generatePaymentReference('TP-DEP');
  const callbackUrl = `${getAppBaseUrl()}/dashboard/settings?premiumRef=${encodeURIComponent(reference)}`;

  const initRes = await callPaystack<{ authorization_url: string; access_code: string; reference: string }>(
    '/transaction/initialize',
    {
      method: 'POST',
      body: {
        email: actor.email,
        amount: amountSubunit,
        currency,
        reference,
        callback_url: callbackUrl,
        metadata: { purpose: 'premium_subscription', userId: actor.uid, durationDays: settings.premiumDurationDays },
      },
    }
  );
  if (!initRes.ok || !initRes.data?.authorization_url) {
    return { status: initRes.status || 502, body: { error: initRes.message || 'Unable to start Paystack checkout.' } };
  }

  const now = new Date().toISOString();
  await db.collection('transactions').doc(reference).set({
    id: reference,
    reference,
    userId: actor.uid,
    userEmail: actor.email,
    type: 'premium_subscription',
    provider: 'paystack',
    amountKes: currency === 'KES' ? amount : 0,
    amount,
    chargeKes: 0,
    netKes: currency === 'KES' ? amount : 0,
    currency,
    status: 'pending',
    durationDays: settings.premiumDurationDays,
    createdAt: now,
    updatedAt: now,
  });

  return {
    status: 200,
    body: {
      reference,
      authorizationUrl: initRes.data.authorization_url,
      amount,
      currency,
      durationDays: settings.premiumDurationDays,
    },
  };
}

/**
 * POST /api/commercial/premium/verify
 * Verifies a Paystack premium payment server-side and activates subscription ONLY once confirmed.
 */
export async function handleVerifyPremiumCheckout(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const reference = String(body?.['reference'] || '').trim();
  if (!isValidPaymentReference(reference)) {
    return { status: 400, body: { error: 'Invalid payment reference.' } };
  }

  const db = getAdminDbOrNull();
  const status = getIntegrationStatus();
  if (!db || !status.readyForLiveCollections) {
    return missingConfigResponse(['PAYSTACK_SECRET_KEY'], 'Paystack server verification is not configured.');
  }

  const txSnap = await db.collection('transactions').doc(reference).get();
  if (!txSnap.exists || txSnap.data()?.['type'] !== 'premium_subscription') {
    return { status: 404, body: { error: 'Premium payment reference not found.' } };
  }
  const txData = txSnap.data() || {};
  if (String(txData['userId'] || '') !== actor.uid) {
    return { status: 403, body: { error: 'Not authorized to verify this reference.' } };
  }

  const verifyRes = await callPaystack<Record<string, unknown>>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
    { method: 'GET' }
  );
  if (!verifyRes.ok || !verifyRes.data) {
    return { status: verifyRes.status || 502, body: { error: verifyRes.message || 'Verification failed.' } };
  }

  const expectedAmount = Number(txData['amount'] ?? txData['amountKes'] ?? 0);
  const check = validateActivationVerification({
    paystackStatus: String(verifyRes.data['status'] || ''),
    paystackReference: String(verifyRes.data['reference'] || ''),
    paystackCurrency: String(verifyRes.data['currency'] || ''),
    paystackAmountSubunit: Number(verifyRes.data['amount']),
    expectedReference: reference,
    expectedCurrency: String(txData['currency'] || 'KES'),
    expectedAmountSubunit: Math.round(expectedAmount * 100),
    expectedUserId: actor.uid,
    storedRecordUserId: String(txData['userId'] || ''),
  });
  if (!check.valid) {
    return { status: 400, body: { verified: false, error: check.reason || 'Payment verification failed.' } };
  }

  const durationDays = Number(txData['durationDays'] || 30);
  const now = new Date().toISOString();
  let expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();

  await db.runTransaction(async (tx) => {
    const freshTx = await tx.get(db.collection('transactions').doc(reference));
    if (freshTx.data()?.['status'] === 'success') return;
    const subRef = db.collection('premiumSubscriptions').doc(actor.uid);
    const subSnap = await tx.get(subRef);
    const prevExpiry = subSnap.data()?.['expiresAt'] ? Date.parse(String(subSnap.data()?.['expiresAt'])) : Date.now();
    const baseMs = Number.isFinite(prevExpiry) && prevExpiry > Date.now() ? prevExpiry : Date.now();
    expiresAt = new Date(baseMs + durationDays * 24 * 60 * 60 * 1000).toISOString();

    tx.set(db.collection('transactions').doc(reference), { status: 'success', verifiedAt: now, updatedAt: now }, { merge: true });
    tx.set(
      subRef,
      {
        id: actor.uid,
        userId: actor.uid,
        userEmail: actor.email,
        status: 'active',
        source: 'paystack_verified',
        paymentVerified: true,
        lastPaymentRef: reference,
        amountPaid: expectedAmount,
        currency: String(txData['currency'] || 'KES'),
        expiresAt,
        updatedAt: now,
        createdAt: String(subSnap.data()?.['createdAt'] || now),
      },
      { merge: true }
    );
    await writePaymentAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'premium_subscription_verified',
      reference,
      targetType: 'premiumSubscriptions',
      targetId: actor.uid,
      amountKes: String(txData['currency'] || 'KES') === 'KES' ? expectedAmount : 0,
      details: `Verified Paystack premium payment (${durationDays} days).`,
      tx,
    });
  });

  return { status: 200, body: { verified: true, status: 'active', expiresAt, reference } };
}
