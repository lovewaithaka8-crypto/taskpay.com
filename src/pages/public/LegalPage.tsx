import React from 'react';
import { Link } from 'react-router-dom';
import { usePlatform } from '../../contexts/PlatformContext';
import { LegalSettings } from '../../lib/types';
import { PageHeader } from '../../components/UIPrimitives';

const POLICY_META: Record<keyof Omit<LegalSettings, 'emailTemplates' | 'updatedAt'>, { title: string; subtitle: string; path: string }> = {
  terms: {
    title: 'Terms and Conditions',
    subtitle: 'Platform rules governing accounts, earning eligibility, verification, and academic integrity.',
    path: '/terms',
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How TASKPAY.COM collects, protects, and uses account, task, and financial information.',
    path: '/privacy',
  },
  guidelines: {
    title: 'Student Guidelines',
    subtitle: 'Expected standards of conduct for registered students.',
    path: '/policies/guidelines',
  },
  assignmentPolicy: {
    title: 'Assignment Policy',
    subtitle: 'Rules for accepting, submitting, reviewing, and rewarding digital tasks.',
    path: '/policies/assignments',
  },
  videoPolicy: {
    title: 'Video Watching Policy',
    subtitle: 'Transparency rules for playback tracking, third-party embeds, and reward approval.',
    path: '/policies/videos',
  },
  paymentPolicy: {
    title: 'Payment and Withdrawal Policy',
    subtitle: 'Wallet ledger accounting, payout methods, limits, and payment confirmation standards.',
    path: '/policies/payments',
  },
  referralPolicy: {
    title: 'Referral Policy',
    subtitle: 'Qualification requirements and anti-abuse rules for the student referral programme.',
    path: '/policies/referrals',
  },
};

export function LegalPage({
  docKey,
}: {
  docKey: keyof Omit<LegalSettings, 'emailTemplates' | 'updatedAt'>;
}) {
  const { legal } = usePlatform();
  const meta = POLICY_META[docKey];
  const content = legal[docKey] || '';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
      <aside className="lg:col-span-3 space-y-1">
        <p className="text-xs font-semibold text-[#64748B] mb-3 px-2">Policies</p>
        {(Object.keys(POLICY_META) as Array<keyof typeof POLICY_META>).map((k) => (
          <Link
            key={k}
            to={POLICY_META[k].path}
            className={`block px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              k === docKey
                ? 'bg-[#00D98B]/12 text-[#00D98B]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
            }`}
          >
            {POLICY_META[k].title}
          </Link>
        ))}
      </aside>

      <article className="lg:col-span-9">
        <PageHeader title={meta.title} subtitle={meta.subtitle} />
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7 sm:p-9 whitespace-pre-wrap text-sm text-[#CBD5E1] leading-7">
          {content}
        </div>
      </article>
    </div>
  );
}
