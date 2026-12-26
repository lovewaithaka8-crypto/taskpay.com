import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, FileText, Lock, ShieldCheck, Users, Video, Wallet } from 'lucide-react';
import { PageHeader } from '../../components/UIPrimitives';

const POLICIES = [
  {
    title: 'Terms and Conditions',
    path: '/terms',
    description: 'Platform rules governing student accounts, earning eligibility, verification, and academic integrity.',
    icon: <FileText className="w-5 h-5 text-[#00D98B]" />,
  },
  {
    title: 'Privacy Policy',
    path: '/privacy',
    description: 'How TASKPAY.COM collects, safeguards, and processes your account, task, and financial information.',
    icon: <Lock className="w-5 h-5 text-[#38BDF8]" />,
  },
  {
    title: 'Student Guidelines',
    path: '/policies/guidelines',
    description: 'Conduct standards expected of every registered student across tasks, videos, and support.',
    icon: <BookOpen className="w-5 h-5 text-[#8B5CF6]" />,
  },
  {
    title: 'Assignment Policy',
    path: '/policies/assignments',
    description: 'Guidelines for reserving slots, submitting original work, quality review, and reward credits.',
    icon: <ShieldCheck className="w-5 h-5 text-[#00D98B]" />,
  },
  {
    title: 'Video Watching Policy',
    path: '/policies/videos',
    description: 'Rules for verified viewing sessions, playback checks, and completion approval criteria.',
    icon: <Video className="w-5 h-5 text-[#38BDF8]" />,
  },
  {
    title: 'Payment & Withdrawal Policy',
    path: '/policies/payments',
    description: 'Wallet ledger accounting, supported withdrawal methods, limits, and payout verification steps.',
    icon: <Wallet className="w-5 h-5 text-[#00D98B]" />,
  },
  {
    title: 'Referral Policy',
    path: '/policies/referrals',
    description: 'Qualification rules and fair-use standards governing the student referral programme.',
    icon: <Users className="w-5 h-5 text-[#8B5CF6]" />,
  },
];

export function LegalPoliciesCentrePage() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <PageHeader
        title="Legal & Policies Centre"
        subtitle="Review every policy governing student accounts, earning activities, privacy protection, and withdrawals on TASKPAY.COM."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {POLICIES.map((policy) => (
          <Link
            key={policy.path}
            to={policy.path}
            className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-5 group"
          >
            <div>
              <div className="mb-4">{policy.icon}</div>
              <h2 className="text-lg font-semibold text-[#F8FAFC] mb-2">{policy.title}</h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">{policy.description}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00D98B] group-hover:translate-x-0.5 transition-transform">
              Read policy
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
