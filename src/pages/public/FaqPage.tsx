import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { usePlatform } from '../../contexts/PlatformContext';
import { PageHeader } from '../../components/UIPrimitives';

interface FaqItem {
  category: string;
  q: string;
  a: string;
  link?: { to: string; label: string };
}

const FAQ_ITEMS: FaqItem[] = [
  {
    category: 'Getting Started',
    q: 'How do students earn on TASKPAY.COM?',
    a: 'TASKPAY.COM operates strictly two earning categories: (1) completing approved digital assignments and research-assistance tasks, and (2) completing verified sponsored or educational video campaigns. We do not sell paid training packages or promise guaranteed investment returns.',
    link: { to: '/how-it-works', label: 'How It Works' },
  },
  {
    category: 'Getting Started',
    q: 'Is registration free and how long does approval take?',
    a: 'Creating a student account is free. Verify your email immediately after signing up. When manual approval is enabled, administrators review new accounts to prevent duplicate registrations before full earning features unlock.',
    link: { to: '/legal/account-registration-and-eligibility-policy', label: 'Eligibility Policy' },
  },
  {
    category: 'Assignments',
    q: 'Does TASKPAY.COM allow exam cheating or completing graded coursework for others?',
    a: 'No. TASKPAY.COM strictly prohibits impersonation, plagiarism, examination cheating, and dishonest completion of assessed academic work on behalf of another person. Violations lead to rejection without payment and account suspension.',
    link: { to: '/legal/academic-integrity-policy', label: 'Academic Integrity Policy' },
  },
  {
    category: 'Assignments',
    q: 'What file types can I upload for an assignment?',
    a: 'Supported formats include PDF, DOC, DOCX, JPG, JPEG, and PNG within the maximum upload file size configured in platform settings. Files must be readable, original, and free of password locks.',
    link: { to: '/legal/task-submission-policy', label: 'Task Submission Policy' },
  },
  {
    category: 'Videos',
    q: 'If I simply click and open a video link, do I get paid automatically?',
    a: 'No. Opening a video link never guarantees payment. Rewards are earned only when all configured viewing duration, engagement, and verification requirements are satisfied and the completion record receives authorised approval.',
    link: { to: '/legal/video-verification-policy', label: 'Video Verification Policy' },
  },
  {
    category: 'Wallet & Withdrawals',
    q: 'What is the difference between Pending Rewards, Available Balance, Approved Withdrawal, and Paid?',
    a: 'Pending Rewards are awaiting review and cannot be withdrawn. Available Balance holds approved, released funds you may request to withdraw. An Approved Withdrawal has passed internal review but is NOT yet transferred. A withdrawal is marked Paid ONLY after the payout completes with a verified payment reference.',
    link: { to: '/legal/payment-policy', label: 'Payment Policy' },
  },
  {
    category: 'Wallet & Withdrawals',
    q: 'Which withdrawal methods are supported?',
    a: 'Supported methods (when enabled in platform settings) include M-Pesa, Airtel Money, and Bank Transfer. Minimum/maximum limits, daily limits, applicable fees, and target processing times are displayed transparently on the Withdrawals page.',
    link: { to: '/legal/withdrawal-policy', label: 'Withdrawal Policy' },
  },
  {
    category: 'Wallet & Withdrawals',
    q: 'What happens if I enter the wrong phone number or bank account on a withdrawal?',
    a: 'If the request is still Pending, cancel it immediately in Withdrawals and resubmit. If an external transfer fails (e.g., unregistered number), funds are reversed to your wallet. If funds are successfully delivered to an active wrong account, recovery is not guaranteed.',
    link: { to: '/legal/incorrect-payment-details-policy', label: 'Incorrect Payment Details Policy' },
  },
  {
    category: 'Referrals',
    q: 'When do I earn a referral commission?',
    a: 'Referral commissions are never paid for link clicks or unverified signups. Both accounts must be genuine, distinct individuals; the referred account must verify and satisfy required qualifying conditions; and the referral must receive administrative approval.',
    link: { to: '/legal/referral-programme-policy', label: 'Referral Programme Policy' },
  },
  {
    category: 'Privacy & Appeals',
    q: 'How do I appeal a rejected submission or file a formal complaint?',
    a: 'Signed-in students can use Support Tickets inside their dashboard. Visitors or locked accounts can use /appeal or /submit-complaint and include exact submission, campaign, or withdrawal references for impartial review.',
    link: { to: '/appeal', label: 'Appeal a Decision' },
  },
  {
    category: 'Privacy & Appeals',
    q: 'How is my personal data protected?',
    a: 'Accounts are protected through authentication, role-based database rules, encrypted transport, and immutable audit/ledger logs. Read our Privacy Policy and Personal Data Protection Policy for details, including applicable Kenyan Data Protection Act, 2019 principles.',
    link: { to: '/legal/privacy-policy', label: 'Privacy Policy' },
  },
];

export function FaqPage() {
  const { settings } = usePlatform();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <PageHeader
        title="Frequently Asked Questions"
        subtitle="Straightforward answers about student accounts, assignments, academic integrity, video verification, wallets, withdrawals, referrals, and policies."
      />

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div
              key={item.q}
              className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? null : idx)}
                className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-white/[0.02]"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00D98B]">
                    {item.category}
                  </span>
                  <h2 className="text-sm sm:text-base font-semibold text-[#F8FAFC] mt-0.5">
                    {item.q}
                  </h2>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#94A3B8] shrink-0 transition-transform ${
                    isOpen ? 'rotate-180 text-[#00D98B]' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-6 pb-5 pt-1 text-sm text-[#CBD5E1] leading-relaxed border-t border-white/[0.06] space-y-3">
                  <p>{item.a}</p>
                  {item.link && (
                    <Link
                      to={item.link.to}
                      className="inline-block text-xs font-semibold text-[#38BDF8] hover:underline"
                    >
                      Read: {item.link.label} →
                    </Link>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <HelpCircle className="w-5 h-5 text-[#38BDF8] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-[#F8FAFC]">Still have a question?</h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Reach our support team via {settings.supportEmail} or browse all 80 policies.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link
            to="/legal"
            className="px-4 py-2 rounded-xl border border-white/[0.1] text-xs font-semibold text-[#F8FAFC] hover:bg-white/[0.05] whitespace-nowrap"
          >
            Legal Centre
          </Link>
          <Link
            to="/contact"
            className="px-4 py-2 rounded-xl bg-[#00D98B] text-[#050A12] text-xs font-semibold hover:bg-[#0be897] whitespace-nowrap"
          >
            Contact Support
          </Link>
        </div>
      </div>
    </div>
  );
}
