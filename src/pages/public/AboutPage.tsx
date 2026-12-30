import React from 'react';
import { ABOUT_IMAGE } from '../../lib/constants';
import { PageHeader, SafeImage } from '../../components/UIPrimitives';

export function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <PageHeader
        title="About TASKPAY.COM"
        subtitle="Built as a dedicated client earning and task platform focused on integrity, transparent ledger accounting, and practical digital work."
      />

      <div className="rounded-2xl overflow-hidden border border-white/[0.08] max-h-[420px]">
        <SafeImage src={ABOUT_IMAGE} alt="Clients collaborating on digital assignments" className="w-full h-full object-cover" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm text-[#94A3B8] leading-relaxed">
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-[#F8FAFC]">Our Mission</h2>
          <p>
            TASKPAY.COM gives registered clients structured opportunities to earn rewards through legitimate digital tasks and verified sponsored or educational video campaigns — without paid training packages, misleading promises, or fabricated metrics.
          </p>
          <p>
            Every earning workflow is backed by real database records, explicit reviewer verification, and permanent audit logs so both clients and platform administrators have complete clarity.
          </p>
        </div>
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-[#F8FAFC]">Academic Integrity & Fairness</h2>
          <p>
            We prohibit plagiarism, impersonation, and dishonest submission of assessed academic coursework. Assignments published on TASKPAY.COM focus on research assistance, formatting, transcription, data entry, surveys, and digital content operations.
          </p>
          <p>
            Wallet balances are controlled exclusively through auditable ledger transactions, protecting clients against lost credits and preventing unauthorized balance changes.
          </p>
        </div>
      </div>
    </div>
  );
}
