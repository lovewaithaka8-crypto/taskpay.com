import { PolicyCategoryKey } from './types';

export interface PolicyCategoryMeta {
  key: PolicyCategoryKey;
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  accent: 'emerald' | 'blue' | 'purple';
}

export const POLICY_CATEGORIES: PolicyCategoryMeta[] = [
  {
    key: 'general',
    code: 'A',
    label: 'General Platform Policies',
    shortLabel: 'General',
    description:
      'Core terms, privacy, cookies, eligibility, verification, acceptable use, intellectual property, liability, and dispute resolution.',
    accent: 'emerald',
  },
  {
    key: 'assignments',
    code: 'B',
    label: 'Assignment and Digital Task Policies',
    shortLabel: 'Assignments & Tasks',
    description:
      'Participation rules, reservations, submissions, review standards, academic integrity, plagiarism prohibition, deadlines, and rewards.',
    accent: 'blue',
  },
  {
    key: 'videos',
    code: 'C',
    label: 'Video Watching and Rewards Policies',
    shortLabel: 'Video Watching',
    description:
      'Campaign participation, completion thresholds, playback verification, engagement rules, anti-fraud controls, and reward approval.',
    accent: 'purple',
  },
  {
    key: 'financial',
    code: 'D',
    label: 'Financial and Wallet Policies',
    shortLabel: 'Financial & Wallet',
    description:
      'Pending vs. approved vs. available balances, withdrawals, verification, fees, limits, failed or reversed payouts, and disputes.',
    accent: 'emerald',
  },
  {
    key: 'referrals',
    code: 'E',
    label: 'Referral Policies',
    shortLabel: 'Referrals',
    description:
      'Programme terms, eligibility conditions, qualifying verification, commission approval, anti-abuse enforcement, and cancellations.',
    accent: 'purple',
  },
  {
    key: 'security',
    code: 'F',
    label: 'Security and Data Protection Policies',
    shortLabel: 'Security & Data',
    description:
      'Information security, personal data protection aligned with applicable Kenyan law, account security, retention, and incident reporting.',
    accent: 'blue',
  },
  {
    key: 'support',
    code: 'G',
    label: 'Support and Administrative Policies',
    shortLabel: 'Support & Admin',
    description:
      'Support workflows, complaints, appeals, administrative review, staff conduct, auditing, enforcement penalties, and official notices.',
    accent: 'emerald',
  },
];

export const POLICY_CATEGORY_MAP: Record<PolicyCategoryKey, PolicyCategoryMeta> =
  POLICY_CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat.key] = cat;
      return acc;
    },
    {} as Record<PolicyCategoryKey, PolicyCategoryMeta>
  );

export interface SeedPolicyDef {
  policyId: string;
  order: number;
  category: PolicyCategoryKey;
  slug: string;
  title: string;
  summary: string;
  effectiveDate: string;
  lastUpdated: string;
  version: string;
  requiresReacceptance?: boolean;
  relatedSlugs: string[];
  legalReviewNote?: string;
  content: string;
}

export interface ParsedPolicySection {
  id: string;
  number: string;
  heading: string;
  paragraphs: string[];
  bullets: string[];
}

/**
 * Safely parses structured plain-text legal content into numbered sections for
 * accessible rendering, clickable Table of Contents, and zero raw HTML injection.
 */
export function parsePolicyContent(raw: string): ParsedPolicySection[] {
  const normalized = (raw || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const sections: ParsedPolicySection[] = [];
  let current: ParsedPolicySection | null = null;

  const headingRegex = /^(\d{1,2})\.\s+([A-Z][^\n]{2,110})$/;

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;

    const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;

    const firstMatch = lines[0].match(headingRegex);
    if (firstMatch) {
      if (current) sections.push(current);
      const num = firstMatch[1];
      const heading = firstMatch[2].trim();
      const id = `section-${num}-${heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;
      current = {
        id,
        number: num,
        heading,
        paragraphs: [],
        bullets: [],
      };
      const rest = lines.slice(1);
      for (const line of rest) {
        if (line.startsWith('- ') || line.startsWith('• ')) {
          current.bullets.push(line.slice(2).trim());
        } else {
          current.paragraphs.push(line);
        }
      }
      continue;
    }

    if (!current) {
      current = {
        id: 'section-1-overview',
        number: '1',
        heading: 'Overview',
        paragraphs: [],
        bullets: [],
      };
    }

    for (const line of lines) {
      if (line.startsWith('- ') || line.startsWith('• ')) {
        current.bullets.push(line.slice(2).trim());
      } else {
        current.paragraphs.push(line);
      }
    }
  }

  if (current) sections.push(current);
  return sections;
}

export const DEFAULT_EFFECTIVE_DATE = '2026-12-26';
export const DEFAULT_LAST_UPDATED = '2026-12-26';
export const DEFAULT_LEGAL_REVIEW_NOTE =
  'Provisional operational policy framework. Clauses governing statutory obligations, dispute resolution, liability caps, and cross-border data processing require review by a qualified Kenyan legal professional prior to formal commercial reliance.';
