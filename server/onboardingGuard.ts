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
  role: string;
  isClientRole: boolean;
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

export interface OnboardingGuardResult {
  allowed: boolean;
  report?: ServerOnboardingReport;
  status?: number;
  body?: Record<string, unknown>;
}

function makeBypassReport(params: {
  actor: VerifiedActor;
  role: string;
  isStaff: boolean;
  adminDbVerified: boolean;
}): ServerOnboardingReport {
  return {
    uid: params.actor.uid,
    email: params.actor.email,
    role: params.role,
    isClientRole: false,
    isStaff: params.isStaff,
    adminDbVerified: params.adminDbVerified,
    onboardingEnabled: true,
    emailVerified: params.actor.emailVerified,
    emailVerificationRequired: false,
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
  };
}

function isFieldPresent(
  field: string,
  userDoc: Record<string, unknown>,
  studentDoc: Record<string, unknown>
): boolean {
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
      return val === 'client';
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
 * Evaluates and enforces mandatory onboarding EXCLUSIVELY for users whose
 * authenticated and verified platform role is `client`.
 * Workers, students, agents, staff, finance officers, support agents,
 * assignment/video managers, reviewers, admins, and super admins ALWAYS bypass.
 */
export async function checkClientOnboardingAccess(
  actor: VerifiedActor,
  db: Firestore | null
): Promise<OnboardingGuardResult> {
  // Bootstrap super admin bypass
  if (actor.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase()) {
    return {
      allowed: true,
      report: makeBypassReport({
        actor,
        role: 'super_admin',
        isStaff: true,
        adminDbVerified: Boolean(db),
      }),
    };
  }

  // When Admin Firestore credentials are absent, we cannot inspect the user's role safely;
  // do NOT block workers/staff/non-clients on onboarding checks. Still report live emailVerified.
  if (!db) {
    return {
      allowed: true,
      report: {
        uid: actor.uid,
        email: actor.email,
        role: 'unknown',
        isClientRole: false,
        isStaff: false,
        adminDbVerified: false,
        onboardingEnabled: true,
        emailVerified: actor.emailVerified,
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
      report: makeBypassReport({
        actor,
        role: 'staff',
        isStaff: true,
        adminDbVerified: true,
      }),
    };
  }

  const [onboardingSnap, publicSnap, userSnap] = await Promise.all([
    db.collection('platformSettings').doc('onboarding').get(),
    db.collection('platformSettings').doc('public').get(),
    db.collection('users').doc(actor.uid).get(),
  ]);

  const userDoc = userSnap.exists ? userSnap.data() || {} : {};
  const userRole = String(userDoc['role'] || userDoc['accountType'] || '');

  // STRICT CLIENT-ONLY GATE: skip onboarding enforcement for all non-client roles
  if (userRole !== 'client') {
    return {
      allowed: true,
      report: makeBypassReport({
        actor,
        role: userRole || 'unknown',
        isStaff: false,
        adminDbVerified: true,
      }),
    };
  }

  const obData = onboardingSnap.exists ? onboardingSnap.data() || {} : {};
  const publicData = publicSnap.exists ? publicSnap.data() || {} : {};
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

  const accountStatus = String(userDoc['accountStatus'] || 'pending_approval');
  const accountStatusOk = !BLOCKED_ACCOUNT_STATUSES.has(accountStatus);

  // Blocked client accounts are always denied regardless of onboarding toggle
  if (!accountStatusOk) {
    return {
      allowed: false,
      status: 403,
      body: {
        error: `Client account access is currently blocked (${accountStatus}). Contact support for assistance.`,
        code: 'ACCOUNT_SUSPENDED',
        accountStatus,
      },
    };
  }

  if (!onboardingEnabled) {
    return {
      allowed: true,
      report: {
        uid: actor.uid,
        email: actor.email,
        role: 'client',
        isClientRole: true,
        isStaff: false,
        adminDbVerified: true,
        onboardingEnabled: false,
        emailVerified: actor.emailVerified,
        emailVerificationRequired,
        accountStatus,
        accountStatusOk: true,
        profileComplete: true,
        missingProfileFields: [],
        policiesComplete: true,
        requiredPolicySlugs: [],
        missingPolicySlugs: [],
        manualApprovalRequired,
        approvalComplete: true,
        canAccessWorkplace: true,
      },
    };
  }

  // Step 1: Firebase email verification for client
  if (emailVerificationRequired && !actor.emailVerified) {
    return {
      allowed: false,
      status: 403,
      body: {
        error: 'Please verify your client email address before accessing client features.',
        code: 'EMAIL_VERIFICATION_REQUIRED',
      },
    };
  }

  const [studentSnap, acceptancesSnap] = await Promise.all([
    db.collection('studentProfiles').doc(actor.uid).get(),
    db.collection('policyAcceptances').where('userId', '==', actor.uid).get(),
  ]);
  const studentDoc = studentSnap.exists ? studentSnap.data() || {} : {};

  // Step 2: Required client profile fields
  const requiredProfileFields = Array.isArray(obData['requiredProfileFields'])
    ? obData['requiredProfileFields'].map((f) => String(f)).filter(Boolean)
    : DEFAULT_REQUIRED_PROFILE_FIELDS;
  const missingProfileFields = requiredProfileFields.filter(
    (field) => !isFieldPresent(field, userDoc, studentDoc)
  );
  const profileComplete = missingProfileFields.length === 0;

  // Step 3: Three required policies & latest published versions
  const configuredPolicySlugs = Array.isArray(obData['requiredPolicySlugs'])
    ? obData['requiredPolicySlugs'].map((s) => String(s).trim()).filter(Boolean)
    : DEFAULT_REQUIRED_POLICY_SLUGS;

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

  // Step 4: Manual client approval when enabled
  const approvalComplete =
    !manualApprovalRequired || accountStatus === 'active' || accountStatus === 'approved';

  const canAccessWorkplace =
    (!emailVerificationRequired || actor.emailVerified) &&
    profileComplete &&
    policiesComplete &&
    approvalComplete;

  const report: ServerOnboardingReport = {
    uid: actor.uid,
    email: actor.email,
    role: 'client',
    isClientRole: true,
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
      ? `Complete required client profile information (${missingProfileFields.join(', ')}) before accessing this feature.`
      : !policiesComplete
      ? `Accept the latest version of required policies (${missingPolicySlugs.join(', ')}) before accessing this feature.`
      : 'Your client account is awaiting administrator approval before accessing this feature.';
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
 * Returns server-evaluated CLIENT-ONLY onboarding compliance status for the authenticated user.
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
