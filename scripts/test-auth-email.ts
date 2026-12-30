import assert from 'node:assert/strict';
import {
  DEFAULT_VERCEL_APP_BASE_URL,
  buildPasswordResetActionSettings,
  buildVerificationActionSettings,
  getAuthActionUrl,
  getCooldownRemainingSeconds,
  getHostnameFromUrl,
  isTemporaryPreviewOrigin,
  mapFirebaseActionError,
  resolveAppOrigin,
  validateNewPassword,
} from '../src/lib/authEmailUtils';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('isTemporaryPreviewOrigin flags AI Studio preview and localhost hosts', () => {
  assert.equal(
    isTemporaryPreviewOrigin('https://ais-dev-3kgwurykhr7yoobvislees-647956782565.europe-west1.run.app'),
    true
  );
  assert.equal(
    isTemporaryPreviewOrigin('https://ais-pre-3kgwurykhr7yoobvislees-647956782565.europe-west1.run.app'),
    true
  );
  assert.equal(isTemporaryPreviewOrigin('http://localhost:3000'), true);
  assert.equal(isTemporaryPreviewOrigin('https://taskpaycom.vercel.app'), false);
});

test('resolveAppOrigin uses APP_BASE_URL, ignores temporary previews, and defaults to Vercel URL', () => {
  assert.equal(
    resolveAppOrigin('https://taskpaycom.vercel.app/', 'https://ais-dev-example.run.app'),
    'https://taskpaycom.vercel.app'
  );
  assert.equal(
    resolveAppOrigin('', 'https://ais-pre-example.run.app'),
    DEFAULT_VERCEL_APP_BASE_URL
  );
  assert.equal(
    resolveAppOrigin('https://ais-dev-example.run.app', 'http://localhost:3000'),
    DEFAULT_VERCEL_APP_BASE_URL
  );
  assert.equal(
    resolveAppOrigin('javascript:alert(1)', 'https://taskpaycom.vercel.app/'),
    'https://taskpaycom.vercel.app'
  );
});

test('getAuthActionUrl and action settings return to existing Vercel production URL', () => {
  assert.equal(
    getAuthActionUrl('/verify-email', 'https://taskpaycom.vercel.app', ''),
    'https://taskpaycom.vercel.app/verify-email'
  );
  const verify = buildVerificationActionSettings('', 'https://ais-dev-example.run.app');
  assert.equal(verify.url, 'https://taskpaycom.vercel.app/verify-email');
  assert.equal(verify.handleCodeInApp, true);

  const reset = buildPasswordResetActionSettings('', 'https://ais-dev-example.run.app');
  assert.equal(reset.url, 'https://taskpaycom.vercel.app/login');
  assert.equal(reset.handleCodeInApp, false);

  assert.equal(getHostnameFromUrl(verify.url), 'taskpaycom.vercel.app');
});

test('getCooldownRemainingSeconds enforces 60s rate limit accurately', () => {
  const now = 1_000_000;
  assert.equal(getCooldownRemainingSeconds(null, 60_000, now), 0);
  assert.equal(getCooldownRemainingSeconds(now - 10_000, 60_000, now), 50);
  assert.equal(getCooldownRemainingSeconds(now - 60_000, 60_000, now), 0);
  assert.equal(getCooldownRemainingSeconds(now - 90_000, 60_000, now), 0);
});

test('validateNewPassword enforces minimum length, complexity, and match', () => {
  assert.equal(validateNewPassword('short1', 'short1').valid, false);
  assert.equal(validateNewPassword('allletters', 'allletters').valid, false);
  assert.equal(validateNewPassword('12345678', '12345678').valid, false);
  assert.equal(validateNewPassword('StrongPass1', 'Different1').valid, false);
  assert.equal(validateNewPassword('StrongPass1', 'StrongPass1').valid, true);
});

test('mapFirebaseActionError handles expired, invalid, and unauthorized hostname clearly', () => {
  assert.ok(mapFirebaseActionError({ code: 'auth/expired-action-code' }).includes('expired'));
  assert.ok(mapFirebaseActionError({ code: 'auth/invalid-action-code' }).includes('already been used'));
  const unauthMsg = mapFirebaseActionError({ code: 'auth/unauthorized-continue-uri' });
  assert.ok(unauthMsg.includes('taskpaycom.vercel.app'));
  assert.ok(unauthMsg.includes('Authorized domains'));
});

console.log(`\nALL ${passed}/${passed} AUTH EMAIL UNIT TESTS PASSED.`);
