import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { usePlatform } from '../../contexts/PlatformContext';
import { makeId } from '../../lib/validators';
import { PageHeader, inputClass, labelClass, primaryBtnClass } from '../../components/UIPrimitives';

export type ContactPreset = 'general' | 'problem' | 'complaint' | 'appeal';

const PRESET_CONFIG: Record<
  ContactPreset,
  {
    title: string;
    subtitle: string;
    subjectPrefix: string;
    placeholder: string;
    policyLink: { to: string; label: string };
  }
> = {
  general: {
    title: 'Contact & Support',
    subtitle:
      'Have questions about registration, task reviews, video campaigns, or withdrawals? Send us a message.',
    subjectPrefix: '',
    placeholder: 'Describe how our support team can help you...',
    policyLink: { to: '/legal/customer-support-policy', label: 'Customer Support Policy' },
  },
  problem: {
    title: 'Report a Problem',
    subtitle:
      'Report a broken page, suspicious activity, security concern, impersonation attempt, or prohibited academic misconduct.',
    subjectPrefix: '[Problem Report] ',
    placeholder: 'Include the page URL, date/time, and clear steps describing the issue...',
    policyLink: {
      to: '/legal/security-incident-reporting-policy',
      label: 'Security Incident Reporting Policy',
    },
  },
  complaint: {
    title: 'Submit a Formal Complaint',
    subtitle:
      'File a formal complaint regarding service quality, payout handling, privacy concerns, or reviewer conduct for documented review.',
    subjectPrefix: '[Formal Complaint] ',
    placeholder: 'Explain what happened, relevant reference IDs, and the outcome you request...',
    policyLink: { to: '/legal/complaint-handling-policy', label: 'Complaint Handling Policy' },
  },
  appeal: {
    title: 'Appeal a Decision',
    subtitle:
      'Request an independent secondary review of a rejected assignment, flagged video completion, reversed credit, or account restriction.',
    subjectPrefix: '[Appeal] ',
    placeholder:
      'Include the submission/campaign/withdrawal ID and factual reasons supporting your appeal...',
    policyLink: { to: '/legal/student-appeals-policy', label: 'Student Appeals Policy' },
  },
};

export function ContactPage({ preset = 'general' }: { preset?: ContactPreset }) {
  const { settings, pushToast } = usePlatform();
  const cfg = PRESET_CONFIG[preset];

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    setSent(false);
    document.title = `${cfg.title} — TASKPAY.COM`;
  }, [cfg.title]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      pushToast('Please complete all fields before sending.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const id = makeId('msg');
      const fullSubject = `${cfg.subjectPrefix}${subject.trim()}`.slice(0, 200);
      await setDoc(doc(db, 'contactMessages', id), {
        name: name.trim().slice(0, 120),
        email: email.trim().slice(0, 200),
        subject: fullSubject,
        message: message.trim().slice(0, 2500),
        status: 'new',
        createdAt: new Date().toISOString(),
      });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      pushToast('Your submission has been sent to TASKPAY.COM support.', 'success');
    } catch {
      pushToast('Failed to send message. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-12">
      <div className="lg:col-span-5 space-y-6">
        <PageHeader title={cfg.title} subtitle={cfg.subtitle} />

        <div className="space-y-4 text-sm text-[#94A3B8]">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Support Email</p>
            <p className="text-[#F8FAFC] mt-0.5">{settings.supportEmail}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#64748B]">Support Phone</p>
            <p className="text-[#F8FAFC] mt-0.5">{settings.supportPhone}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#64748B]">Typical Withdrawal Processing</p>
            <p className="text-[#F8FAFC] mt-0.5">{settings.withdrawalProcessingTime}</p>
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.08] text-xs text-[#94A3B8] space-y-2">
          <p>
            Related policy:{' '}
            <Link to={cfg.policyLink.to} className="text-[#38BDF8] hover:underline">
              {cfg.policyLink.label}
            </Link>
          </p>
          <p>
            Signed-in students can also track ticket replies inside{' '}
            <Link to="/dashboard/support" className="text-[#00D98B] hover:underline">
              Student Support Centre
            </Link>
            .
          </p>
        </div>
      </div>

      <div className="lg:col-span-7">
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7">
          {sent ? (
            <div className="py-8 text-center space-y-3">
              <h2 className="text-lg font-bold text-[#00D98B]">Submission Received</h2>
              <p className="text-sm text-[#94A3B8]">
                Our support team has logged your request and will review it shortly.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="text-sm text-[#38BDF8] hover:underline cursor-pointer"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Full name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} required />
                </div>
                <div>
                  <label className={labelClass}>Email address</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} required />
                </div>
              </div>
              <div>
                <label className={labelClass}>Subject / Reference ID</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Submission ID, Withdrawal ID, or Topic"
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className={labelClass}>Details</label>
                <textarea
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={cfg.placeholder}
                  className={inputClass}
                  required
                />
              </div>
              <button type="submit" disabled={submitting} className={primaryBtnClass}>
                {submitting ? 'Submitting...' : 'Submit Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
