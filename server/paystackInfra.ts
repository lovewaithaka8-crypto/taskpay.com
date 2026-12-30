import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminConfigStatus, getAdminDbOrNull } from './firebaseAdmin.js';
import {
  type HttpResult,
  callPaystack,
  emitAdminPaymentAlertEmailSafe,
  emitPaymentEmailSafe,
  getAppBaseUrl,
  getIntegrationStatus,
  isFinanceOrAdminActor,
  isSuperAdminActor,
  missingConfigResponse,
  notifyAdminsOfPaymentAlert,
  requireFirebaseAuth,
  writePaymentAudit,
} from './paystackCore.js';
import { checkClientOnboardingAccess } from './onboardingGuard.js';
import {
  type SupportedCountryCode,
  canRequeryDva,
  computeReconciliationReport,
  generatePaymentReference,
  getCountryPaymentMatrix,
  isValidPaymentReference,
  maskAccountNumber,
  normalizePhoneForCountry,
  validateActivationVerification,
  validateRefundEligibility,
} from './paystackUtils.js';

const SUPPORTED_COUNTRIES: SupportedCountryCode[] = ['KE', 'NG', 'GH', 'ZA'];

function parseCountry(raw: unknown): SupportedCountryCode {
  const c = String(raw || 'KE').trim().toUpperCase() as SupportedCountryCode;
  return SUPPORTED_COUNTRIES.includes(c) ? c : 'KE';
}

function getChannelFlags() {
  const status = getIntegrationStatus();
  return {
    paystackReady: status.readyForLiveCollections,
    airtelEnabled: status.paystackAirtelEnabledEnv,
    dvaEnabled: status.readyForDva,
  };
}

/**
 * GET /api/payments/channels?country=KE
 * Returns only channels confirmed supported/enabled for the requested country and merchant config.
 */
export async function handleGetPaymentChannels(countryRaw?: string): Promise<HttpResult> {
  const country = parseCountry(countryRaw);
  const support = getCountryPaymentMatrix(country, getChannelFlags());
  return {
    status: 200,
    body: {
      ...support,
      supportedCountries: SUPPORTED_COUNTRIES.map((code) => {
        const m = getCountryPaymentMatrix(code, getChannelFlags());
        return { country: m.country, countryName: m.countryName, currency: m.currency, currencySymbol: m.currencySymbol };
      }),
      keyMode: getIntegrationStatus().keyMode,
    },
  };
}

/**
 * POST /api/payments/customer/ensure
 * Creates or retrieves a Paystack customer record after explicit customer consent.
 */
export async function handleEnsurePaystackCustomer(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  if (!actor.emailVerified) {
    return { status: 403, body: { error: 'Please verify your email address before continuing.' } };
  }
  if (body?.['consentAccepted'] !== true) {
    return {
      status: 400,
      body: { error: 'Explicit consent is required before submitting your details to Paystack.' },
    };
  }

  const db = getAdminDbOrNull();
  const status = getIntegrationStatus();
  if (!db || !status.readyForLiveCollections) {
    return missingConfigResponse(
      status.missingEnvVars.filter((v) => v.startsWith('PAYSTACK_SECRET_KEY') || v.startsWith('FIREBASE_')),
      'Paystack customer creation requires server Paystack and Firebase Admin configuration.'
    );
  }

  const country = parseCountry(body?.['country']);
  const firstName = String(body?.['firstName'] || '').trim().slice(0, 60);
  const lastName = String(body?.['lastName'] || '').trim().slice(0, 60);
  const rawPhone = String(body?.['phone'] || '').trim();
  const normalizedPhone = rawPhone ? normalizePhoneForCountry(rawPhone, country) : null;
  if (rawPhone && !normalizedPhone) {
    return { status: 400, body: { error: `Enter a valid ${country} phone number in international format.` } };
  }

  const custRef = db.collection('paystackCustomers').doc(actor.uid);
  const existing = await custRef.get();
  if (existing.exists && existing.data()?.['customerCode']) {
    const d = existing.data() || {};
    return {
      status: 200,
      body: {
        customerCode: String(d['customerCode']),
        email: String(d['email'] || actor.email),
        country: String(d['country'] || country),
        identified: Boolean(d['identified']),
        existing: true,
      },
    };
  }

  const res = await callPaystack<{
    id: number;
    customer_code: string;
    email: string;
    identified?: boolean;
  }>('/customer', {
    method: 'POST',
    body: {
      email: actor.email,
      first_name: firstName || actor.name?.split(' ')[0] || 'TASKPAY',
      last_name: lastName || actor.name?.split(' ').slice(1).join(' ') || 'Member',
      ...(normalizedPhone ? { phone: normalizedPhone } : {}),
      metadata: { userId: actor.uid, country },
    },
  });

  if (!res.ok || !res.data?.customer_code) {
    return {
      status: res.status >= 400 && res.status < 600 ? res.status : 502,
      body: { error: res.message || 'Unable to create Paystack customer record.' },
    };
  }

  const now = new Date().toISOString();
  await custRef.set(
    {
      id: actor.uid,
      userId: actor.uid,
      email: actor.email,
      customerCode: res.data.customer_code,
      paystackCustomerId: res.data.id || null,
      firstName: firstName || actor.name?.split(' ')[0] || '',
      lastName: lastName || actor.name?.split(' ').slice(1).join(' ') || '',
      phone: normalizedPhone || '',
      country,
      consentAccepted: true,
      consentAt: now,
      identified: Boolean(res.data.identified),
      identificationStatus: res.data.identified ? 'verified' : 'unverified',
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );

  await writePaymentAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'paystack_customer_created',
    targetType: 'paystackCustomers',
    targetId: actor.uid,
    details: `Created Paystack customer ${res.data.customer_code} (${country}).`,
  });

  return {
    status: 200,
    body: {
      customerCode: res.data.customer_code,
      email: actor.email,
      country,
      identified: Boolean(res.data.identified),
    },
  };
}

/**
 * Shared atomic wallet deposit finalizer (idempotent across verify endpoint & webhooks).
 * Updates wallets/{uid}, walletDeposits/{ref}, transactions/{ref}, walletLedger, and walletTransactions.
 */
export async function finalizeVerifiedDeposit(params: {
  db: Firestore;
  reference: string;
  paystackData: Record<string, unknown>;
  source: 'verify_endpoint' | 'webhook' | 'admin_manual_verify';
  verifiedByActorId: string;
  verifiedByEmail?: string;
  expectedUserIdOverride?: string;
  dvaOwnerUserId?: string;
}): Promise<HttpResult> {
  const { db, reference, paystackData, source, verifiedByActorId, verifiedByEmail, dvaOwnerUserId } = params;
  const depRef = db.collection('walletDeposits').doc(reference);
  let depSnap = await depRef.get();

  const paystackStatus = String(paystackData['status'] || 'unknown').toLowerCase();
  const paystackId = paystackData['id'] ? String(paystackData['id']) : '';
  const channel = String(paystackData['channel'] || '');
  const amountSubunit = Number(paystackData['amount'] || 0);
  const currency = String(paystackData['currency'] || 'KES').toUpperCase();
  const amountMajor = Number.isFinite(amountSubunit) && amountSubunit > 0 ? Number((amountSubunit / 100).toFixed(2)) : 0;
  const now = new Date().toISOString();

  // Handle inbound Dedicated Virtual Account deposit (created directly by Paystack without prior init doc)
  if (!depSnap.exists && dvaOwnerUserId && paystackStatus === 'success' && amountMajor > 0) {
    const custSnap = await db.collection('users').doc(dvaOwnerUserId).get();
    const custEmail = String(custSnap.data()?.['email'] || '');
    const custName = String(custSnap.data()?.['fullName'] || 'Member');
    await depRef.set({
      id: reference,
      reference,
      userId: dvaOwnerUserId,
      userEmail: custEmail,
      userName: custName,
      country: currency === 'NGN' ? 'NG' : 'KE',
      currency,
      amount: amountMajor,
      amountSubunit: Math.round(amountSubunit),
      channel: channel || 'dedicated_nuban',
      flow: 'dva_inbound',
      status: 'pending',
      verifiedServerSide: false,
      createdAt: now,
      updatedAt: now,
    });
    depSnap = await depRef.get();
  }

  if (!depSnap.exists) {
    return { status: 404, body: { error: 'Deposit reference not found.' } };
  }

  const depData = depSnap.data() || {};
  const recordUserId = String(depData['userId'] || '');
  const expectedUserId = params.expectedUserIdOverride || recordUserId;
  const metadata = (paystackData['metadata'] || {}) as Record<string, unknown>;

  const check = validateActivationVerification({
    paystackStatus,
    paystackReference: String(paystackData['reference'] || ''),
    paystackCurrency: currency,
    paystackAmountSubunit: amountSubunit,
    paystackMetadataUserId: metadata['userId'] ? String(metadata['userId']) : undefined,
    expectedReference: reference,
    expectedCurrency: String(depData['currency'] || currency),
    expectedAmountSubunit: Number(depData['amountSubunit']),
    expectedUserId,
    storedRecordUserId: recordUserId,
  });

  if (!check.valid) {
    const newStatus =
      paystackStatus === 'abandoned'
        ? 'cancelled'
        : paystackStatus === 'failed'
        ? 'failed'
        : paystackStatus === 'pending' || paystackStatus === 'send_otp' || paystackStatus === 'open_url'
        ? 'pending'
        : 'failed_verification';
    if (depData['status'] !== 'success' && newStatus !== 'pending') {
      await depRef.set(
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
        { status: newStatus, paystackTransactionId: paystackId, failureReason: check.reason || 'Verification mismatch.', updatedAt: now },
        { merge: true }
      );
    }
    return {
      status: newStatus === 'pending' ? 202 : 400,
      body: {
        verified: false,
        status: newStatus,
        reference,
        message: check.reason || 'Payment is not yet confirmed.',
      },
    };
  }

  let alreadyProcessed = false;
  let creditedCurrency = String(depData['currency'] || currency).toUpperCase();
  let creditedAmount = Number(depData['amount'] || amountMajor);

  await db.runTransaction(async (tx) => {
    const freshDep = await tx.get(depRef);
    const f = freshDep.data() || {};
    if (f['status'] === 'success' && f['verifiedServerSide'] === true) {
      alreadyProcessed = true;
      return;
    }

    const walletRef = db.collection('wallets').doc(recordUserId);
    const walletSnap = await tx.get(walletRef);
    const wData = walletSnap.exists ? walletSnap.data() || {} : {};
    const walletCurrency = String(wData['currency'] || creditedCurrency).toUpperCase();

    // Never mix mismatched currencies into availableBalance blindly — keep exact ledger record
    const canCreditDirectly = walletCurrency === creditedCurrency;
    const prevAvailable = Number(wData['availableBalance'] || 0);
    const prevEarned = Number(wData['totalEarned'] || 0);

    if (!walletSnap.exists) {
      tx.set(walletRef, {
        studentId: recordUserId,
        userId: recordUserId,
        currency: creditedCurrency,
        availableBalance: creditedAmount,
        pendingBalance: 0,
        reservedBalance: 0,
        totalEarned: prevEarned,
        totalWithdrawn: 0,
        totalDeposits: creditedAmount,
        updatedAt: now,
      });
    } else if (canCreditDirectly) {
      tx.update(walletRef, {
        availableBalance: Number((prevAvailable + creditedAmount).toFixed(2)),
        totalDeposits: Number((Number(wData['totalDeposits'] || 0) + creditedAmount).toFixed(2)),
        updatedAt: now,
      });
    }

    tx.set(
      depRef,
      {
        status: 'success',
        verifiedServerSide: true,
        paystackStatus: 'success',
        paystackTransactionId: paystackId,
        channel: channel || String(f['channel'] || ''),
        creditedToWallet: canCreditDirectly,
        walletCurrency,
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
        id: reference,
        reference,
        userId: recordUserId,
        userEmail: String(f['userEmail'] || ''),
        type: f['flow'] === 'dva_inbound' ? 'dva_deposit' : 'wallet_deposit',
        provider: 'paystack',
        channel: channel || String(f['channel'] || ''),
        country: String(f['country'] || ''),
        amountKes: creditedCurrency === 'KES' ? creditedAmount : 0,
        amount: creditedAmount,
        chargeKes: 0,
        netKes: creditedCurrency === 'KES' ? creditedAmount : 0,
        currency: creditedCurrency,
        status: 'success',
        paystackTransactionId: paystackId,
        creditedToWallet: canCreditDirectly,
        verifiedAt: now,
        updatedAt: now,
        createdAt: String(f['createdAt'] || now),
      },
      { merge: true }
    );

    const ledgerId = `led_dep_${reference}`;
    tx.set(db.collection('walletLedger').doc(ledgerId), {
      id: ledgerId,
      userId: recordUserId,
      reference,
      type: f['flow'] === 'dva_inbound' ? 'dva_deposit' : 'wallet_deposit',
      direction: 'credit',
      amountKes: creditedCurrency === 'KES' ? creditedAmount : 0,
      amount: creditedAmount,
      currency: creditedCurrency,
      channel: channel || String(f['channel'] || ''),
      status: canCreditDirectly ? 'completed' : 'pending_currency_review',
      description: canCreditDirectly
        ? `Verified Paystack deposit (${channel || 'checkout'}) credited to wallet.`
        : `Verified ${creditedCurrency} ${creditedAmount} deposit recorded; wallet is denominated in ${walletCurrency} and requires Finance FX review.`,
      createdAt: now,
    });

    // Sync to walletTransactions so existing StudentWallet UI reflects the deposit live
    const wtId = `wt_dep_${reference}`;
    tx.set(db.collection('walletTransactions').doc(wtId), {
      transactionId: wtId,
      studentId: recordUserId,
      type: 'collection_deposit',
      amount: canCreditDirectly ? creditedAmount : 0,
      originalAmount: creditedAmount,
      originalCurrency: creditedCurrency,
      currency: walletCurrency,
      reference,
      providerReference: paystackId,
      description: canCreditDirectly
        ? `Paystack deposit (${channel || 'checkout'})`
        : `Paystack deposit ${creditedCurrency} ${creditedAmount} (pending ${walletCurrency} FX review)`,
      status: canCreditDirectly ? 'completed' : 'pending',
      createdAt: now,
    });

    await writePaymentAudit(db, {
      actorId: verifiedByActorId,
      actorEmail: verifiedByEmail,
      action: 'wallet_deposit_verified',
      reference,
      targetType: 'walletDeposits',
      targetId: reference,
      amountKes: creditedCurrency === 'KES' ? creditedAmount : 0,
      details: `[${source}] Verified ${creditedCurrency} ${creditedAmount} deposit for ${recordUserId} (directCredit=${canCreditDirectly}).`,
      tx,
    });
  });

  if (!alreadyProcessed) {
    await emitPaymentEmailSafe(db, {
      eventType: 'payment.verified',
      entityId: reference,
      userId: recordUserId,
      recipientEmail: String(depData['userEmail'] || ''),
      recipientName: String(depData['userName'] || 'Member'),
      variables: { reference, amount: `${creditedCurrency} ${creditedAmount}` },
      metadata: [
        { label: 'Reference', value: reference },
        { label: 'Amount', value: `${creditedCurrency} ${creditedAmount}` },
        { label: 'Channel', value: channel || 'Paystack' },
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
      amount: creditedAmount,
      currency: creditedCurrency,
    },
  };
}

/**
 * POST /api/payments/deposits/initialize
 * Unified deposit endpoint supporting Hosted Checkout (card/bank_transfer) and M-PESA STK Push (/charge).
 */
export async function handleInitializeDeposit(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  if (!actor.emailVerified) {
    return { status: 403, body: { error: 'Verify your email address before making a deposit.' } };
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
      'Paystack deposits are awaiting server configuration. No charge was initiated.'
    );
  }

  const country = parseCountry(body?.['country']);
  const channelId = String(body?.['channel'] || 'card').trim().toLowerCase();
  const rawAmount = Number(body?.['amount']);
  const support = getCountryPaymentMatrix(country, getChannelFlags());
  const selectedChannel = support.channels.find((c) => c.id === channelId);

  if (!selectedChannel) {
    return { status: 400, body: { error: 'Unsupported payment channel for the selected country.' } };
  }
  if (!selectedChannel.available) {
    return {
      status: 400,
      body: { error: selectedChannel.reason || 'This payment channel is not currently available.' },
    };
  }
  if (!Number.isFinite(rawAmount) || rawAmount < support.minDeposit || rawAmount > support.maxDeposit) {
    return {
      status: 400,
      body: {
        error: `Deposit amount must be between ${support.currencySymbol} ${support.minDeposit.toLocaleString()} and ${support.currencySymbol} ${support.maxDeposit.toLocaleString()}.`,
      },
    };
  }

  const amount = Number(rawAmount.toFixed(2));
  const amountSubunit = Math.round(amount * 100);
  const reference = generatePaymentReference('TP-DEP');
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  // Check suspended status
  const userSnap = await db.collection('users').doc(actor.uid).get();
  if (userSnap.exists && userSnap.data()?.['accountStatus'] === 'suspended') {
    return { status: 403, body: { error: 'Suspended accounts cannot initiate deposits.' } };
  }
  const userName = actor.name || String(userSnap.data()?.['fullName'] || '');

  // A. M-PESA STK Push flow (documented Paystack /charge mobile_money endpoint)
  if (channelId === 'mpesa_stk') {
    const normalizedPhone = normalizePhoneForCountry(String(body?.['phone'] || ''), 'KE');
    if (!normalizedPhone) {
      return { status: 400, body: { error: 'Enter a valid Kenyan M-PESA phone number (e.g. +254712345678 or 0712345678).' } };
    }

    const chargeRes = await callPaystack<{
      reference: string;
      status: string;
      display_text?: string;
      message?: string;
    }>('/charge', {
      method: 'POST',
      body: {
        email: actor.email,
        amount: amountSubunit,
        currency: 'KES',
        reference,
        mobile_money: {
          phone: normalizedPhone,
          provider: 'mpesa',
        },
        metadata: {
          purpose: 'wallet_deposit',
          userId: actor.uid,
          country: 'KE',
          channel: 'mpesa_stk',
          phone: normalizedPhone,
        },
      },
    });

    if (!chargeRes.ok || !chargeRes.data) {
      return {
        status: chargeRes.status >= 400 && chargeRes.status < 600 ? chargeRes.status : 502,
        body: { error: chargeRes.message || 'Unable to initiate M-PESA STK Push with Paystack.' },
      };
    }

    const displayText =
      chargeRes.data.display_text ||
      chargeRes.data.message ||
      'Check your phone for the M-PESA PIN prompt to authorize this payment.';

    const batch = db.batch();
    batch.set(db.collection('walletDeposits').doc(reference), {
      id: reference,
      reference,
      userId: actor.uid,
      userEmail: actor.email,
      userName,
      phone: normalizedPhone,
      country: 'KE',
      currency: 'KES',
      amount,
      amountSubunit,
      channel: 'mpesa_stk',
      flow: 'mpesa_stk',
      provider: 'paystack',
      paystackStatus: chargeRes.data.status || 'pay_offline',
      status: 'pending',
      instructions: displayText,
      expiresAt,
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
      country: 'KE',
      channel: 'mpesa_stk',
      type: 'wallet_deposit',
      provider: 'paystack',
      amountKes: amount,
      amount,
      chargeKes: 0,
      netKes: amount,
      currency: 'KES',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    await batch.commit();

    await writePaymentAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'mpesa_stk_initiated',
      reference,
      targetType: 'walletDeposits',
      targetId: reference,
      amountKes: amount,
      details: `Initiated M-PESA STK Push for KES ${amount} to ${normalizedPhone}.`,
    });

    return {
      status: 200,
      body: {
        flow: 'mpesa_stk',
        reference,
        status: 'pending',
        paystackStatus: chargeRes.data.status || 'pay_offline',
        phone: normalizedPhone,
        amount,
        currency: 'KES',
        instructions: displayText,
        expiresAt,
      },
    };
  }

  // B. Hosted Checkout flow (card, bank_transfer, or airtel_money)
  const callbackUrl = `${getAppBaseUrl()}/dashboard/wallet?depositRef=${encodeURIComponent(reference)}`;
  const channelsParam =
    channelId === 'card'
      ? ['card']
      : channelId === 'bank_transfer'
      ? support.country === 'GH'
        ? ['mobile_money']
        : ['bank_transfer']
      : ['mobile_money'];

  const initRes = await callPaystack<{
    authorization_url: string;
    access_code: string;
    reference: string;
  }>('/transaction/initialize', {
    method: 'POST',
    body: {
      email: actor.email,
      amount: amountSubunit,
      currency: support.currency,
      reference,
      channels: channelsParam,
      callback_url: callbackUrl,
      metadata: {
        purpose: 'wallet_deposit',
        userId: actor.uid,
        country: support.country,
        channel: channelId,
      },
    },
  });

  if (!initRes.ok || !initRes.data?.authorization_url) {
    return {
      status: initRes.status >= 400 && initRes.status < 600 ? initRes.status : 502,
      body: { error: initRes.message || 'Unable to initialize Paystack deposit checkout.' },
    };
  }

  const batch = db.batch();
  batch.set(db.collection('walletDeposits').doc(reference), {
    id: reference,
    reference,
    userId: actor.uid,
    userEmail: actor.email,
    userName,
    country: support.country,
    currency: support.currency,
    amount,
    amountSubunit,
    channel: channelId,
    flow: 'hosted_checkout',
    provider: 'paystack',
    accessCode: initRes.data.access_code || '',
    authorizationUrl: initRes.data.authorization_url,
    status: 'pending',
    verifiedServerSide: false,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(db.collection('transactions').doc(reference), {
    id: reference,
    reference,
    userId: actor.uid,
    userEmail: actor.email,
    country: support.country,
    channel: channelId,
    type: 'wallet_deposit',
    provider: 'paystack',
    amountKes: support.currency === 'KES' ? amount : 0,
    amount,
    chargeKes: 0,
    netKes: support.currency === 'KES' ? amount : 0,
    currency: support.currency,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  });
  await batch.commit();

  await writePaymentAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'deposit_checkout_initialized',
    reference,
    targetType: 'walletDeposits',
    targetId: reference,
    amountKes: support.currency === 'KES' ? amount : 0,
    details: `Initialized ${support.currency} ${amount} deposit via ${channelId} (${support.country}).`,
  });

  return {
    status: 200,
    body: {
      flow: 'hosted_checkout',
      reference,
      authorizationUrl: initRes.data.authorization_url,
      accessCode: initRes.data.access_code,
      amount,
      currency: support.currency,
      country: support.country,
      channel: channelId,
    },
  };
}

/**
 * POST /api/payments/deposits/verify
 * Verifies a deposit reference server-side against Paystack API and credits wallet atomically once.
 */
export async function handleVerifyDeposit(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const reference = String(body?.['reference'] || '').trim();
  if (!isValidPaymentReference(reference)) {
    return { status: 400, body: { error: 'Invalid deposit reference format.' } };
  }

  const db = getAdminDbOrNull();
  const status = getIntegrationStatus();
  if (!db || !status.readyForLiveCollections) {
    return missingConfigResponse(
      status.missingEnvVars.filter((v) => v.startsWith('PAYSTACK_SECRET_KEY') || v.startsWith('FIREBASE_')),
      'Paystack server verification is not configured.'
    );
  }

  const depSnap = await db.collection('walletDeposits').doc(reference).get();
  if (!depSnap.exists) {
    return { status: 404, body: { error: 'Deposit reference not found.' } };
  }
  const depData = depSnap.data() || {};
  const isOwner = String(depData['userId'] || '') === actor.uid;
  const isAdmin = isOwner ? false : await isFinanceOrAdminActor(actor, db);
  if (!isOwner && !isAdmin) {
    return { status: 403, body: { error: 'Not authorized to verify this deposit.' } };
  }

  if (depData['status'] === 'success' && depData['verifiedServerSide'] === true) {
    return {
      status: 200,
      body: {
        verified: true,
        alreadyProcessed: true,
        status: 'success',
        reference,
        amount: Number(depData['amount'] || 0),
        currency: String(depData['currency'] || 'KES'),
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
      body: { verified: false, error: verifyRes.message || 'Unable to verify deposit with Paystack.' },
    };
  }

  return finalizeVerifiedDeposit({
    db,
    reference,
    paystackData: verifyRes.data,
    source: isAdmin ? 'admin_manual_verify' : 'verify_endpoint',
    verifiedByActorId: actor.uid,
    verifiedByEmail: actor.email,
    expectedUserIdOverride: isOwner ? actor.uid : undefined,
  });
}

export async function processPaystackDepositWebhook(params: {
  db: Firestore;
  reference: string;
  paystackData: Record<string, unknown>;
  eventId: string;
}): Promise<HttpResult> {
  const { db, reference, paystackData } = params;
  const depSnap = await db.collection('walletDeposits').doc(reference).get();
  if (depSnap.exists) {
    return finalizeVerifiedDeposit({
      db,
      reference,
      paystackData,
      source: 'webhook',
      verifiedByActorId: 'paystack_webhook',
    });
  }

  // Check if this is an inbound Dedicated Virtual Account transfer
  const channel = String(paystackData['channel'] || '').toLowerCase();
  const authObj = (paystackData['authorization'] || {}) as Record<string, unknown>;
  const receiverAccount = String(authObj['receiver_bank_account_number'] || '').trim();
  if (channel === 'dedicated_nuban' || receiverAccount) {
    const dvaSnap = receiverAccount
      ? await db
          .collection('dedicatedVirtualAccounts')
          .where('accountNumber', '==', receiverAccount)
          .limit(1)
          .get()
      : null;
    if (dvaSnap && !dvaSnap.empty) {
      const dvaOwner = dvaSnap.docs[0].id;
      return finalizeVerifiedDeposit({
        db,
        reference,
        paystackData,
        source: 'webhook',
        verifiedByActorId: 'paystack_webhook',
        dvaOwnerUserId: dvaOwner,
      });
    }
  }

  return { status: 404, body: { error: 'No matching activation or deposit record found.' } };
}

export async function processPaystackChargeFailedWebhook(params: {
  db: Firestore;
  reference: string;
  reason: string;
}) {
  const { db, reference, reason } = params;
  const now = new Date().toISOString();
  const safeReason = reason.slice(0, 400);

  const actRef = db.collection('activationPayments').doc(reference);
  const actSnap = await actRef.get();
  if (actSnap.exists && actSnap.data()?.['status'] !== 'success') {
    await actRef.set({ status: 'failed', failureReason: safeReason, updatedAt: now }, { merge: true });
  }

  const depRef = db.collection('walletDeposits').doc(reference);
  const depSnap = await depRef.get();
  if (depSnap.exists && depSnap.data()?.['status'] !== 'success') {
    await depRef.set({ status: 'failed', failureReason: safeReason, updatedAt: now }, { merge: true });
  }

  const txRef = db.collection('transactions').doc(reference);
  const txSnap = await txRef.get();
  if (txSnap.exists && txSnap.data()?.['status'] !== 'success') {
    await txRef.set({ status: 'failed', failureReason: safeReason, updatedAt: now }, { merge: true });
  }

  await writePaymentAudit(db, {
    actorId: 'paystack_webhook',
    action: 'charge_failed',
    reference,
    targetType: 'transactions',
    targetId: reference,
    details: `charge.failed: ${safeReason}`,
  });
}

/**
 * GET /api/payments/dva/me
 */
export async function handleGetMyDva(authorizationHeader: string | undefined): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;
  const status = getIntegrationStatus();
  const db = getAdminDbOrNull();

  if (!db) {
    return {
      status: 200,
      body: {
        eligible: false,
        dvaEnabled: status.readyForDva,
        account: null,
        reason: 'Firebase Admin Firestore is not configured.',
      },
    };
  }

  const snap = await db.collection('dedicatedVirtualAccounts').doc(actor.uid).get();
  return {
    status: 200,
    body: {
      eligible: status.readyForDva,
      dvaEnabled: status.readyForDva,
      note: 'Dedicated Virtual Accounts are only supported for approved Nigerian (NGN) Paystack merchant accounts.',
      account: snap.exists ? snap.data() : null,
    },
  };
}

/**
 * POST /api/payments/dva/request
 * Requests Paystack Dedicated Virtual Account assignment (STRICTLY Nigeria/NGN approved merchants only).
 */
export async function handleRequestDva(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  if (!actor.emailVerified) {
    return { status: 403, body: { error: 'Please verify your email address before requesting a virtual account.' } };
  }
  if (body?.['consentAccepted'] !== true) {
    return {
      status: 400,
      body: { error: 'You must give explicit consent before submitting personal details for Dedicated Virtual Account verification.' },
    };
  }

  const country = parseCountry(body?.['country']);
  if (country !== 'NG') {
    return {
      status: 400,
      body: {
        error: 'Paystack Dedicated Virtual Accounts are currently documented only for Nigerian (NGN) bank accounts. Kenyan (KES) customers can use M-PESA STK Push or card checkout.',
      },
    };
  }

  const status = getIntegrationStatus();
  const db = getAdminDbOrNull();
  if (!db || !status.readyForDva) {
    return missingConfigResponse(
      [
        ...(!status.paystackSecretConfigured ? ['PAYSTACK_SECRET_KEY'] : []),
        ...(!status.paystackDvaEnabledEnv ? ['PAYSTACK_DVA_ENABLED="true" (only after Paystack approves DVA)'] : []),
        ...(!status.firebaseAdminFirestoreConfigured ? getAdminConfigStatus().missingVars : []),
      ],
      'Dedicated Virtual Accounts are disabled until Paystack approves DVA on this merchant account and PAYSTACK_DVA_ENABLED="true" is set.'
    );
  }

  const firstName = String(body?.['firstName'] || '').trim().slice(0, 60);
  const lastName = String(body?.['lastName'] || '').trim().slice(0, 60);
  const phone = normalizePhoneForCountry(String(body?.['phone'] || ''), 'NG');
  const preferredBank = String(body?.['preferredBank'] || 'wema-bank').trim().slice(0, 40);

  if (!firstName || !lastName || !phone) {
    return { status: 400, body: { error: 'Provide first name, last name, and a valid Nigerian phone number (+234...).' } };
  }

  // Create or reuse Paystack customer record
  const custResult = await handleEnsurePaystackCustomer(authorizationHeader, {
    consentAccepted: true,
    country: 'NG',
    firstName,
    lastName,
    phone,
  });
  if (custResult.status !== 200) return custResult;
  const customerCode = String(custResult.body['customerCode'] || '');

  // Single-step Paystack DVA assignment endpoint
  const assignPayload: Record<string, unknown> = {
    email: actor.email,
    first_name: firstName,
    last_name: lastName,
    phone,
    preferred_bank: preferredBank,
    country: 'NG',
  };

  // Include optional identity verification ONLY if customer supplied BVN/account details
  const bvn = String(body?.['bvn'] || '').replace(/\D/g, '');
  const accountNumber = String(body?.['accountNumber'] || '').replace(/\D/g, '');
  const bankCode = String(body?.['bankCode'] || '').trim().slice(0, 10);
  if (bvn.length === 11) {
    assignPayload['bvn'] = bvn;
    if (accountNumber && bankCode) {
      assignPayload['account_number'] = accountNumber;
      assignPayload['bank_code'] = bankCode;
    }
  }

  const assignRes = await callPaystack<Record<string, unknown>>('/dedicated_account/assign', {
    method: 'POST',
    body: assignPayload,
  });

  const now = new Date().toISOString();
  const dvaRef = db.collection('dedicatedVirtualAccounts').doc(actor.uid);

  if (!assignRes.ok) {
    await dvaRef.set(
      {
        id: actor.uid,
        userId: actor.uid,
        userEmail: actor.email,
        customerCode,
        country: 'NG',
        currency: 'NGN',
        preferredBank,
        status: 'assignment_failed',
        failureReason: assignRes.message || 'Paystack DVA assignment request failed.',
        consentAccepted: true,
        consentAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
    await writePaymentAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'dva_assign_failed',
      targetType: 'dedicatedVirtualAccounts',
      targetId: actor.uid,
      details: assignRes.message || 'DVA assignment failed.',
    });
    return {
      status: assignRes.status >= 400 && assignRes.status < 600 ? assignRes.status : 502,
      body: { error: assignRes.message || 'Unable to request Dedicated Virtual Account.' },
    };
  }

  await dvaRef.set(
    {
      id: actor.uid,
      userId: actor.uid,
      userEmail: actor.email,
      userName: `${firstName} ${lastName}`,
      customerCode,
      country: 'NG',
      currency: 'NGN',
      preferredBank,
      status: 'assignment_in_progress',
      identificationStatus: 'pending',
      consentAccepted: true,
      consentAt: now,
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );

  await writePaymentAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'dva_assign_requested',
    targetType: 'dedicatedVirtualAccounts',
    targetId: actor.uid,
    details: `Requested NGN DVA assignment (${preferredBank}) for customer ${customerCode}. Awaiting webhook confirmation.`,
  });

  return {
    status: 202,
    body: {
      status: 'assignment_in_progress',
      customerCode,
      message: 'Virtual account assignment requested. Bank details will appear automatically once Paystack confirms via webhook.',
    },
  };
}

/**
 * POST /api/payments/dva/requery
 * Strictly enforces Paystack's 10-minute requery cooldown.
 */
export async function handleRequeryDva(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const db = getAdminDbOrNull();
  const status = getIntegrationStatus();
  if (!db || !status.readyForDva) {
    return missingConfigResponse(['PAYSTACK_DVA_ENABLED="true"'], 'Paystack DVA is not enabled.');
  }

  const targetUid = String(body?.['userId'] || actor.uid).trim();
  const isOwner = targetUid === actor.uid;
  if (!isOwner && !(await isFinanceOrAdminActor(actor, db))) {
    return { status: 403, body: { error: 'Not authorized to requery this virtual account.' } };
  }

  const dvaRef = db.collection('dedicatedVirtualAccounts').doc(targetUid);
  const snap = await dvaRef.get();
  if (!snap.exists) {
    return { status: 404, body: { error: 'No Dedicated Virtual Account found for this user.' } };
  }
  const d = snap.data() || {};
  const accountNumber = String(d['accountNumber'] || '').trim();
  const bankSlug = String(d['bankSlug'] || d['preferredBank'] || '').trim();
  if (!accountNumber || !bankSlug) {
    return { status: 409, body: { error: 'Virtual account has not finished assignment yet.' } };
  }

  const cooldown = canRequeryDva(typeof d['lastRequeriedAt'] === 'string' ? d['lastRequeriedAt'] : undefined);
  if (!cooldown.allowed) {
    return {
      status: 429,
      body: {
        error: `Paystack enforces a 10-minute requery cooldown. Please wait ${cooldown.waitSeconds} seconds.`,
        waitSeconds: cooldown.waitSeconds,
      },
    };
  }

  const queryRes = await callPaystack<Record<string, unknown>>(
    `/dedicated_account/requery?account_number=${encodeURIComponent(accountNumber)}&provider_slug=${encodeURIComponent(bankSlug)}`,
    { method: 'GET' }
  );

  const now = new Date().toISOString();
  await dvaRef.set({ lastRequeriedAt: now, updatedAt: now }, { merge: true });

  if (!queryRes.ok) {
    return {
      status: queryRes.status >= 400 && queryRes.status < 600 ? queryRes.status : 502,
      body: { error: queryRes.message || 'Paystack DVA requery failed.' },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      message: 'Requery submitted to Paystack. Verified deposits will arrive via webhook shortly.',
      lastRequeriedAt: now,
    },
  };
}

export async function processPaystackDvaWebhook(params: {
  db: Firestore;
  eventId: string;
  eventType: string;
  data: Record<string, unknown>;
}) {
  const { db, eventId, eventType, data } = params;
  const now = new Date().toISOString();
  const customer = (data['customer'] || {}) as Record<string, unknown>;
  const customerCode = String(data['customer_code'] || customer['customer_code'] || '').trim();

  let uid = '';
  if (customerCode) {
    const custSnap = await db
      .collection('paystackCustomers')
      .where('customerCode', '==', customerCode)
      .limit(1)
      .get();
    if (!custSnap.empty) {
      uid = custSnap.docs[0].id;
    }
  }
  if (!uid) {
    await writePaymentAudit(db, {
      actorId: 'paystack_webhook',
      action: `${eventType.replace(/\./g, '_')}_unmatched`,
      targetType: 'dedicatedVirtualAccounts',
      targetId: customerCode || eventId,
      details: `Received ${eventType} with unmatched customer_code ${customerCode || 'missing'}.`,
    });
    return;
  }

  if (eventType === 'customeridentification.success') {
    await db.collection('paystackCustomers').doc(uid).set(
      { identified: true, identificationStatus: 'verified', updatedAt: now },
      { merge: true }
    );
    await db.collection('dedicatedVirtualAccounts').doc(uid).set(
      { identificationStatus: 'verified', updatedAt: now },
      { merge: true }
    );
    return;
  }

  if (eventType === 'customeridentification.failed') {
    const reason = String(data['reason'] || 'Customer identification failed.');
    await db.collection('paystackCustomers').doc(uid).set(
      { identified: false, identificationStatus: 'failed', identificationReason: reason.slice(0, 300), updatedAt: now },
      { merge: true }
    );
    await db.collection('dedicatedVirtualAccounts').doc(uid).set(
      { identificationStatus: 'failed', failureReason: reason.slice(0, 300), status: 'identification_failed', updatedAt: now },
      { merge: true }
    );
    await notifyAdminsOfPaymentAlert(db, {
      eventId,
      title: 'DVA Customer Identification Failed',
      message: `Identification failed for customer ${customerCode}: ${reason}`,
      category: 'payment_alert',
    });
    return;
  }

  if (eventType === 'dedicatedaccount.assign.success') {
    const acct = (data['dedicated_account'] || data) as Record<string, unknown>;
    const bank = (acct['bank'] || {}) as Record<string, unknown>;
    const accountNumber = String(acct['account_number'] || '').trim();
    const accountName = String(acct['account_name'] || '').trim();
    const bankName = String(bank['name'] || acct['bank_name'] || '').trim();
    const bankSlug = String(bank['slug'] || '').trim();
    await db.collection('dedicatedVirtualAccounts').doc(uid).set(
      {
        id: uid,
        userId: uid,
        customerCode,
        accountNumber,
        accountNumberMasked: maskAccountNumber(accountNumber),
        accountName,
        bankName,
        bankSlug,
        currency: String(acct['currency'] || 'NGN').toUpperCase(),
        status: 'assigned',
        active: acct['active'] !== false,
        assignedAt: now,
        updatedAt: now,
      },
      { merge: true }
    );
    await writePaymentAudit(db, {
      actorId: 'paystack_webhook',
      action: 'dva_assigned',
      targetType: 'dedicatedVirtualAccounts',
      targetId: uid,
      details: `Assigned ${bankName} account ${maskAccountNumber(accountNumber)} to customer ${customerCode}.`,
    });
    return;
  }

  if (eventType === 'dedicatedaccount.assign.failed') {
    const reason = String(data['reason'] || 'Paystack could not assign a virtual account.');
    await db.collection('dedicatedVirtualAccounts').doc(uid).set(
      { status: 'assignment_failed', failureReason: reason.slice(0, 400), updatedAt: now },
      { merge: true }
    );
    await notifyAdminsOfPaymentAlert(db, {
      eventId,
      title: 'DVA Assignment Failed',
      message: `Paystack failed to assign a virtual account for ${customerCode}: ${reason}`,
      category: 'payment_alert',
    });
  }
}

/**
 * POST /api/payments/admin/refunds/initiate
 * Initiates a verified full or partial Paystack refund with duplicate/over-refund guards.
 */
export async function handleAdminInitiateRefund(
  authorizationHeader: string | undefined,
  body: Record<string, unknown> | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const db = getAdminDbOrNull();
  const status = getIntegrationStatus();
  if (!db || !status.readyForLiveCollections) {
    return missingConfigResponse(
      status.missingEnvVars.filter((v) => v.startsWith('PAYSTACK_SECRET_KEY') || v.startsWith('FIREBASE_')),
      'Paystack refund processing requires server Paystack and Firebase Admin credentials.'
    );
  }
  if (!(await isFinanceOrAdminActor(actor, db))) {
    return { status: 403, body: { error: 'Finance or Admin permissions required to initiate refunds.' } };
  }

  const reference = String(body?.['reference'] || '').trim();
  const reason = String(body?.['reason'] || '').trim().slice(0, 300);
  const requestedAmountRaw = body?.['amount'];
  const requestedRefundAmount =
    requestedAmountRaw === undefined || requestedAmountRaw === null || requestedAmountRaw === ''
      ? undefined
      : Number(requestedAmountRaw);

  if (!isValidPaymentReference(reference)) {
    return { status: 400, body: { error: 'Invalid transaction reference.' } };
  }
  if (reason.length < 3) {
    return { status: 400, body: { error: 'Provide a brief reason for this refund.' } };
  }

  const txRef = db.collection('transactions').doc(reference);
  const txSnap = await txRef.get();
  if (!txSnap.exists) {
    return { status: 404, body: { error: 'Original transaction record not found.' } };
  }
  const txData = txSnap.data() || {};
  const originalAmount = Number(txData['amount'] ?? txData['amountKes'] ?? 0);
  const currency = String(txData['currency'] || 'KES').toUpperCase();
  const alreadyRefunded = Number(txData['refundedAmount'] || 0);

  const check = validateRefundEligibility({
    transactionStatus: String(txData['status'] || ''),
    originalAmount,
    alreadyRefundedAmount: alreadyRefunded,
    requestedRefundAmount,
  });
  if (!check.valid) {
    return { status: 400, body: { error: check.reason || 'Transaction is not eligible for refund.' } };
  }

  const refundPayload: Record<string, unknown> = {
    transaction: reference,
    merchant_note: reason,
    customer_note: reason,
    currency,
  };
  if (check.isPartial) {
    refundPayload['amount'] = Math.round(check.amount * 100);
  }

  const paystackRes = await callPaystack<{
    id: number | string;
    status: string;
    amount: number;
    currency?: string;
    transaction?: { reference?: string };
  }>('/refund', {
    method: 'POST',
    body: refundPayload,
  });

  if (!paystackRes.ok || !paystackRes.data) {
    await writePaymentAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'refund_init_failed',
      reference,
      targetType: 'paymentRefunds',
      targetId: reference,
      amountKes: currency === 'KES' ? check.amount : 0,
      details: paystackRes.message || 'Paystack refund API rejected request.',
    });
    return {
      status: paystackRes.status >= 400 && paystackRes.status < 600 ? paystackRes.status : 502,
      body: { error: paystackRes.message || 'Paystack refund request failed.' },
    };
  }

  const now = new Date().toISOString();
  const gatewayRefundId = String(paystackRes.data.id || generatePaymentReference('TP-RFD'));
  const docId = `rfd_${gatewayRefundId}`;
  const newTotalRefunded = Number((alreadyRefunded + check.amount).toFixed(2));
  const nextTxStatus = newTotalRefunded >= originalAmount - 0.001 ? 'refunded' : 'partially_refunded';

  await db.runTransaction(async (t) => {
    t.set(db.collection('paymentRefunds').doc(docId), {
      id: docId,
      refundId: gatewayRefundId,
      reference,
      userId: String(txData['userId'] || ''),
      userEmail: String(txData['userEmail'] || ''),
      amount: check.amount,
      currency,
      isPartial: check.isPartial,
      reason,
      status: String(paystackRes.data?.status || 'pending'),
      paystackStatus: String(paystackRes.data?.status || 'pending'),
      initiatedBy: actor.uid,
      initiatedByEmail: actor.email,
      createdAt: now,
      updatedAt: now,
    });

    t.set(
      txRef,
      {
        refundedAmount: newTotalRefunded,
        refundStatus: String(paystackRes.data?.status || 'pending'),
        status: nextTxStatus,
        lastRefundId: gatewayRefundId,
        updatedAt: now,
      },
      { merge: true }
    );

    // If refunding a directly-credited wallet deposit, deduct safely inside the same transaction
    if (
      ['wallet_deposit', 'dva_deposit'].includes(String(txData['type'] || '')) &&
      txData['creditedToWallet'] === true &&
      txData['userId']
    ) {
      const wRef = db.collection('wallets').doc(String(txData['userId']));
      const wSnap = await t.get(wRef);
      if (wSnap.exists) {
        const w = wSnap.data() || {};
        if (String(w['currency'] || '').toUpperCase() === currency) {
          const nextAvail = Math.max(0, Number(w['availableBalance'] || 0) - check.amount);
          t.update(wRef, { availableBalance: Number(nextAvail.toFixed(2)), updatedAt: now });
        }
      }
      const wtId = `wt_rfd_${gatewayRefundId}`;
      t.set(db.collection('walletTransactions').doc(wtId), {
        transactionId: wtId,
        studentId: String(txData['userId']),
        type: 'refund',
        amount: -check.amount,
        currency,
        reference,
        providerReference: gatewayRefundId,
        description: `${check.isPartial ? 'Partial' : 'Full'} Paystack refund: ${reason}`,
        status: 'pending',
        createdAt: now,
      });
    }

    const ledgerId = `led_rfd_init_${gatewayRefundId}`;
    t.set(db.collection('walletLedger').doc(ledgerId), {
      id: ledgerId,
      userId: String(txData['userId'] || ''),
      reference,
      type: check.isPartial ? 'partial_refund' : 'full_refund',
      direction: 'refund',
      amountKes: currency === 'KES' ? check.amount : 0,
      amount: check.amount,
      currency,
      status: String(paystackRes.data?.status || 'pending'),
      description: `${check.isPartial ? 'Partial' : 'Full'} refund initiated (${gatewayRefundId}): ${reason}`,
      createdAt: now,
    });

    await writePaymentAudit(db, {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: check.isPartial ? 'partial_refund_initiated' : 'full_refund_initiated',
      reference,
      targetType: 'paymentRefunds',
      targetId: docId,
      amountKes: currency === 'KES' ? check.amount : 0,
      details: `Initiated ${check.isPartial ? 'partial' : 'full'} refund of ${currency} ${check.amount}. Reason: ${reason}`,
      tx: t,
    });
  });

  await emitPaymentEmailSafe(db, {
    eventType: 'payment.reversal_refund_processed',
    entityId: reference,
    userId: String(txData['userId'] || ''),
    recipientEmail: String(txData['userEmail'] || ''),
    recipientName: 'Member',
    discriminator: docId,
    variables: { reference, amount: `${currency} ${check.amount}`, details: reason },
  });

  return {
    status: 200,
    body: {
      refundId: gatewayRefundId,
      reference,
      amount: check.amount,
      currency,
      isPartial: check.isPartial,
      status: String(paystackRes.data.status || 'pending'),
    },
  };
}

/**
 * GET /api/payments/banks?country=KE&currency=KES
 */
export async function handleGetBanks(countryRaw?: string, currencyRaw?: string): Promise<HttpResult> {
  const status = getIntegrationStatus();
  if (!status.paystackSecretConfigured) {
    return missingConfigResponse(
      ['PAYSTACK_SECRET_KEY'],
      'Live bank list requires PAYSTACK_SECRET_KEY.'
    );
  }
  const country = parseCountry(countryRaw);
  const countryMap: Record<SupportedCountryCode, string> = {
    KE: 'kenya',
    NG: 'nigeria',
    GH: 'ghana',
    ZA: 'south africa',
  };
  const currency = String(currencyRaw || (country === 'NG' ? 'NGN' : country === 'GH' ? 'GHS' : country === 'ZA' ? 'ZAR' : 'KES')).toUpperCase();
  const res = await callPaystack<Array<{ id: number; name: string; code: string; slug: string; currency: string; active: boolean }>>(
    `/bank?country=${encodeURIComponent(countryMap[country])}&currency=${encodeURIComponent(currency)}`,
    { method: 'GET' }
  );
  if (!res.ok || !Array.isArray(res.data)) {
    return { status: res.status || 502, body: { error: res.message || 'Unable to load supported banks from Paystack.' } };
  }
  return {
    status: 200,
    body: {
      country,
      currency,
      banks: res.data
        .filter((b) => b.active !== false)
        .map((b) => ({ name: b.name, code: b.code, slug: b.slug, currency: b.currency })),
    },
  };
}

/**
 * POST /api/payments/admin/wallet-adjust
 * Super Admin only authorized balance adjustment with full immutable audit trail.
 */
export async function handleAdminWalletAdjust(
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
    return { status: 403, body: { error: 'Only the Super Admin can make direct wallet adjustments.' } };
  }

  const userId = String(body?.['userId'] || '').trim();
  const direction = String(body?.['direction'] || '').toLowerCase();
  const amount = Number(body?.['amount']);
  const reason = String(body?.['reason'] || '').trim().slice(0, 300);

  if (!userId || !/^[a-zA-Z0-9_-]{4,128}$/.test(userId)) {
    return { status: 400, body: { error: 'Invalid user ID.' } };
  }
  if (!['credit', 'debit'].includes(direction)) {
    return { status: 400, body: { error: 'Direction must be credit or debit.' } };
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    return { status: 400, body: { error: 'Enter a valid adjustment amount.' } };
  }
  if (reason.length < 5) {
    return { status: 400, body: { error: 'Provide a clear audit reason (minimum 5 characters).' } };
  }

  const safeAmount = Number(amount.toFixed(2));
  const now = new Date().toISOString();
  const adjId = `adj_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  try {
    let nextBalance = 0;
    let currency = 'KES';
    await db.runTransaction(async (tx) => {
      const wRef = db.collection('wallets').doc(userId);
      const wSnap = await tx.get(wRef);
      if (!wSnap.exists) throw new Error('WALLET_NOT_FOUND');
      const w = wSnap.data() || {};
      currency = String(w['currency'] || 'KES').toUpperCase();
      const prev = Number(w['availableBalance'] || 0);
      if (direction === 'debit' && prev < safeAmount) throw new Error('INSUFFICIENT_BALANCE');
      nextBalance = Number((direction === 'credit' ? prev + safeAmount : prev - safeAmount).toFixed(2));

      tx.update(wRef, { availableBalance: nextBalance, updatedAt: now });
      tx.set(db.collection('walletLedger').doc(`led_${adjId}`), {
        id: `led_${adjId}`,
        userId,
        reference: adjId,
        type: 'admin_adjustment',
        direction,
        amountKes: currency === 'KES' ? safeAmount : 0,
        amount: safeAmount,
        currency,
        status: 'completed',
        description: `Super Admin ${direction}: ${reason}`,
        createdAt: now,
      });
      tx.set(db.collection('walletTransactions').doc(`wt_${adjId}`), {
        transactionId: `wt_${adjId}`,
        studentId: userId,
        type: 'admin_adjustment',
        amount: direction === 'credit' ? safeAmount : -safeAmount,
        currency,
        reference: adjId,
        description: `Authorized ${direction}: ${reason}`,
        status: 'completed',
        createdAt: now,
      });
      await writePaymentAudit(db, {
        actorId: actor.uid,
        actorEmail: actor.email,
        action: `wallet_admin_${direction}`,
        reference: adjId,
        targetType: 'wallets',
        targetId: userId,
        amountKes: currency === 'KES' ? safeAmount : 0,
        details: `${direction.toUpperCase()} ${currency} ${safeAmount}. Reason: ${reason}`,
        tx,
      });
    });

    return { status: 200, body: { id: adjId, userId, availableBalance: nextBalance, currency } };
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'WALLET_NOT_FOUND') return { status: 404, body: { error: 'Customer wallet not found.' } };
    if (code === 'INSUFFICIENT_BALANCE') return { status: 400, body: { error: 'Insufficient wallet balance for debit adjustment.' } };
    return { status: 500, body: { error: 'Unable to apply wallet adjustment.' } };
  }
}

/**
 * GET /api/payments/admin/overview
 * Genuine aggregated Finance Control Centre metrics (zero fabricated values).
 */
export async function handleFinanceOverview(authorizationHeader: string | undefined): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const db = getAdminDbOrNull();
  const integration = getIntegrationStatus();
  if (!db) {
    return {
      status: 200,
      body: {
        integration,
        metrics: {
          totalVerifiedDeposits: 0,
          totalWithdrawals: 0,
          pendingWithdrawals: 0,
          successfulTransfers: 0,
          failedTransactions: 0,
          refundTotals: 0,
          assignedDvas: 0,
          webhookFailures: 0,
        },
        latestReconciliation: null,
        persistenceConfigured: false,
      },
    };
  }
  if (!(await isFinanceOrAdminActor(actor, db))) {
    return { status: 403, body: { error: 'Finance or Admin permissions required.' } };
  }

  const [txSnap, wdSnap, rfdSnap, dvaSnap, whSnap, recSnap] = await Promise.all([
    db.collection('transactions').limit(500).get(),
    db.collection('withdrawalRequests').limit(500).get(),
    db.collection('paymentRefunds').limit(300).get(),
    db.collection('dedicatedVirtualAccounts').limit(300).get(),
    db.collection('paymentWebhookEvents').limit(300).get(),
    db.collection('gatewayReconciliation').orderBy('createdAt', 'desc').limit(1).get(),
  ]);

  let totalVerifiedDeposits = 0;
  let failedTransactions = 0;
  for (const d of txSnap.docs) {
    const x = d.data() || {};
    const st = String(x['status'] || '').toLowerCase();
    const amt = Number(x['amount'] ?? x['amountKes'] ?? 0);
    if (st === 'success' && ['workplace_activation', 'wallet_deposit', 'dva_deposit'].includes(String(x['type'] || ''))) {
      totalVerifiedDeposits += amt;
    }
    if (['failed', 'failed_verification', 'cancelled'].includes(st)) {
      failedTransactions++;
    }
  }

  let totalWithdrawals = 0;
  let pendingWithdrawals = 0;
  let successfulTransfers = 0;
  for (const d of wdSnap.docs) {
    const w = d.data() || {};
    const st = String(w['status'] || '').toLowerCase();
    const amt = Number(w['requestedAmountKes'] || 0);
    if (st === 'paid') {
      totalWithdrawals += amt;
      successfulTransfers++;
    } else if (st === 'pending_approval' || st === 'approved' || st === 'processing') {
      pendingWithdrawals++;
    }
  }

  let refundTotals = 0;
  for (const d of rfdSnap.docs) {
    const r = d.data() || {};
    if (!['failed', 'refund_failed'].includes(String(r['status'] || '').toLowerCase())) {
      refundTotals += Number(r['amount'] || 0);
    }
  }

  const assignedDvas = dvaSnap.docs.filter((d) => d.data()?.['status'] === 'assigned').length;
  const webhookFailures = whSnap.docs.filter((d) =>
    ['failed_reverify', 'processing_error', 'rejected'].includes(String(d.data()?.['status'] || ''))
  ).length;

  return {
    status: 200,
    body: {
      integration,
      persistenceConfigured: true,
      metrics: {
        totalVerifiedDeposits: Number(totalVerifiedDeposits.toFixed(2)),
        totalWithdrawals: Number(totalWithdrawals.toFixed(2)),
        pendingWithdrawals,
        successfulTransfers,
        failedTransactions,
        refundTotals: Number(refundTotals.toFixed(2)),
        assignedDvas,
        webhookFailures,
      },
      latestReconciliation: recSnap.empty ? null : recSnap.docs[0].data(),
    },
  };
}

/**
 * POST /api/payments/admin/reconcile
 * Live reconciliation comparing Paystack /transaction API against Firestore transactions.
 */
export async function handleRunReconciliation(authorizationHeader: string | undefined): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) return authRes.error!;
  const actor = authRes.actor;

  const db = getAdminDbOrNull();
  const status = getIntegrationStatus();
  if (!db || !status.readyForLiveCollections) {
    return missingConfigResponse(
      status.missingEnvVars.filter((v) => v.startsWith('PAYSTACK_SECRET_KEY') || v.startsWith('FIREBASE_')),
      'Reconciliation requires live Paystack API and Firebase Admin credentials.'
    );
  }
  if (!(await isFinanceOrAdminActor(actor, db))) {
    return { status: 403, body: { error: 'Finance or Admin permissions required.' } };
  }

  const [psRes, fsSnap] = await Promise.all([
    callPaystack<Array<{ reference: string; amount: number; currency: string; status: string }>>(
      '/transaction?perPage=100',
      { method: 'GET' }
    ),
    db.collection('transactions').limit(500).get(),
  ]);

  if (!psRes.ok || !Array.isArray(psRes.data)) {
    return { status: psRes.status || 502, body: { error: psRes.message || 'Unable to fetch Paystack transactions.' } };
  }

  const psTxs = psRes.data.map((t) => ({
    reference: String(t.reference || ''),
    amountSubunit: Number(t.amount || 0),
    currency: String(t.currency || 'KES').toUpperCase(),
    status: String(t.status || 'unknown'),
  }));
  const fsTxs = fsSnap.docs.map((d) => {
    const x = d.data() || {};
    return {
      reference: String(x['reference'] || d.id),
      amount: Number(x['amount'] ?? x['amountKes'] ?? 0),
      currency: String(x['currency'] || 'KES').toUpperCase(),
      status: String(x['status'] || 'unknown'),
    };
  });

  const report = computeReconciliationReport(psTxs, fsTxs);
  const now = new Date().toISOString();
  const recId = `rec_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const docPayload = {
    id: recId,
    gateway: 'paystack',
    checkedPaystackCount: psTxs.length,
    checkedFirestoreCount: fsTxs.length,
    matchedCount: report.matchedCount,
    unmatchedInFirestore: report.unmatchedInFirestore.slice(0, 50),
    unmatchedInPaystack: report.unmatchedInPaystack.slice(0, 50),
    amountMismatches: report.amountMismatches.slice(0, 50),
    statusMismatches: report.statusMismatches.slice(0, 50),
    runBy: actor.uid,
    runByEmail: actor.email,
    createdAt: now,
  };

  await db.collection('gatewayReconciliation').doc(recId).set(docPayload);
  await writePaymentAudit(db, {
    actorId: actor.uid,
    actorEmail: actor.email,
    action: 'reconciliation_completed',
    targetType: 'gatewayReconciliation',
    targetId: recId,
    details: `Matched: ${report.matchedCount}, Unmatched in Firestore: ${report.unmatchedInFirestore.length}, Unmatched in Paystack: ${report.unmatchedInPaystack.length}, Amount mismatches: ${report.amountMismatches.length}.`,
  });

  if (report.amountMismatches.length > 0 || report.unmatchedInFirestore.length > 0) {
    await emitAdminPaymentAlertEmailSafe(db, {
      eventType: 'admin.payment_verification_issue',
      entityId: recId,
      variables: {
        reference: recId,
        details: `Reconciliation found ${report.amountMismatches.length} amount mismatch(es) and ${report.unmatchedInFirestore.length} unmatched Paystack transaction(s).`,
      },
    });
  }

  return { status: 200, body: docPayload };
}
