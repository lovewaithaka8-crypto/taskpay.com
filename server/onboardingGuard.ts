import type { Firestore } from 'firebase-admin/firestore';
import { getAdminDbOrNull } from './firebaseAdmin.js';
import {
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  type HttpResult,
  type VerifiedActor,
  requireFirebaseAuth,
} from './paystackCore.js';

const DEFAULT_REQUIRED_PROFILE_FIELDS = ['fullName', 'phone', 'country', 'accountType'];
const DEFAULT_REQUIRED_POLICY_SLUGS = [
  'terms-and-conditions',
  'privacy-policy',
  'payment-policy',
];
const BLOCKED_ACCOUNT_STATUSES = new Set([
  'suspended',
  'restricted',
  'rejected',
  'deactivated',
]);
const ACTIVE_STAFF_ROLES = new Set([
  'super_admin',
  'admin',
  'assignment_manager',
  'assignment_reviewer',
  'video_campaign_manager',
  'video_reviewer',
  'finance_officer',
  'support_agent',
  'verification_officer',
  'compliance_officer',
]);

export interface ServerOnboardingReport {
  uid: string;
  email: string;
  isStaff: boolean;
  adminDbVerified: boolean;
  onboardingEnabled: boolean;
  emailVerified: boolean;
  emailVerificationRequired: boolean;
  accountStatus: string;
  accountStatusOk: boolean;
  profileComplete: boolean;
  missingProfileFields: string[];
  policiesComplete: boolean;
  requiredPolicySlugs: string[];
  missingPolicySlugs: string[];
  manualApprovalRequired: boolean;
  approvalComplete: boolean;
  canAccessWorkplace: boolean;
}

interface OnboardingGuardAllowed {
  allowed: true;
  report: ServerOnboardingReport;
}

interface OnboardingGuardDenied {
  allowed: false;
  status: number;
  body: Record<string, unknown>;
}

export type OnboardingGuardResult = OnboardingGuardAllowed | OnboardingGuardDenied;

function isFieldPresent(field: string, userDoc: Record<string, unknown>, studentDoc: Record<string, unknown>): boolean {
  switch (field) {
    case 'fullName': {
      const val = String(userDoc['fullName'] || studentDoc['fullName'] || '').trim();
      return val.length >= 2;
    }
    case 'phone': {
      const val = String(userDoc['phone'] || studentDoc['phone'] || '').trim();
      return val.length >= 6;
    }
    case 'country': {
      const val = String(userDoc['country'] || studentDoc['country'] || '').trim();
      return val.length >= 2;
    }
    case 'accountType': {
      const val = String(userDoc['accountType'] || userDoc['role'] || '').trim();
      return ['student', 'client', 'worker', 'agent'].includes(val);
    }
    default:
      return true;
  }
}

async function isActiveStaffMember(db: Firestore, actor: VerifiedActor): Promise<boolean> {
  if (
    actor.emailVerified &&
    actor.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  if (!actor.emailVerified) return false;
  try {
    const snap = await db.collection('staffProfiles').doc(actor.uid).get();
    if (!snap.exists) return false;
    const data = snap.data() || {};
    return data['active'] === true && ACTIVE_STAFF_ROLES.has(String(data['role'] || ''));
  } catch {
    return false;
  }
}

/**
 * Evaluates and enforces mandatory client onboarding compliance on the backend.
 * Always enforces Firebase Auth emailVerified even when Admin Firestore credentials are absent.
 */
export async function checkClientOnboardingAccess(
  actor: VerifiedActor,
  db: Firestore | null
): Promise<OnboardingGuardResult> {
  // Always enforce cryptographic Firebase ID token email verification
  if (!actor.emailVerified) {
    return {
      allowed: false,
      status: 403,
      body: {
        error: 'Please verify your email address before accessing workplace features.',
        code: 'EMAIL_VERIFICATION_REQUIRED',
      },
    };
  }

  // Bootstrap super admin bypass
  if (actor.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) {
    return {
      allowed: true,
      report: {
        uid: actor.uid,
        email: actor.email,
        isStaff: true,
        adminDbVerified: Boolean(db),
        onboardingEnabled: true,
        emailVerified: true,
        emailVerificationRequired: true,
        accountStatus: 'active',
        accountStatusOk: true,
        profileComplete: true,
        missingProfileFields: [],
        policiesComplete: true,
        requiredPolicySlugs: [],
        missingPolicySlugs: [],
        manualApprovalRequired: false,
        approvalComplete: true,
        canAccessWorkplace: true,
      },
    };
  }

  if (!db) {
    // Without Admin Firestore credentials, we still enforced verified Firebase Auth email above.
    return {
      allowed: true,
      report: {
        uid: actor.uid,
        email: actor.email,
        isStaff: false,
        adminDbVerified: false,
        onboardingEnabled: true,
        emailVerified: true,
        emailVerificationRequired: true,
        accountStatus: 'unknown',
        accountStatusOk: true,
        profileComplete: true,
        missingProfileFields: [],
        policiesComplete: true,
        requiredPolicySlugs: [...DEFAULT_REQUIRED_POLICY_SLUGS],
        missingPolicySlugs: [],
        manualApprovalRequired: false,
        approvalComplete: true,
        canAccessWorkplace: true,
      },
    };
  }

  // Active verified staff bypass client onboarding
  if (await isActiveStaffMember(db, actor)) {
    return {
      allowed: true,
      report: {
        uid: actor.uid,
        email: actor.email,
        isStaff: true,
        adminDbVerified: true,
        onboardingEnabled: true,
        emailVerified: true,
        emailVerificationRequired: true,
        accountStatus: 'active',
        accountStatusOk: true,
        profileComplete: true,
        missingProfileFields: [],
        policiesComplete: true,
        requiredPolicySlugs: [],
        missingPolicySlugs: [],
        manualApprovalRequired: false,
        approvalComplete: true,
        canAccessWorkplace: true,
      },
    };
  }

  const [onboardingSnap, publicSnap, userSnap, studentSnap, acceptancesSnap] = await Promise.all([
    db.collection('platformSettings').doc('onboarding').get(),
    db.collection('platformSettings').doc('public').get(),
    db.collection('users').doc(actor.uid).get(),
    db.collection('studentProfiles').doc(actor.uid).get(),
    db.collection('policyAcceptances').where('userId', '==', actor.uid).get(),
  ]);

  const obData = onboardingSnap.exists ? onboardingSnap.data() || {} : {};
  const publicData = publicSnap.exists ? publicSnap.data() || {} : {};
  const userDoc = userSnap.exists ? userSnap.data() || {} : {};
  const studentDoc = studentSnap.exists ? studentSnap.data() || {} : {};

  const onboardingEnabled = typeof obData['enabled'] === 'boolean' ? obData['enabled'] : true;
  const emailVerificationRequired =
    typeof obData['requireEmailVerification'] === 'boolean'
      ? obData['requireEmailVerification']
      : true;
  const enforcePolicyUpdates =
    typeof obData['enforcePolicyUpdates'] === 'boolean'
      ? obData['enforcePolicyUpdates']
      : true;
  const manualApprovalRequired = Boolean(
    obData['requireManualApproval'] === true || publicData['manualApprovalRequired'] === true
  );

  const requiredProfileFields = Array.isArray(obData['requiredProfileFields'])
    ? obData['requiredProfileFields'].map((f) => String(f)).filter(Boolean)
    : DEFAULT_REQUIRED_PROFILE_FIELDS;

  const configuredPolicySlugs = Array.isArray(obData['requiredPolicySlugs'])
    ? obData['requiredPolicySlugs'].map((s) => String(s).trim()).filter(Boolean)
    : DEFAULT_REQUIRED_POLICY_SLUGS;

  // Account status is always enforced regardless of onboarding toggle
  const accountStatus = String(userDoc['accountStatus'] || 'pending_approval');
  const accountStatusOk = !BLOCKED_ACCOUNT_STATUSES.has(accountStatus);

  if (!accountStatusOk) {
    return {
      allowed: false,
      status: 403,
      body: {
        error: `Account access is currently blocked (${accountStatus}). Contact support for assistance.`,
        code: 'ACCOUNT_SUSPENDED',
        accountStatus,
      },
    };
  }

  // Required profile fields
  const missingProfileFields = requiredProfileFields.filter(
    (field) => !isFieldPresent(field, userDoc, studentDoc)
  );
  const profileComplete = missingProfileFields.length === 0;

  // Required policies & latest published versions
  const requiredSlugsSet = new Set<string>(configuredPolicySlugs);
  const latestVersionBySlug = new Map<string, string>();

  if (enforcePolicyUpdates) {
    try {
      const reacceptPoliciesSnap = await db
        .collection('platformPolicies')
        .where('status', '==', 'published')
        .where('requiresReacceptance', '==', true)
        .get();
      for (const docSnap of reacceptPoliciesSnap.docs) {
        const pData = docSnap.data() || {};
        const slug = String(pData['slug'] || docSnap.id);
        requiredSlugsSet.add(slug);
        if (pData['version']) {
          latestVersionBySlug.set(slug, String(pData['version']));
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  // Also check explicit version overrides for configured slugs in platformPolicies
  await Promise.all(
    Array.from(requiredSlugsSet).map(async (slug) => {
      if (latestVersionBySlug.has(slug)) return;
      try {
        const pSnap = await db.collection('platformPolicies').doc(slug).get();
        if (pSnap.exists) {
          const pData = pSnap.data() || {};
          if (pData['version']) {
            latestVersionBySlug.set(slug, String(pData['version']));
          }
        }
      } catch {
        // Fallback: require any acceptance for that slug
      }
    })
  );

  const acceptances = acceptancesSnap.docs.map((d) => d.data() || {});
  const requiredPolicySlugs = Array.from(requiredSlugsSet);
  const missingPolicySlugs = requiredPolicySlugs.filter((slug) => {
    const requiredVersion = latestVersionBySlug.get(slug);
    return !acceptances.some((acc) => {
      if (acc['accepted'] === false) return false;
      if (String(acc['slug'] || '') !== slug) return false;
      if (!requiredVersion) return true;
      const acceptedVer = String(acc['policyVersion'] || acc['version'] || '');
      return acceptedVer === requiredVersion;
    });
  });
  const policiesComplete = missingPolicySlugs.length === 0;

  const approvalComplete =
    !manualApprovalRequired || accountStatus === 'active' || accountStatus === 'approved';

  const canAccessWorkplace =
    !onboardingEnabled || (actor.emailVerified && profileComplete && policiesComplete && approvalComplete);

  const report: ServerOnboardingReport = {
    uid: actor.uid,
    email: actor.email,
    isStaff: false,
    adminDbVerified: true,
    onboardingEnabled,
    emailVerified: actor.emailVerified,
    emailVerificationRequired,
    accountStatus,
    accountStatusOk,
    profileComplete,
    missingProfileFields,
    policiesComplete,
    requiredPolicySlugs,
    missingPolicySlugs,
    manualApprovalRequired,
    approvalComplete,
    canAccessWorkplace,
  };

  if (!canAccessWorkplace) {
    const code = !profileComplete
      ? 'PROFILE_INCOMPLETE'
      : !policiesComplete
      ? 'POLICY_ACCEPTANCE_REQUIRED'
      : 'APPROVAL_PENDING';
    const message = !profileComplete
      ? `Complete required profile information (${missingProfileFields.join(', ')}) before accessing this feature.`
      : !policiesComplete
      ? `Accept the latest version of required policies (${missingPolicySlugs.join(', ')}) before accessing this feature.`
      : 'Your account is awaiting administrator approval before accessing this feature.';
    return {
      allowed: false,
      status: 403,
      body: {
        error: message,
        code,
        onboarding: report,
      },
    };
  }

  return { allowed: true, report };
}

/**
 * GET /api/onboarding/status
 * Returns server-evaluated onboarding compliance status for the authenticated user.
 */
export async function handleGetOnboardingStatus(
  authorizationHeader: string | undefined
): Promise<HttpResult> {
  const authRes = await requireFirebaseAuth(authorizationHeader);
  if (authRes.error || !authRes.actor) {
    return authRes.error || { status: 401, body: { error: 'Authentication required.' } };
  }

  const db = getAdminDbOrNull();
  const check = await checkClientOnboardingAccess(authRes.actor, db);
  if (!check.allowed) {
    return {
      status: 200,
      body: {
        ok: true,
        canAccessWorkplace: false,
        code: check.body['code'],
        reason: check.body['error'],
        adminDbVerified: Boolean(db),
        emailVerified: authRes.actor.emailVerified,
        onboarding: check.body['onboarding'] || null,
      },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      canAccessWorkplace: check.report.canAccessWorkplace,
      adminDbVerified: check.report.adminDbVerified,
      emailVerified: check.report.emailVerified,
      onboarding: check.report,
    },
  };
}
