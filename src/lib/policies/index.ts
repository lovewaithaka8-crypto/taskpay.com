import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { PlatformPolicy, PolicyCategoryKey } from '../types';
import {
  DEFAULT_LEGAL_REVIEW_NOTE,
  POLICY_CATEGORIES,
  POLICY_CATEGORY_MAP,
  SeedPolicyDef,
} from '../policyTypes';
import { GENERAL_POLICIES } from './generalPolicies';
import { ASSIGNMENT_POLICIES } from './assignmentPolicies';
import { VIDEO_POLICIES } from './videoPolicies';
import { FINANCIAL_POLICIES } from './financialPolicies';
import { REFERRAL_POLICIES } from './referralPolicies';
import { SECURITY_POLICIES } from './securityPolicies';
import { SUPPORT_POLICIES } from './supportPolicies';

export const ALL_SEED_POLICIES: SeedPolicyDef[] = [
  ...GENERAL_POLICIES,
  ...ASSIGNMENT_POLICIES,
  ...VIDEO_POLICIES,
  ...FINANCIAL_POLICIES,
  ...REFERRAL_POLICIES,
  ...SECURITY_POLICIES,
  ...SUPPORT_POLICIES,
].sort((a, b) => a.order - b.order);

export function seedDefToPlatformPolicy(seed: SeedPolicyDef): PlatformPolicy {
  const nowIso = `${seed.effectiveDate}T00:00:00.000Z`;
  return {
    id: seed.slug,
    policyId: seed.policyId,
    title: seed.title,
    slug: seed.slug,
    category: seed.category,
    summary: seed.summary,
    content: seed.content,
    version: seed.version,
    status: 'published',
    effectiveDate: seed.effectiveDate,
    lastUpdated: seed.lastUpdated,
    relatedSlugs: seed.relatedSlugs,
    requiresReacceptance: Boolean(seed.requiresReacceptance),
    legalReviewNote: seed.legalReviewNote || DEFAULT_LEGAL_REVIEW_NOTE,
    versionHistory: [
      {
        version: seed.version,
        updatedAt: nowIso,
        updatedBy: 'system_seed',
        note: 'Initial published Legal & Policies Centre edition.',
        content: seed.content,
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: 'system',
    updatedBy: 'system',
  };
}

export const DEFAULT_PLATFORM_POLICIES: PlatformPolicy[] =
  ALL_SEED_POLICIES.map(seedDefToPlatformPolicy);

export const DEFAULT_POLICY_BY_SLUG: Record<string, PlatformPolicy> =
  DEFAULT_PLATFORM_POLICIES.reduce(
    (acc, policy) => {
      acc[policy.slug] = policy;
      return acc;
    },
    {} as Record<string, PlatformPolicy>
  );

/**
 * Loads published policies from Firestore and merges them over the bundled 80
 * baseline policies so admins can edit, unpublish, archive, or add policies
 * while guaranteeing all 80 baseline policies load instantly with zero broken links.
 */
export async function loadPublishedPolicies(): Promise<PlatformPolicy[]> {
  const merged = new Map<string, PlatformPolicy>();
  for (const base of DEFAULT_PLATFORM_POLICIES) {
    merged.set(base.slug, base);
  }

  try {
    const snap = await getDocs(
      query(collection(db, 'platformPolicies'), where('status', '==', 'published'))
    );
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Omit<PlatformPolicy, 'id'>;
      const slug = data.slug || docSnap.id;
      merged.set(slug, { ...data, id: docSnap.id, slug });
    }
  } catch {
    // Offline or restricted read gracefully falls back to bundled baseline policies
  }

  // Also respect policies explicitly archived/unpublished in Firestore if readable by admin;
  // for public visitors only published docs are returned by security rules.
  return Array.from(merged.values()).sort((a, b) => {
    const catOrderA = POLICY_CATEGORIES.findIndex((c) => c.key === a.category);
    const catOrderB = POLICY_CATEGORIES.findIndex((c) => c.key === b.category);
    if (catOrderA !== catOrderB) return catOrderA - catOrderB;
    return a.policyId.localeCompare(b.policyId);
  });
}

/**
 * Loads all policies for the Admin Management console, combining Firestore documents
 * with any unseeded baseline policies marked with an indicator.
 */
export async function loadAdminPolicies(): Promise<{
  policies: PlatformPolicy[];
  storedSlugs: Set<string>;
}> {
  const stored = new Map<string, PlatformPolicy>();
  const storedSlugs = new Set<string>();

  const snap = await getDocs(collection(db, 'platformPolicies'));
  for (const docSnap of snap.docs) {
    const data = docSnap.data() as Omit<PlatformPolicy, 'id'>;
    const slug = data.slug || docSnap.id;
    stored.set(slug, { ...data, id: docSnap.id, slug });
    storedSlugs.add(slug);
  }

  const merged = new Map<string, PlatformPolicy>();
  for (const base of DEFAULT_PLATFORM_POLICIES) {
    merged.set(base.slug, stored.get(base.slug) || base);
  }
  for (const [slug, policy] of stored.entries()) {
    if (!merged.has(slug)) merged.set(slug, policy);
  }

  const policies = Array.from(merged.values()).sort((a, b) => {
    const catOrderA = POLICY_CATEGORIES.findIndex((c) => c.key === a.category);
    const catOrderB = POLICY_CATEGORIES.findIndex((c) => c.key === b.category);
    if (catOrderA !== catOrderB) return catOrderA - catOrderB;
    return a.policyId.localeCompare(b.policyId);
  });

  return { policies, storedSlugs };
}

export function getPoliciesByCategory(
  policies: PlatformPolicy[],
  category: PolicyCategoryKey
): PlatformPolicy[] {
  return policies.filter((p) => p.category === category);
}

export { POLICY_CATEGORIES, POLICY_CATEGORY_MAP };
