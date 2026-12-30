import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { PlatformPolicy, PolicyAcceptance } from './types';
import { loadPublishedPolicies } from './policies';
import { sanitizeId } from './validators';

export const CORE_REQUIRED_POLICY_SLUGS = [
  'terms-and-conditions',
  'privacy-policy',
  'payment-policy',
];

export function buildPolicyRevisionId(
  policy: Pick<PlatformPolicy, 'policyId' | 'slug' | 'version' | 'lastUpdated' | 'effectiveDate'>
): string {
  const datePart = (policy.lastUpdated || policy.effectiveDate || '').slice(0, 10);
  const raw = `${policy.policyId || policy.slug}_v${policy.version}_${datePart || 'base'}`;
  return sanitizeId(raw).slice(0, 80);
}

function makeAcceptanceDocId(userId: string, slug: string, version: string): string {
  const safeVer = version.replace(/[^a-zA-Z0-9_-]/g, '_');
  return sanitizeId(`${userId}_${slug}_v${safeVer}`);
}

/**
 * Records explicit user acceptance of one or more policy documents into Firestore.
 * Stores immutable, auditable metadata tied strictly to the authenticated user.
 * Never call automatically without an explicit user action.
 */
export async function recordPolicyAcceptances(params: {
  userId: string;
  email?: string;
  policies: Pick<
    PlatformPolicy,
    'policyId' | 'slug' | 'title' | 'version' | 'lastUpdated' | 'effectiveDate'
  >[];
  source: PolicyAcceptance['source'];
}): Promise<PolicyAcceptance[]> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== params.userId) {
    throw new Error('You must be signed in as the account owner to record policy acceptance.');
  }

  const now = new Date().toISOString();
  const authenticatedEmail = (currentUser.email || params.email || '').toLowerCase().slice(0, 200);
  const recorded: PolicyAcceptance[] = [];

  await Promise.all(
    params.policies.map(async (p) => {
      const id = makeAcceptanceDocId(params.userId, p.slug, p.version);
      const revisionId = buildPolicyRevisionId(p);
      const cleanVersion = p.version.slice(0, 24);
      const payload: Omit<PolicyAcceptance, 'id'> = {
        userId: params.userId,
        uid: params.userId,
        ...(authenticatedEmail ? { email: authenticatedEmail } : {}),
        policyId: p.policyId.slice(0, 40),
        slug: p.slug,
        policyTitle: p.title.slice(0, 200),
        version: cleanVersion,
        policyVersion: cleanVersion,
        policyRevisionId: revisionId,
        accepted: true,
        acceptedAt: now,
        source: params.source,
      };
      await setDoc(doc(db, 'policyAcceptances', id), payload);
      recorded.push({ id, ...payload });
    })
  );

  return recorded;
}

/**
 * Fetches all real policy acceptance records belonging to a specific user.
 */
export async function getUserPolicyAcceptances(userId: string): Promise<PolicyAcceptance[]> {
  const snap = await getDocs(
    query(collection(db, 'policyAcceptances'), where('userId', '==', userId))
  );
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PolicyAcceptance, 'id'>),
  }));
}

/**
 * Returns whether a specific policy acceptance record validly satisfies the
 * current published version of a policy.
 */
export function isPolicyAcceptedAtVersion(
  acceptances: PolicyAcceptance[],
  policy: Pick<PlatformPolicy, 'slug' | 'policyId' | 'version'>
): boolean {
  return acceptances.some((a) => {
    if (a.accepted === false) return false;
    const slugMatch = a.slug === policy.slug || a.policyId === policy.policyId;
    const acceptedVer = a.policyVersion || a.version;
    return slugMatch && acceptedVer === policy.version;
  });
}

/**
 * Returns published policies that explicitly require renewed acceptance where the
 * client has not yet recorded acceptance for the current published version.
 */
export async function getPendingReacceptancePolicies(
  userId: string,
  requiredSlugs: string[] = CORE_REQUIRED_POLICY_SLUGS
): Promise<PlatformPolicy[]> {
  const [published, acceptances] = await Promise.all([
    loadPublishedPolicies(),
    getUserPolicyAcceptances(userId),
  ]);

  const slugSet = new Set(requiredSlugs);
  return published.filter((policy) => {
    const isRequired = Boolean(policy.requiresReacceptance) || slugSet.has(policy.slug);
    if (!isRequired) return false;
    return !isPolicyAcceptedAtVersion(acceptances, policy);
  });
}
