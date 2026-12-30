import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  DVA_REQUERY_COOLDOWN_MS,
  WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS,
  buildWebhookEventId,
  calculateWithdrawalBreakdown,
  canRequeryDva,
  computeReconciliationReport,
  detectPaystackKeyMode,
  getCountryPaymentMatrix,
  isValidPaymentReference,
  maskAccountNumber,
  normalizeKenyanPhone,
  normalizePhoneForCountry,
  validateActivationVerification,
  validateRefundEligibility,
  verifyAnyPaystackWebhookSignature,
  verifyPaystackSignature,
  verifyVersionedPaystackSignature,
} from '../server/paystackUtils.js';
import {
  DEFAULT_COMMERCIAL_SETTINGS,
  computeCommercialSettingsDiff,
  computeCommercialWithdrawalFee,
  evaluateCommercialAccess,
} from '../server/commercialUtils.js';

interface TestResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

function runTest(name: string, fn: () => void) {
  try {
    fn();
    results.push({ name, passed: true });
    console.log(`PASS: ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail: msg });
    console.error(`FAIL: ${name} -> ${msg}`);
  }
}

// 1. Successful activation verification (KSh 50 = 5000 subunit, matching ref/currency/user)
runTest('Successful KSh 50 activation verification', () => {
  const out = validateActivationVerification({
    paystackStatus: 'success',
    paystackReference: 'TP-ACT-TEST123-ABCDEF',
    paystackCurrency: 'KES',
    paystackAmountSubunit: 5000,
    paystackMetadataUserId: 'user_abc',
    expectedReference: 'TP-ACT-TEST123-ABCDEF',
    expectedCurrency: 'KES',
    expectedAmountSubunit: 5000,
    expectedUserId: 'user_abc',
    storedRecordUserId: 'user_abc',
  });
  assert.equal(out.valid, true);
});

// 2. Failed payment rejection
runTest('Failed payment status rejected', () => {
  const out = validateActivationVerification({
    paystackStatus: 'failed',
    paystackReference: 'TP-ACT-FAIL01-123456',
    paystackCurrency: 'KES',
    paystackAmountSubunit: 5000,
    expectedReference: 'TP-ACT-FAIL01-123456',
    expectedCurrency: 'KES',
    expectedAmountSubunit: 5000,
    expectedUserId: 'user_abc',
    storedRecordUserId: 'user_abc',
  });
  assert.equal(out.valid, false);
});

// 3. Cancelled/abandoned payment rejection
runTest('Cancelled/abandoned payment rejected', () => {
  const out = validateActivationVerification({
    paystackStatus: 'abandoned',
    paystackReference: 'TP-ACT-CANC01-123456',
    paystackCurrency: 'KES',
    paystackAmountSubunit: 5000,
    expectedReference: 'TP-ACT-CANC01-123456',
    expectedCurrency: 'KES',
    expectedAmountSubunit: 5000,
    expectedUserId: 'user_abc',
    storedRecordUserId: 'user_abc',
  });
  assert.equal(out.valid, false);
});

// 4. Duplicate webhook idempotency determinism
runTest('Duplicate webhook produces identical idempotency key', () => {
  const a = buildWebhookEventId('charge.success', 'TP-ACT-DUP01-123456', '999888');
  const b = buildWebhookEventId('charge.success', 'TP-ACT-DUP01-123456', '999888');
  const c = buildWebhookEventId('charge.success', 'TP-ACT-DUP02-123456', '999889');
  assert.equal(a, b);
  assert.notEqual(a, c);
});

// 5. Invalid payment reference format rejected
runTest('Invalid reference format rejected (path traversal / injection)', () => {
  assert.equal(isValidPaymentReference('../admin'), false);
  assert.equal(isValidPaymentReference('a'), false);
  assert.equal(isValidPaymentReference('TP-ACT-VALID_123'), true);
});

// 6. Incorrect amount and wrong currency rejected
runTest('Incorrect payment amount (KSh 5 instead of KSh 50) rejected', () => {
  const out = validateActivationVerification({
    paystackStatus: 'success',
    paystackReference: 'TP-ACT-AMT01-123456',
    paystackCurrency: 'KES',
    paystackAmountSubunit: 500,
    expectedReference: 'TP-ACT-AMT01-123456',
    expectedCurrency: 'KES',
    expectedAmountSubunit: 5000,
    expectedUserId: 'user_abc',
    storedRecordUserId: 'user_abc',
  });
  assert.equal(out.valid, false);
});

runTest('Wrong currency (NGN instead of KES) rejected', () => {
  const out = validateActivationVerification({
    paystackStatus: 'success',
    paystackReference: 'TP-ACT-CUR01-123456',
    paystackCurrency: 'NGN',
    paystackAmountSubunit: 5000,
    expectedReference: 'TP-ACT-CUR01-123456',
    expectedCurrency: 'KES',
    expectedAmountSubunit: 5000,
    expectedUserId: 'user_abc',
    storedRecordUserId: 'user_abc',
  });
  assert.equal(out.valid, false);
});

// 7. Cross-user hijacking (unauthorized reference verification) rejected
runTest('Cross-user reference hijacking rejected', () => {
  const out = validateActivationVerification({
    paystackStatus: 'success',
    paystackReference: 'TP-ACT-HIJACK-123456',
    paystackCurrency: 'KES',
    paystackAmountSubunit: 5000,
    paystackMetadataUserId: 'victim_uid',
    expectedReference: 'TP-ACT-HIJACK-123456',
    expectedCurrency: 'KES',
    expectedAmountSubunit: 5000,
    expectedUserId: 'attacker_uid',
    storedRecordUserId: 'victim_uid',
  });
  assert.equal(out.valid, false);
});

// 8. Webhook HMAC-SHA512 signature valid vs invalid/missing
runTest('Webhook HMAC-SHA512 signature verification accepts valid & rejects tampered', () => {
  const secret = 'test_webhook_secret_value';
  const payload = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'TP-ACT-1' } }));
  const validSig = crypto.createHmac('sha512', secret).update(payload).digest('hex');
  assert.equal(verifyPaystackSignature(payload, validSig, secret), true);
  assert.equal(verifyPaystackSignature(payload, 'deadbeef', secret), false);
  assert.equal(verifyPaystackSignature(payload, undefined, secret), false);
  const tampered = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'TP-ACT-2' } }));
  assert.equal(verifyPaystackSignature(tampered, validSig, secret), false);
});

// 9. 25% withdrawal charge calculation (KSh 1,000 -> KSh 250 charge -> KSh 750 payable)
runTest('25% withdrawal charge breakdown matches KSh 1,000 -> KSh 250 -> KSh 750', () => {
  const br = calculateWithdrawalBreakdown(1000, 25);
  assert.equal(br.requestedAmount, 1000);
  assert.equal(br.chargePercent, 25);
  assert.equal(br.chargeAmount, 250);
  assert.equal(br.payableAmount, 750);

  const zero = calculateWithdrawalBreakdown(-50, 25);
  assert.equal(zero.payableAmount, 0);
});

// 10. Kenyan phone normalization
runTest('Kenyan phone number validation and normalization', () => {
  assert.equal(normalizeKenyanPhone('0712345678'), '+254712345678');
  assert.equal(normalizeKenyanPhone('+254 712 345 678'), '+254712345678');
  assert.equal(normalizeKenyanPhone('254112345678'), '+254112345678');
  assert.equal(normalizeKenyanPhone('12345'), null);
  assert.equal(normalizeKenyanPhone('+14155551234'), null);
});

// 11. Current Paystack-Signature header (t=<unix>,v1=<hex>) valid & multi-v1 rotation
runTest('Paystack-Signature v1 format accepts valid & rotated multiple v1 signatures', () => {
  const secret = 'whsec_test_rotation_secret';
  const nowSec = 1766820000;
  // Raw body includes deliberate whitespace to confirm raw-bytes check (not re-serialized JSON)
  const rawBody = Buffer.from('{ "event" : "charge.success",  "data": { "reference": "TP-ACT-RAW1" } }');
  const expectedSig = crypto
    .createHmac('sha512', secret)
    .update(Buffer.concat([Buffer.from(`${nowSec}.`, 'utf8'), rawBody]))
    .digest('hex');

  const singleHeader = `t=${nowSec},v1=${expectedSig}`;
  const res1 = verifyVersionedPaystackSignature(rawBody, singleHeader, secret, { nowSeconds: nowSec + 10 });
  assert.equal(res1.valid, true);
  assert.equal(res1.format, 'paystack_v1');

  const multiHeader = `t=${nowSec},v1=${'0'.repeat(128)},v1=${expectedSig}`;
  const res2 = verifyAnyPaystackWebhookSignature({
    rawBody,
    paystackSignatureHeader: multiHeader,
    signingSecret: secret,
    nowSeconds: nowSec + 250,
  });
  assert.equal(res2.valid, true);

  // Re-serialized compact JSON must FAIL against original signature
  const reserialized = Buffer.from(JSON.stringify(JSON.parse(rawBody.toString('utf8'))));
  const res3 = verifyVersionedPaystackSignature(reserialized, singleHeader, secret, { nowSeconds: nowSec });
  assert.equal(res3.valid, false);
});

// 12. Timestamp replay protection (300s tolerance)
runTest('Paystack-Signature rejects expired and future timestamps beyond 300 seconds', () => {
  const secret = 'whsec_test_timestamp_secret';
  const nowSec = 1766820000;
  const rawBody = Buffer.from('{"event":"ping"}');
  const makeHeader = (t: number) => {
    const sig = crypto
      .createHmac('sha512', secret)
      .update(Buffer.concat([Buffer.from(`${t}.`, 'utf8'), rawBody]))
      .digest('hex');
    return `t=${t},v1=${sig}`;
  };

  assert.equal(WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS, 300);
  const expired = verifyVersionedPaystackSignature(rawBody, makeHeader(nowSec - 301), secret, { nowSeconds: nowSec });
  assert.equal(expired.valid, false);

  const future = verifyVersionedPaystackSignature(rawBody, makeHeader(nowSec + 301), secret, { nowSeconds: nowSec });
  assert.equal(future.valid, false);

  const boundary = verifyVersionedPaystackSignature(rawBody, makeHeader(nowSec - 300), secret, { nowSeconds: nowSec });
  assert.equal(boundary.valid, true);
});

// 13. Missing signature header rejected & legacy header supported as fallback
runTest('Missing Paystack-Signature rejected; legacy x-paystack-signature accepted when valid', () => {
  const secret = 'whsec_test_fallback_secret';
  const rawBody = Buffer.from('{"event":"charge.success","data":{"reference":"TP-ACT-LEG1"}}');
  const missing = verifyAnyPaystackWebhookSignature({ rawBody, signingSecret: secret });
  assert.equal(missing.valid, false);

  const legacySig = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  const legacyOk = verifyAnyPaystackWebhookSignature({
    rawBody,
    legacySignatureHeader: legacySig,
    signingSecret: secret,
  });
  assert.equal(legacyOk.valid, true);
  assert.equal(legacyOk.format, 'legacy_x_paystack');
});

// 14. All 8 required events produce unique deterministic idempotency keys
runTest('All 8 Paystack event types produce distinct deterministic idempotency keys', () => {
  const events = [
    'charge.success',
    'transfer.success',
    'transfer.failed',
    'transfer.reversed',
    'refund.processed',
    'refund.failed',
    'charge.dispute.create',
    'charge.dispute.resolve',
  ];
  const ids = events.map((ev) => buildWebhookEventId(ev, 'TP-REF-12345', 'ext-1'));
  assert.equal(new Set(ids).size, events.length);
  for (let i = 0; i < events.length; i++) {
    assert.equal(buildWebhookEventId(events[i], 'TP-REF-12345', 'ext-1'), ids[i]);
  }
});

// 15. Paystack key mode detection & account masking
runTest('Paystack key mode detection distinguishes live/test/unconfigured and masks account numbers', () => {
  assert.equal(detectPaystackKeyMode('sk_live_abc', undefined), 'live');
  assert.equal(detectPaystackKeyMode('sk_test_abc', undefined), 'test');
  assert.equal(detectPaystackKeyMode(undefined, 'pk_test_xyz'), 'test');
  assert.equal(detectPaystackKeyMode(undefined, undefined), 'unconfigured');
  assert.equal(maskAccountNumber('0123456789'), '******6789');
  assert.equal(maskAccountNumber('1234'), '****');
});

// 16. Country/channel matrix: Kenya MUST NOT offer Nigerian DVA
runTest('Country payment matrix disables DVA for Kenya and gates NG DVA behind flag', () => {
  const ke = getCountryPaymentMatrix('KE', { paystackReady: true, airtelEnabled: false, dvaEnabled: true });
  assert.equal(ke.currency, 'KES');
  assert.equal(ke.dvaEligible, false);
  const keDva = ke.channels.find((c) => c.id === 'dedicated_virtual_account');
  assert.equal(keDva?.available, false);
  const keAirtel = ke.channels.find((c) => c.id === 'airtel_money');
  assert.equal(keAirtel?.available, false);
  const keMpesa = ke.channels.find((c) => c.id === 'mpesa_stk');
  assert.equal(keMpesa?.available, true);

  const ngOff = getCountryPaymentMatrix('NG', { paystackReady: true, airtelEnabled: false, dvaEnabled: false });
  assert.equal(ngOff.dvaEligible, true);
  assert.equal(ngOff.channels.find((c) => c.id === 'dedicated_virtual_account')?.available, false);

  const ngOn = getCountryPaymentMatrix('NG', { paystackReady: true, airtelEnabled: false, dvaEnabled: true });
  assert.equal(ngOn.channels.find((c) => c.id === 'dedicated_virtual_account')?.available, true);
});

// 17. Phone normalization for KE, NG, GH
runTest('Country-aware phone normalization handles KE, NG, and GH formats', () => {
  assert.equal(normalizePhoneForCountry('0712345678', 'KE'), '+254712345678');
  assert.equal(normalizePhoneForCountry('08031234567', 'NG'), '+2348031234567');
  assert.equal(normalizePhoneForCountry('0241234567', 'GH'), '+233241234567');
  assert.equal(normalizePhoneForCountry('bad', 'NG'), null);
});

// 18. DVA 10-minute requery cooldown
runTest('DVA requery enforces 10-minute Paystack cooldown window', () => {
  const now = Date.parse('2026-12-30T10:00:00.000Z');
  assert.equal(DVA_REQUERY_COOLDOWN_MS, 600_000);
  assert.equal(canRequeryDva(undefined, now).allowed, true);
  const tooSoon = canRequeryDva('2026-12-30T09:55:00.000Z', now);
  assert.equal(tooSoon.allowed, false);
  assert.equal(tooSoon.waitSeconds, 300);
  assert.equal(canRequeryDva('2026-12-30T09:49:59.000Z', now).allowed, true);
});

// 19. Refund eligibility & over-refund blocking
runTest('Refund validation supports full/partial refunds and blocks over-refund or failed tx', () => {
  const full = validateRefundEligibility({ transactionStatus: 'success', originalAmount: 500, alreadyRefundedAmount: 0 });
  assert.equal(full.valid, true);
  assert.equal(full.amount, 500);
  assert.equal(full.isPartial, false);

  const partial = validateRefundEligibility({
    transactionStatus: 'success',
    originalAmount: 500,
    alreadyRefundedAmount: 200,
    requestedRefundAmount: 150,
  });
  assert.equal(partial.valid, true);
  assert.equal(partial.amount, 150);
  assert.equal(partial.isPartial, true);

  const over = validateRefundEligibility({
    transactionStatus: 'success',
    originalAmount: 500,
    alreadyRefundedAmount: 400,
    requestedRefundAmount: 200,
  });
  assert.equal(over.valid, false);

  const failedTx = validateRefundEligibility({ transactionStatus: 'failed', originalAmount: 500, alreadyRefundedAmount: 0 });
  assert.equal(failedTx.valid, false);
});

// 20. Reconciliation report detects matches, missing records, amount and status mismatches
runTest('Reconciliation report detects unmatched records and amount/status mismatches', () => {
  const rep = computeReconciliationReport(
    [
      { reference: 'REF-MATCH', amountSubunit: 10000, currency: 'KES', status: 'success' },
      { reference: 'REF-ONLY-PS', amountSubunit: 5000, currency: 'KES', status: 'success' },
      { reference: 'REF-AMT', amountSubunit: 12000, currency: 'KES', status: 'success' },
      { reference: 'REF-STAT', amountSubunit: 7000, currency: 'KES', status: 'success' },
    ],
    [
      { reference: 'REF-MATCH', amount: 100, currency: 'KES', status: 'success' },
      { reference: 'REF-ONLY-FS', amount: 80, currency: 'KES', status: 'success' },
      { reference: 'REF-AMT', amount: 100, currency: 'KES', status: 'success' },
      { reference: 'REF-STAT', amount: 70, currency: 'KES', status: 'pending' },
    ]
  );
  assert.equal(rep.matchedCount, 1);
  assert.equal(rep.unmatchedInFirestore.length, 1);
  assert.equal(rep.unmatchedInPaystack.length, 1);
  assert.equal(rep.amountMismatches.length, 1);
  assert.equal(rep.statusMismatches.length, 1);
});

// 21. Commercial Control withdrawal fees: 25% default, 0% waiver ignores minFee, fixed, combined, currency override
runTest('Commercial Control computes 25% default, exact 0% waiver, fixed, combined, and currency overrides', () => {
  const def = computeCommercialWithdrawalFee(1000, 'KES', DEFAULT_COMMERCIAL_SETTINGS);
  assert.equal(def.appliedFee, 250);
  assert.equal(def.payableAmount, 750);
  assert.equal(def.isZeroFee, false);

  const waived = computeCommercialWithdrawalFee(1000, 'KES', {
    ...DEFAULT_COMMERCIAL_SETTINGS,
    withdrawalFeeType: 'percentage',
    withdrawalPercentageFee: 0,
    withdrawalMinFee: 50,
  });
  assert.equal(waived.appliedFee, 0);
  assert.equal(waived.payableAmount, 1000);
  assert.equal(waived.isZeroFee, true);

  const combined = computeCommercialWithdrawalFee(1000, 'KES', {
    ...DEFAULT_COMMERCIAL_SETTINGS,
    withdrawalFeeType: 'combined',
    withdrawalPercentageFee: 10,
    withdrawalFixedFee: 25,
    withdrawalMinFee: 0,
    withdrawalMaxFee: 0,
  });
  assert.equal(combined.appliedFee, 125);
  assert.equal(combined.payableAmount, 875);

  const ngOverride = computeCommercialWithdrawalFee(10000, 'NGN', {
    ...DEFAULT_COMMERCIAL_SETTINGS,
    currencyFees: {
      NGN: { feeType: 'percentage', percentageFee: 5, fixedFee: 0, minFee: 0, maxFee: 300, minWithdrawal: 500, maxWithdrawal: 500000 },
    },
  });
  assert.equal(ngOverride.appliedFee, 300);
  assert.equal(ngOverride.payableAmount, 9700);
});

// 22. Commercial Control audit diff skips metadata timestamps
runTest('Commercial settings diff tracks changed fields and ignores updatedAt/updatedBy', () => {
  const diff = computeCommercialSettingsDiff(
    { ...DEFAULT_COMMERCIAL_SETTINGS, updatedAt: 't1', updatedBy: 'a' },
    { ...DEFAULT_COMMERCIAL_SETTINGS, withdrawalPercentageFee: 0, activationFeeKes: 0, updatedAt: 't2', updatedBy: 'b' }
  );
  assert.equal(diff.length, 2);
  assert.equal(diff.some((d) => d.field === 'withdrawalPercentageFee' && d.previousValue === 25 && d.newValue === 0), true);
  assert.equal(diff.some((d) => d.field === 'activationFeeKes' && d.previousValue === 50 && d.newValue === 0), true);
});

// 23. Commercial Control access enforcement (registration, activation, premium, free grants)
runTest('Commercial access evaluator enforces closed/invite-only registration, paid activation, and free grants', () => {
  const closed = evaluateCommercialAccess({
    settings: { ...DEFAULT_COMMERCIAL_SETTINGS, registrationStatus: 'closed' },
    action: 'register',
  });
  assert.equal(closed.allowed, false);

  const inviteNoToken = evaluateCommercialAccess({
    settings: { ...DEFAULT_COMMERCIAL_SETTINGS, registrationStatus: 'invitation_only' },
    action: 'register',
    hasInvitation: false,
  });
  assert.equal(inviteNoToken.allowed, false);

  const paidWall = evaluateCommercialAccess({
    settings: { ...DEFAULT_COMMERCIAL_SETTINGS, registrationMode: 'paid', activationFeeKes: 50 },
    action: 'enter_workspace',
    workplaceActivated: false,
  });
  assert.equal(paidWall.allowed, false);
  assert.equal(paidWall.paymentRequired, true);
  assert.equal(paidWall.chargeType, 'activation');
  assert.equal(paidWall.amountDue, 50);

  const freeGrant = evaluateCommercialAccess({
    settings: { ...DEFAULT_COMMERCIAL_SETTINGS, registrationMode: 'paid', activationFeeKes: 50 },
    action: 'enter_workspace',
    workplaceActivated: false,
    hasFreeRegistrationGrant: true,
  });
  assert.equal(freeGrant.allowed, true);
  assert.equal(freeGrant.paymentRequired, false);

  const premWall = evaluateCommercialAccess({
    settings: {
      ...DEFAULT_COMMERCIAL_SETTINGS,
      premiumEnabled: true,
      premiumIsFree: false,
      premiumPriceKes: 300,
      enforcementStage: 'before_posting_tasks',
    },
    action: 'post_task',
    hasActivePremium: false,
  });
  assert.equal(premWall.allowed, false);
  assert.equal(premWall.chargeType, 'premium');
  assert.equal(premWall.amountDue, 300);

  const expiredPromo = evaluateCommercialAccess({
    settings: {
      ...DEFAULT_COMMERCIAL_SETTINGS,
      premiumEnabled: true,
      premiumIsFree: false,
      globalFreePremium: true,
      globalFreePremiumExpiresAt: '2026-01-01T00:00:00.000Z',
    },
    action: 'access_premium',
    nowMs: Date.parse('2026-12-30T00:00:00.000Z'),
  });
  assert.equal(expiredPromo.allowed, false);
});

const failed = results.filter((r) => !r.passed);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length > 0) process.exit(1);
