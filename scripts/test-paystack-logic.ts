import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS,
  buildWebhookEventId,
  calculateWithdrawalBreakdown,
  isValidPaymentReference,
  normalizeKenyanPhone,
  validateActivationVerification,
  verifyAnyPaystackWebhookSignature,
  verifyPaystackSignature,
  verifyVersionedPaystackSignature,
} from '../server/paystackUtils.js';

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

const failed = results.filter((r) => !r.passed);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length > 0) process.exit(1);
