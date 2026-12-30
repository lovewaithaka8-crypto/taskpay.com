import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  AccountStatus,
  OnboardingEvaluation,
  OnboardingProfileField,
  OnboardingSettings,
  PlatformPolicy,
  PolicyAcceptance,
  StudentProfile,
  UserRecord,
  UserRole,
} from './types';
import { loadPublishedPolicies } from './policies';
import {
  CORE_REQUIRED_POLICY_SLUGS,
  getUserPolicyAcceptances,
  isPolicyAcceptedAtVersion,
} from './policyAcceptanceService';

export const DEFAULT_ONBOARDING_SETTINGS: OnboardingSettings = {
  enabled: true,
  requireEmailVerification: true,
  requireManualApproval: false,
  enforcePolicyUpdates: true,
  requiredProfileFields: ['fullName', 'phone', 'country', 'accountType'],
  requiredPolicySlugs: [...CORE_REQUIRED_POLICY_SLUGS],
};

export const PROFILE_FIELD_LABELS: Record<OnboardingProfileField, string> = {
  fullName: 'Full name',
  phone: 'Phone number',
  country: 'Country',
  accountType: 'Account type',
};

const BLOCKED_STATUSES: AccountStatus[] = ['suspended', 'restricted', 'rejected', 'deactivated'];

function sanitizeSettings(raw: Partial<OnboardingSettings> | undefined): OnboardingSettings {
  if (!raw) return { ...DEFAULT_ONBOARDING_SETTINGS };

  const validFields: OnboardingProfileField[] = ['fullName', 'phone', 'country', 'accountType'];
  const fields = Array.isArray(raw.requiredProfileFields)
    ? raw.requiredProfileFields.filter((f): f is OnboardingProfileField =>
        validFields.includes(f as OnboardingProfileField)
      )
    : DEFAULT_ONBOARDING_SETTINGS.requiredProfileFields;

  const slugs = Array.isArray(raw.requiredPolicySlugs)
    ? raw.requiredPolicySlugs
        .map((s) => String(s || '').trim())
        .filter((s) => /^[a-zA-Z0-9_-]{1,128}$/.test(s))
        .slice(0, 10)
    : DEFAULT_ONBOARDING_SETTINGS.requiredPolicySlugs;

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_ONBOARDING_SETTINGS.enabled,
    requireEmailVerification:
      typeof raw.requireEmailVerification === 'boolean'
        ? raw.requireEmailVerification
        : DEFAULT_ONBOARDING_SETTINGS.requireEmailVerification,
    requireManualApproval:
      typeof raw.requireManualApproval === 'boolean'
        ? raw.requireManualApproval
        : DEFAULT_ONBOARDING_SETTINGS.requireManualApproval,
    enforcePolicyUpdates:
      typeof raw.enforcePolicyUpdates === 'boolean'
        ? raw.enforcePolicyUpdates
        : DEFAULT_ONBOARDING_SETTINGS.enforcePolicyUpdates,
    requiredProfileFields:
      fields.length > 0 ? fields : [...DEFAULT_ONBOARDING_SETTINGS.requiredProfileFields],
    requiredPolicySlugs:
      slugs.length > 0 ? slugs : [...DEFAULT_ONBOARDING_SETTINGS.requiredPolicySlugs],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
  };
}

export async function loadOnboardingSettings(): Promise<OnboardingSettings> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'onboarding'));
    if (!snap.exists()) return { ...DEFAULT_ONBOARDING_SETTINGS };
    return sanitizeSettings(snap.data() as Partial<OnboardingSettings>);
  } catch {
    return { ...DEFAULT_ONBOARDING_SETTINGS };
  }
}

export async function saveOnboardingSettings(
  next: Omit<OnboardingSettings, 'updatedAt' | 'updatedBy'>,
  actorUid: string
): Promise<OnboardingSettings> {
  const now = new Date().toISOString();
  const payload: OnboardingSettings = {
    ...sanitizeSettings(next),
    updatedAt: now,
    updatedBy: actorUid,
  };
  await setDoc(doc(db, 'platformSettings', 'onboarding'), payload);
  return payload;
}

/**
 * Loads the published policies required for client onboarding:
 * - Always includes the configured required onboarding policies (3 by default)
 * - When enforcePolicyUpdates is enabled, also includes any published Firestore
 *   policy explicitly flagged `requiresReacceptance: true` so updated versions
 *   must be accepted before workplace access continues.
 */
export async function loadRequiredOnboardingPolicies(
  settings: OnboardingSettings
): Promise<PlatformPolicy[]> {
  const published = await loadPublishedPolicies();
  const bySlug = new Map<string, PlatformPolicy>();
  for (const p of published) {
    bySlug.set(p.slug, p);
  }

  const ordered: PlatformPolicy[] = [];
  const added = new Set<string>();

  for (const slug of settings.requiredPolicySlugs) {
    const p = bySlug.get(slug);
    if (p && p.status === 'published' && !added.has(p.slug)) {
      ordered.push(p);
      added.add(p.slug);
    }
  }

  if (settings.enforcePolicyUpdates) {
    try {
      const firestoreReacceptSnap = await getDocs(
        query(
          collection(db, 'platformPolicies'),
          where('status', '==', 'published'),
          where('requiresReacceptance', '==', true)
        )
      );
      for (const docSnap of firestoreReacceptSnap.docs) {
        const data = docSnap.data() as Omit<PlatformPolicy, 'id'>;
        const slug = data.slug || docSnap.id;
        if (!added.has(slug)) {
          ordered.push({ ...data, id: docSnap.id, slug });
          added.add(slug);
        }
      }
    } catch {
      // Non-blocking fallback when offline or restricted
    }
  }

  return ordered;
}

export function isProfileFieldComplete(
  field: OnboardingProfileField,
  userRecord: UserRecord | null,
  studentProfile?: StudentProfile | null
): boolean {
  if (!userRecord) return false;
  switch (field) {
    case 'fullName': {
      const val = (userRecord.fullName || studentProfile?.fullName || '').trim();
      return val.length >= 2;
    }
    case 'phone': {
      const val = (userRecord.phone || studentProfile?.phone || '').trim();
      return val.length >= 6;
    }
    case 'country': {
      const val = (userRecord.country || studentProfile?.country || '').trim();
      return val.length >= 2;
    }
    case 'accountType': {
      const val = userRecord.accountType || userRecord.role;
      return val === 'student' || val === 'client' || val === 'worker' || val === 'agent';
    }
    default:
      return true;
  }
}

export function validateOnboardingProfileValues(
  values: {
    fullName: string;
    phone: string;
    country: string;
    accountType?: string;
  },
  requiredFields: OnboardingProfileField[]
): { valid: boolean; errors: Partial<Record<OnboardingProfileField, string>> } {
  const errors: Partial<Record<OnboardingProfileField, string>> = {};

  if (requiredFields.includes('fullName')) {
    const clean = values.fullName.trim();
    if (clean.length < 2) errors.fullName = 'Enter your full legal name (at least 2 characters).';
    else if (clean.length > 120) errors.fullName = 'Full name must be 120 characters or fewer.';
  }

  if (requiredFields.includes('phone')) {
    const clean = values.phone.trim();
    const digits = clean.replace(/\D/g, '');
    if (digits.length < 7 || clean.length > 40) {
      errors.phone = 'Enter a valid phone number including country code (e.g. +254712345678).';
    }
  }

  if (requiredFields.includes('country')) {
    const clean = values.country.trim();
    if (clean.length < 2) errors.country = 'Select your country of residence.';
  }

  if (requiredFields.includes('accountType')) {
    const val = (values.accountType || '').trim();
    if (!['student', 'client', 'worker', 'agent'].includes(val)) {
      errors.accountType = 'Confirm your account type.';
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Pure, real-time compliance evaluator for CLIENT-ONLY onboarding access gating.
 * Non-client roles (worker, student, agent, staff, finance, support, managers, reviewers, admin, super_admin)
 * ALWAYS bypass onboarding.
 * Always reads emailVerified directly from Firebase Auth (never from client-editable Firestore state).
 */
export function evaluateOnboardingStatus(params: {
  firebaseEmailVerified: boolean;
  userRecord: UserRecord | null;
  studentProfile?: StudentProfile | null;
  acceptances: PolicyAcceptance[];
  requiredPolicies: PlatformPolicy[];
  settings: OnboardingSettings;
  platformManualApprovalRequired?: boolean;
  effectiveRole: UserRole;
}): OnboardingEvaluation {
  const {
    firebaseEmailVerified,
    userRecord,
    studentProfile,
    acceptances,
    requiredPolicies,
    settings,
    platformManualApprovalRequired = false,
    effectiveRole,
  } = params;

  const isClientRole = effectiveRole === 'client';
  const accountStatus: AccountStatus = userRecord?.accountStatus || 'pending_approval';
  const accountStatusOk = !BLOCKED_STATUSES.includes(accountStatus);

  // Strict CLIENT-ONLY scope: never gate workers, students, agents, staff, or admins.
  if (!isClientRole) {
    return {
      isClientRole: false,
      enabled: settings.enabled,
      emailVerified: firebaseEmailVerified,
      emailVerificationRequired: false,
      profileComplete: true,
      missingProfileFields: [],
      policiesComplete: true,
      requiredPolicies: [],
      pendingPolicies: [],
      acceptedPolicyKeys: [],
      accountStatus,
      accountStatusOk,
      manualApprovalRequired: false,
      approvalComplete: true,
      allRequirementsMet: true,
      canAccessWorkplace: true,
      firstIncompleteStep: 5,
    };
  }

  const accountBlockedReason =
    accountStatus === 'suspended'
      ? 'Your client account is currently suspended. Contact platform support for review.'
      : accountStatus === 'restricted'
      ? userRecord?.restrictedReason || 'Your client account access is currently restricted.'
      : accountStatus === 'rejected'
      ? userRecord?.rejectionReason || 'Your client account application was not approved.'
      : accountStatus === 'deactivated'
      ? 'Your client account has been deactivated.'
      : undefined;

  const missingProfileFields = settings.requiredProfileFields.filter(
    (field) => !isProfileFieldComplete(field, userRecord, studentProfile)
  );
  const profileComplete = missingProfileFields.length === 0;

  const acceptedPolicyKeys = acceptances
    .filter((a) => a.accepted !== false)
    .map((a) => `${a.slug}::${a.policyVersion || a.version}`);

  const pendingPolicies = requiredPolicies.filter(
    (policy) => !isPolicyAcceptedAtVersion(acceptances, policy)
  );
  const policiesComplete = pendingPolicies.length === 0;

  const emailVerificationRequired = settings.requireEmailVerification;
  const emailOk = !emailVerificationRequired || firebaseEmailVerified;

  const manualApprovalRequired = Boolean(
    settings.requireManualApproval || platformManualApprovalRequired
  );
  const approvalComplete =
    !manualApprovalRequired || accountStatus === 'active' || accountStatus === 'approved';

  const allRequirementsMet =
    emailOk && profileComplete && policiesComplete && accountStatusOk && approvalComplete;

  const canAccessWorkplace = (!settings.enabled && accountStatusOk) || allRequirementsMet;

  let firstIncompleteStep: 1 | 2 | 3 | 4 | 5 = 5;
  if (!emailOk) firstIncompleteStep = 1;
  else if (!profileComplete) firstIncompleteStep = 2;
  else if (!policiesComplete) firstIncompleteStep = 3;
  else if (!approvalComplete || !accountStatusOk) firstIncompleteStep = 4;
  else firstIncompleteStep = 5;

  return {
    isClientRole: true,
    enabled: settings.enabled,
    emailVerified: firebaseEmailVerified,
    emailVerificationRequired,
    profileComplete,
    missingProfileFields,
    policiesComplete,
    requiredPolicies,
    pendingPolicies,
    acceptedPolicyKeys,
    accountStatus,
    accountStatusOk,
    accountBlockedReason,
    manualApprovalRequired,
    approvalComplete,
    allRequirementsMet,
    canAccessWorkplace,
    firstIncompleteStep,
  };
}

/**
 * Loads live onboarding compliance data from Firestore for a client user.
 * Immediately returns a non-gated evaluation for any non-client role without extra reads.
 */
export async function fetchUserOnboardingEvaluation(params: {
  uid: string;
  firebaseEmailVerified: boolean;
  userRecord: UserRecord | null;
  studentProfile?: StudentProfile | null;
  settings: OnboardingSettings;
  platformManualApprovalRequired?: boolean;
  effectiveRole: UserRole;
}): Promise<{ evaluation: OnboardingEvaluation; acceptances: PolicyAcceptance[] }> {
  if (params.effectiveRole !== 'client') {
    const evaluation = evaluateOnboardingStatus({
      firebaseEmailVerified: params.firebaseEmailVerified,
      userRecord: params.userRecord,
      studentProfile: params.studentProfile,
      acceptances: [],
      requiredPolicies: [],
      settings: params.settings,
      platformManualApprovalRequired: params.platformManualApprovalRequired,
      effectiveRole: params.effectiveRole,
    });
    return { evaluation, acceptances: [] };
  }

  const [requiredPolicies, acceptances] = await Promise.all([
    loadRequiredOnboardingPolicies(params.settings),
    getUserPolicyAcceptances(params.uid).catch(() => [] as PolicyAcceptance[]),
  ]);

  const evaluation = evaluateOnboardingStatus({
    firebaseEmailVerified: params.firebaseEmailVerified,
    userRecord: params.userRecord,
    studentProfile: params.studentProfile,
    acceptances,
    requiredPolicies,
    settings: params.settings,
    platformManualApprovalRequired: params.platformManualApprovalRequired,
    effectiveRole: params.effectiveRole,
  });

  return { evaluation, acceptances };
}

/**
 * Saves client profile fields during onboarding Step 2 using owner-allowed keys only.
 */
export async function saveOnboardingProfile(params: {
  uid: string;
  fullName: string;
  phone: string;
  country: string;
  profileCompleted: boolean;
}): Promise<{ updatedAt: string }> {
  const now = new Date().toISOString();
  const cleanName = params.fullName.trim().slice(0, 120);
  const cleanPhone = params.phone.trim().slice(0, 40);
  const cleanCountry = params.country.trim().slice(0, 80);

  await updateDoc(doc(db, 'users', params.uid), {
    fullName: cleanName,
    phone: cleanPhone,
    country: cleanCountry,
    profileCompleted: params.profileCompleted,
    updatedAt: now,
  });

  // Sync studentProfiles best-effort (preserves existing data)
  try {
    await updateDoc(doc(db, 'studentProfiles', params.uid), {
      fullName: cleanName,
      phone: cleanPhone,
      country: cleanCountry,
      updatedAt: now,
    });
  } catch {
    // Non-blocking if studentProfile does not exist
  }

  return { updatedAt: now };
}

/**
 * Persists genuine onboarding readiness state onto users/{uid}.
 * Security rules enforce emailVerified === true on the Firebase Auth token before
 * allowing emailVerifiedStatus='verified' or onboardingCompleted=true.
 */
export async function syncOnboardingFlagsToUser(params: {
  uid: string;
  emailVerified: boolean;
  profileCompleted: boolean;
  onboardingCompleted: boolean;
  existingCompletedAt?: string;
}): Promise<{ onboardingCompletedAt?: string; updatedAt: string }> {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    emailVerified: params.emailVerified,
    emailVerifiedStatus: params.emailVerified ? 'verified' : 'unverified',
    profileCompleted: params.profileCompleted,
    onboardingCompleted: params.onboardingCompleted && params.emailVerified,
    updatedAt: now,
  };

  let completedAt = params.existingCompletedAt;
  if (params.onboardingCompleted && params.emailVerified) {
    completedAt = params.existingCompletedAt || now;
    patch['onboardingCompletedAt'] = completedAt;
  }

  await updateDoc(doc(db, 'users', params.uid), patch);
  return { onboardingCompletedAt: completedAt, updatedAt: now };
}
