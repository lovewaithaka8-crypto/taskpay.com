import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { PlatformPolicy, PolicyAcceptance } from './types';
import { loadPublishedPolicies } from './policies';
import { sanitizeId } from './validators';

export const CORE_REQUIRED_POLICY_SLUGS = ['terms-and-conditions', 'privacy-policy'];

function makeAcceptanceDocId(userId: string, slug: string, version: string): string {
  const safeVer = version.replace(/[^a-zA-Z0-9_-]/g, '_');
  return sanitizeId(`${userId}_${slug}_v${safeVer}`);
}

/**
 * Records explicit user acceptance of one or more policy documents into Firestore.
 * Never call automatically without an explicit user action.
 */
export async function recordPolicyAcceptances(params: {
  userId: string;
  policies: Pick<PlatformPolicy, 'policyId' | 'slug' | 'title' | 'version'>[];
  source: PolicyAcceptance['source'];
}): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all(
    params.policies.map(async (p) => {
      const id = makeAcceptanceDocId(params.userId, p.slug, p.version);
      await setDoc(doc(db, 'policyAcceptances', id), {
        userId: params.userId,
        policyId: p.policyId,
        slug: p.slug,
        policyTitle: p.title.slice(0, 200),
        version: p.version.slice(0, 24),
        acceptedAt: now,
        source: params.source,
      });
    })
  );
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
 * Returns published policies that explicitly require renewed acceptance where the
 * student has not yet recorded acceptance for the current published version.
 * Only checks policies flagged `requiresReacceptance` that are stored in Firestore
 * (or core required Terms & Privacy when the user has already recorded acceptances
 * or an admin explicitly bumped versions).
 */
export async function getPendingReacceptancePolicies(
  userId: string
): Promise<PlatformPolicy[]> {
  const [published, acceptances] = await Promise.all([
    loadPublishedPolicies(),
    getUserPolicyAcceptances(userId),
  ]);

  const acceptedSet = new Set(acceptances.map((a) => `${a.slug}::${a.version}`));

  return published.filter((policy) => {
    const isRequired =
      Boolean(policy.requiresReacceptance) || CORE_REQUIRED_POLICY_SLUGS.includes(policy.slug);
    if (!isRequired) return false;
    return !acceptedSet.has(`${policy.slug}::${policy.version}`);
  });
}
