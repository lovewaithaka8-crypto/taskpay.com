import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  computeNextRetryIso,
  computeRetryDelayMinutes,
  escapeHtml,
  makeEmailEventId,
  mapResendWebhookEventToStatus,
  sanitizeEmailAddress,
  sanitizeEmailUrl,
  sanitizeHeaderText,
  verifyResendWebhookSignature,
} from '../server/emailUtils.js';
import {
  EMAIL_CATEGORY_LABELS,
  EMAIL_EVENT_CATALOG,
  type EmailCategory,
  getEventDefinition,
  isMandatoryEventType,
  renderEmailTemplate,
} from '../server/emailTemplates.js';
import { enqueueAndSendEmail } from '../server/emailCore.js';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(err instanceof Error ? err.stack || err.message : err);
  }
}

function signSvix(secret: string, msgId: string, ts: number, rawBody: Buffer): string {
  const key = secret.startsWith('whsec_')
    ? Buffer.from(secret.slice('whsec_'.length), 'base64')
    : Buffer.from(secret, 'utf8');
  const content = Buffer.concat([Buffer.from(`${msgId}.${ts}.`, 'utf8'), rawBody]);
  return crypto.createHmac('sha256', key).update(content).digest('base64');
}

async function run() {
  // 1. HTML escaping prevents XSS & attribute injection in rendered templates
  await test('escapeHtml blocks script tags, quotes, and attribute injection in renderEmailTemplate', () => {
    assert.equal(escapeHtml(`<script>alert("x")</script>`), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    assert.equal(escapeHtml(`O'Brien & Co`), 'O&#39;Brien &amp; Co');

    const rendered = renderEmailTemplate({
      eventType: 'task.posted_by_client',
      recipientName: `<img src=x onerror="alert(1)">`,
      appBaseUrl: 'https://taskpaycom.vercel.app',
      statusLabel: `<b>"Injected"</b>`,
      variables: {
        taskTitle: `<script>window.pwn=1</script>`,
        amount: `KSh 500`,
      },
      metadata: [{ label: `<b>Role</b>`, value: `'admin" onmouseover=alert(1)` }],
    });

    assert.ok(!rendered.html.includes('<script>'), 'raw <script> must not appear in HTML');
    assert.ok(!rendered.html.includes('<img src=x onerror='), 'raw onerror <img> must not appear in HTML');
    assert.ok(!rendered.html.includes('<b>Role</b>'), 'raw metadata HTML must not appear in HTML');
    assert.ok(rendered.html.includes('&lt;script&gt;window.pwn=1&lt;/script&gt;'), 'escaped script should appear');
    assert.ok(rendered.html.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'), 'escaped recipient should appear');
    assert.ok(rendered.text.length > 0, 'plain text fallback must be non-empty');
  });

  // 2. URL sanitization blocks dangerous schemes
  await test('sanitizeEmailUrl rejects javascript: and data: URLs while preserving https://', () => {
    const fallback = 'https://taskpaycom.vercel.app';
    assert.equal(sanitizeEmailUrl('javascript:alert(1)', fallback), fallback);
    assert.equal(sanitizeEmailUrl('JAVASCRIPT:void(0)', fallback), fallback);
    assert.equal(sanitizeEmailUrl('data:text/html,<script>alert(1)</script>', fallback), fallback);
    assert.equal(sanitizeEmailUrl('ftp://example.com/file', fallback), fallback);
    assert.equal(sanitizeEmailUrl('https://taskpaycom.vercel.app/dashboard/tasks', fallback), 'https://taskpaycom.vercel.app/dashboard/tasks');
    assert.equal(sanitizeEmailUrl('http://localhost:3000/test', fallback), 'http://localhost:3000/test');
  });

  // 3. Header injection prevention
  await test('sanitizeEmailAddress and sanitizeHeaderText block CR/LF injection', () => {
    assert.equal(sanitizeEmailAddress("user@example.com\r\nBcc:evil@example.com"), '');
    assert.equal(sanitizeEmailAddress("User@Example.com"), 'user@example.com');
    assert.equal(sanitizeEmailAddress("not-an-email"), '');
    assert.equal(sanitizeHeaderText("Hello\r\nBcc: attacker@evil.com\nNext"), 'Hello Bcc: attacker@evil.com Next');
    assert.ok(!sanitizeHeaderText("Line1\r\nLine2").includes('\r'));
    assert.ok(!sanitizeHeaderText("Line1\r\nLine2").includes('\n'));
  });

  // 4. Deterministic Firestore-safe idempotency keys
  await test('makeEmailEventId is deterministic, Firestore-safe, and differentiates recipients/discriminators', () => {
    const a1 = makeEmailEventId({
      eventType: 'payment.activation_successful',
      entityId: 'pay_123',
      recipientEmail: 'Alice@Example.com',
      discriminator: 'v1',
    });
    const a2 = makeEmailEventId({
      eventType: 'payment.activation_successful',
      entityId: 'pay_123',
      recipientEmail: 'alice@example.com',
      discriminator: 'v1',
    });
    const diffRecipient = makeEmailEventId({
      eventType: 'payment.activation_successful',
      entityId: 'pay_123',
      recipientEmail: 'bob@example.com',
      discriminator: 'v1',
    });
    const diffDisc = makeEmailEventId({
      eventType: 'payment.activation_successful',
      entityId: 'pay_123',
      recipientEmail: 'alice@example.com',
      discriminator: 'v2',
    });

    const idPattern = /^[a-zA-Z0-9_-]{1,128}$/;
    assert.equal(a1, a2);
    assert.notEqual(a1, diffRecipient);
    assert.notEqual(a1, diffDisc);
    assert.match(a1, idPattern);
    assert.match(diffRecipient, idPattern);
    assert.match(diffDisc, idPattern);
  });

  // 5. Catalog completeness (6 categories, 73 events) and mandatory flags
  await test('EMAIL_EVENT_CATALOG covers 6 categories (73 events) with mandatory events locked true', () => {
    assert.equal(EMAIL_EVENT_CATALOG.length, 73, `Expected 73 events, got ${EMAIL_EVENT_CATALOG.length}`);
    const counts: Record<EmailCategory, number> = {
      task: 0,
      submission: 0,
      payment: 0,
      account: 0,
      client: 0,
      admin: 0,
    };
    const seen = new Set<string>();
    for (const def of EMAIL_EVENT_CATALOG) {
      assert.ok(!seen.has(def.eventType), `Duplicate eventType: ${def.eventType}`);
      seen.add(def.eventType);
      counts[def.category]++;
      assert.ok(EMAIL_CATEGORY_LABELS[def.category], `Missing category label for ${def.category}`);
      assert.ok(getEventDefinition(def.eventType), `Missing lookup for ${def.eventType}`);
    }
    assert.deepEqual(counts, {
      task: 14,
      submission: 9,
      payment: 16,
      account: 14,
      client: 8,
      admin: 12,
    });

    assert.equal(isMandatoryEventType('payment.activation_successful'), true);
    assert.equal(isMandatoryEventType('payment.withdrawal_completed'), true);
    assert.equal(isMandatoryEventType('account.suspended'), true);
    assert.equal(isMandatoryEventType('account.approved'), true);
    assert.equal(isMandatoryEventType('account.rejected'), true);
    assert.equal(isMandatoryEventType('account.new_login_detected'), true);
    assert.equal(isMandatoryEventType('admin.withdrawal_awaiting_approval'), true);
    assert.equal(isMandatoryEventType('admin.failed_email_delivery'), true);
  });

  // 6. Exponential backoff schedule
  await test('computeRetryDelayMinutes and computeNextRetryIso follow controlled exponential backoff [1, 5, 15, 60, 180]', () => {
    assert.deepEqual(
      [1, 2, 3, 4, 5, 6].map((n) => computeRetryDelayMinutes(n, 1)),
      [1, 5, 15, 60, 180, 180]
    );
    assert.deepEqual(
      [1, 2, 3, 4, 5].map((n) => computeRetryDelayMinutes(n, 2)),
      [2, 10, 30, 120, 360]
    );
    const nowMs = Date.UTC(2026, 11, 27, 12, 0, 0);
    assert.equal(computeNextRetryIso(2, 1, nowMs), new Date(nowMs + 5 * 60_000).toISOString());
  });

  // 7. Resend / Svix HMAC-SHA256 webhook verification
  await test('verifyResendWebhookSignature validates authentic whsec_ & rotated signatures and rejects tampering/replay', () => {
    const rawKey = crypto.randomBytes(24).toString('base64');
    const secret = `whsec_${rawKey}`;
    const msgId = 'msg_test_01';
    const nowSec = 1_760_000_000;
    const rawBody = Buffer.from(JSON.stringify({ type: 'email.delivered', data: { email_id: 're_123' } }), 'utf8');
    const validSig = signSvix(secret, msgId, nowSec, rawBody);

    // Valid single signature
    assert.equal(
      verifyResendWebhookSignature({
        rawBody,
        svixId: msgId,
        svixTimestamp: String(nowSec),
        svixSignature: `v1,${validSig}`,
        secret,
        nowSeconds: nowSec + 10,
      }).valid,
      true
    );

    // Valid rotated header with stale signature first
    assert.equal(
      verifyResendWebhookSignature({
        rawBody,
        svixId: msgId,
        svixTimestamp: String(nowSec),
        svixSignature: `v1,staleSignature== v1,${validSig}`,
        secret,
        nowSeconds: nowSec + 10,
      }).valid,
      true
    );

    // Tampered body rejected
    const tamperedBody = Buffer.from(JSON.stringify({ type: 'email.delivered', data: { email_id: 're_999' } }), 'utf8');
    assert.equal(
      verifyResendWebhookSignature({
        rawBody: tamperedBody,
        svixId: msgId,
        svixTimestamp: String(nowSec),
        svixSignature: `v1,${validSig}`,
        secret,
        nowSeconds: nowSec + 10,
      }).valid,
      false
    );

    // Expired timestamp (>300s) rejected
    assert.equal(
      verifyResendWebhookSignature({
        rawBody,
        svixId: msgId,
        svixTimestamp: String(nowSec - 301),
        svixSignature: `v1,${validSig}`,
        secret,
        nowSeconds: nowSec,
      }).valid,
      false
    );

    // Missing headers rejected
    assert.equal(
      verifyResendWebhookSignature({
        rawBody,
        svixId: '',
        svixTimestamp: String(nowSec),
        svixSignature: `v1,${validSig}`,
        secret,
        nowSeconds: nowSec,
      }).valid,
      false
    );

    // Wrong secret rejected
    assert.equal(
      verifyResendWebhookSignature({
        rawBody,
        svixId: msgId,
        svixTimestamp: String(nowSec),
        svixSignature: `v1,${validSig}`,
        secret: `whsec_${crypto.randomBytes(24).toString('base64')}`,
        nowSeconds: nowSec,
      }).valid,
      false
    );
  });

  // 8. Resend webhook event status mapping
  await test('mapResendWebhookEventToStatus maps webhook events to truthful statuses', () => {
    assert.equal(mapResendWebhookEventToStatus('email.sent'), 'sent_to_provider');
    assert.equal(mapResendWebhookEventToStatus('email.delivered'), 'delivered');
    assert.equal(mapResendWebhookEventToStatus('email.bounced'), 'bounced');
    assert.equal(mapResendWebhookEventToStatus('email.complained'), 'bounced');
    assert.equal(mapResendWebhookEventToStatus('email.delivery_delayed'), 'retry_scheduled');
    assert.equal(mapResendWebhookEventToStatus('email.opened'), null);
  });

  // 9. Honest failure when RESEND_API_KEY is absent (never fakes success)
  await test('enqueueAndSendEmail returns honest failed status when RESEND_API_KEY is not set', async () => {
    const prevKey = process.env['RESEND_API_KEY'];
    const prevFrom = process.env['RESEND_FROM_EMAIL'];
    delete process.env['RESEND_API_KEY'];
    delete process.env['RESEND_FROM_EMAIL'];
    try {
      const res = await enqueueAndSendEmail(
        {
          eventType: 'account.registered',
          entityId: 'test_user_1',
          recipientEmail: 'verify@example.com',
          recipientName: 'Verify User',
          skipAdminFailureAlert: true,
        },
        null
      );
      assert.equal(res.status, 'failed');
      assert.equal(res.providerMessageId, undefined);
      assert.ok(res.error && res.error.includes('RESEND_API_KEY'), `Expected missing API key error, got: ${res.error}`);
    } finally {
      if (prevKey !== undefined) process.env['RESEND_API_KEY'] = prevKey;
      if (prevFrom !== undefined) process.env['RESEND_FROM_EMAIL'] = prevFrom;
    }
  });

  console.log(`\nEmail Engine Tests Complete: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run();
