import React from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/UIPrimitives';

export function HowItWorksPage() {
  const steps = [
    {
      num: '01',
      title: 'Create & Verify Your Student Account',
      body: 'Register with your accurate name, email, phone number, and country. Verify your email address. If manual registration approval is enabled, administrators review your profile before opening full access.',
    },
    {
      num: '02',
      title: 'Complete Approved Assignments',
      body: 'Browse categories such as research assistance, data entry, document formatting, transcription, digital content, and approved surveys. Reserve an assignment, download briefs, and upload PDF, DOC, DOCX, JPG, or PNG deliverables before the deadline.',
    },
    {
      num: '03',
      title: 'Watch Verified Video Campaigns',
      body: 'Start a tracked viewing session. Direct videos measure genuine playback progress and flag forward seeking. Third-party embeds clearly state their timer-assisted or manual review status so verification stays transparent.',
    },
    {
      num: '04',
      title: 'Reviewer Approval & Ledger Credit',
      body: 'Authorized reviewers evaluate every submission and video completion. Once approved, an atomic ledger transaction credits your wallet exactly once with a unique transaction ID.',
    },
    {
      num: '05',
      title: 'Withdraw Verified Earnings',
      body: 'Submit a withdrawal request using M-Pesa, Airtel Money, or Bank Transfer once your balance meets the minimum threshold. Finance reviews your request and marks it Paid only after recording a real payment reference.',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <PageHeader
        title="How It Works"
        subtitle="A transparent end-to-end process built around real verification, fair review, and permanent financial records."
      />

      <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
        {steps.map((s) => (
          <div key={s.num} className="py-8 grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-2 text-sm font-mono font-bold text-[#00D98B]">{s.num}.</div>
            <div className="sm:col-span-10">
              <h2 className="text-lg font-semibold text-[#F8FAFC] mb-2">{s.title}</h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">{s.body}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <Link to="/register" className="px-6 py-3 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#00c47d]">
          Register Now
        </Link>
        <Link to="/assignments" className="px-6 py-3 rounded-xl bg-white/[0.06] border border-white/10 text-[#F8FAFC] text-sm font-medium hover:bg-white/[0.1]">
          Explore Open Tasks
        </Link>
      </div>
    </div>
  );
}
