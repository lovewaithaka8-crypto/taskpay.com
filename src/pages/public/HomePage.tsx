import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { db } from '../../lib/firebase';
import { ABOUT_IMAGE, HERO_IMAGE, TASKS_IMAGE, VIDEOS_IMAGE, formatDate, formatMoney } from '../../lib/constants';
import { Assignment, Testimonial, VideoCampaign } from '../../lib/types';
import { usePlatform } from '../../contexts/PlatformContext';
import { EmptyState, SafeImage } from '../../components/UIPrimitives';

const FAQS = [
  {
    q: 'How do students earn money on TASKPAY.COM?',
    a: 'There are exactly two earning categories: completing approved digital assignments (such as research assistance, data entry, formatting, and transcription) and completing verified sponsored or educational video campaigns.',
  },
  {
    q: 'Are there any training purchases or paid membership fees?',
    a: 'No. Registration is free and TASKPAY.COM does not sell training packages or require upfront deposits to access available tasks.',
  },
  {
    q: 'When are rewards credited to my wallet?',
    a: 'Rewards are credited only after an authorized reviewer verifies and approves your assignment submission or video completion record. Opening a video link alone never generates credit.',
  },
  {
    q: 'How do withdrawals work?',
    a: 'Once your available balance meets the minimum withdrawal threshold, you can submit a withdrawal request via M-Pesa, Airtel Money, or Bank Transfer. Finance confirms the payment reference before marking the payout as Paid.',
  },
  {
    q: 'Does TASKPAY.COM support academic dishonesty?',
    a: 'No. We strictly prohibit plagiarism, exam impersonation, or dishonest submission of assessed academic coursework.',
  },
];

export function HomePage() {
  const { settings } = usePlatform();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [videos, setVideos] = useState<VideoCampaign[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadPublic() {
      try {
        const [aSnap, vSnap, tSnap] = await Promise.all([
          getDocs(query(collection(db, 'assignments'), where('status', '==', 'open'), limit(4))),
          getDocs(query(collection(db, 'videoCampaigns'), where('status', '==', 'active'), limit(4))),
          getDocs(query(collection(db, 'testimonials'), where('approved', '==', true), limit(3))),
        ]);
        if (!active) return;
        setAssignments(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) })));
        setVideos(vSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCampaign, 'id'>) })));
        setTestimonials(tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Testimonial, 'id'>) })));
      } catch {
        // Public empty state shown gracefully
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadPublic();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="relative">
      {/* Hero section */}
      <section className="relative border-b border-white/[0.07] overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center relative">
            {/* Soft emerald glow behind main hero heading and CTA buttons */}
            <div
              className="tp-hero-halo pointer-events-none absolute -top-12 -left-16 w-[115%] max-w-[600px] h-[360px] rounded-full -z-10"
              style={{
                background:
                  'radial-gradient(ellipse at 32% 45%, rgba(0, 217, 139, 0.24) 0%, rgba(56, 189, 248, 0.09) 42%, transparent 72%)',
                filter: 'blur(54px)',
              }}
              aria-hidden="true"
            />
            <p className="font-heading text-[13px] font-semibold text-[#00D98B] tracking-wide mb-4">
              Verified Student Earning Platform
            </p>
            <h1 className="tp-hero-title text-[#F8FAFC] mb-5">
              Complete Tasks. Watch Videos. Earn Rewards.
            </h1>
            <p className="text-[15px] sm:text-[17px] text-[#CBD5E1]/85 leading-[1.65] max-w-xl mb-8">
              {settings.siteName} connects registered students with approved digital assignments and verified video campaigns, backed by an auditable wallet ledger and transparent withdrawals.
            </p>
            <div className="flex flex-wrap items-center gap-3.5">
              <Link
                to="/register"
                className="cta-emerald-glow inline-flex items-center justify-center gap-2 rounded-xl bg-[#00D98B] px-6 py-3.5 text-sm font-semibold text-[#050A12] hover:bg-[#0be897] whitespace-nowrap shrink-0"
              >
                Register Student Account
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="glass-btn inline-flex items-center justify-center rounded-xl px-6 py-3.5 text-sm font-semibold text-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                Student Sign In
              </Link>
            </div>
            <div className="mt-8 pt-6 border-t border-white/[0.09] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#CBD5E1]/75">
              <span>Two Earning Categories Only</span>
              <span aria-hidden="true">·</span>
              <span>Reviewer-Verified Credits</span>
              <span aria-hidden="true">·</span>
              <span>{settings.currency} Payout Support</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="glass-panel relative w-full rounded-2xl overflow-hidden min-h-[300px] p-1.5">
              <div className="relative w-full h-full rounded-[calc(1rem-6px)] overflow-hidden">
                <SafeImage
                  src={HERO_IMAGE}
                  alt="University student completing approved digital assignments on TASKPAY.COM"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050A12]/88 via-[#050A12]/25 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-6">
                  <p className="text-sm font-semibold text-[#F8FAFC]">
                    Transparent student workspace
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-1">
                    Track every submission, playback verification record, and ledger payout from one dashboard.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mb-12">
          <h2 className="tp-section-title text-[#F8FAFC] mb-3">
            How TASKPAY.COM Works
          </h2>
          <p className="text-[15px] sm:text-[16px] text-[#94A3B8] leading-[1.6]">
            Every earning action passes through identity verification, review, and an auditable financial ledger before funds become withdrawable.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            { num: '01', title: 'Register & Verify', desc: 'Create your free student account, verify your email address, and get approved to start earning.' },
            { num: '02', title: 'Choose Tasks or Videos', desc: 'Browse open digital assignments or active educational and sponsored video campaigns.' },
            { num: '03', title: 'Verification & Review', desc: 'Submit completed files or verified viewing sessions for quality evaluation.' },
            { num: '04', title: 'Ledger Credit & Payout', desc: 'Approved rewards credit your wallet ledger for withdrawal via M-Pesa, Airtel Money, or bank.' },
          ].map((step) => (
            <div key={step.num} className="glass-card rounded-2xl p-6">
              <p className="text-[12px] num-currency font-semibold text-[#00D98B] mb-3">{step.num}.</p>
              <h3 className="tp-card-title text-[#F8FAFC] mb-2">{step.title}</h3>
              <p className="text-[15px] text-[#CBD5E1]/80 leading-[1.6]">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Dual Earning Tracks */}
      <section className="glass-band py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="glass-panel rounded-2xl overflow-hidden flex flex-col">
            <div className="h-56 overflow-hidden">
              <SafeImage src={TASKS_IMAGE} alt="Digital assignment marketplace desk" className="w-full h-full object-cover" />
            </div>
            <div className="p-7 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="tp-card-title text-[#F8FAFC] mb-2">Available Assignments</h3>
                <p className="text-[15px] text-[#CBD5E1]/80 leading-[1.6] mb-5">
                  Research assistance, data entry, document formatting, transcription, digital content tasks, and approved research surveys with clear deadlines and fixed rewards.
                </p>
              </div>
              <Link to="/assignments" className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#00D98B] hover:underline">
                Browse assignments
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden flex flex-col">
            <div className="h-56 overflow-hidden">
              <SafeImage src={VIDEOS_IMAGE} alt="Verified video campaign player" className="w-full h-full object-cover" />
            </div>
            <div className="p-7 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="tp-card-title text-[#F8FAFC] mb-2">Watch Videos and Earn</h3>
                <p className="text-[15px] text-[#CBD5E1]/80 leading-[1.6] mb-5">
                  Sponsored and educational video campaigns with transparent viewing verification, minimum duration rules, and anti-skip tracking prior to reviewer approval.
                </p>
              </div>
              <Link to="/videos" className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#38BDF8] hover:underline">
                Explore video campaigns
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Live Assignments from Firestore */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="tp-section-title text-[#F8FAFC]">Open Assignments</h2>
            <p className="text-[15px] text-[#94A3B8] mt-1">Live opportunities currently accepting student submissions.</p>
          </div>
          <Link to="/assignments" className="text-sm font-semibold text-[#00D98B] hover:underline whitespace-nowrap">
            View all tasks
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-[#94A3B8]">Loading published assignments...</p>
        ) : assignments.length === 0 ? (
          <EmptyState
            title="No open assignments published yet"
            description="Assignments published by administrators will appear here automatically. Register now to be notified when new tasks go live."
            action={
              <Link to="/register" className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold">
                Create Student Account
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {assignments.map((task) => (
              <div key={task.id} className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-[#94A3B8] mb-2">
                    {task.category}
                    <span aria-hidden="true"> · </span>
                    Deadline {formatDate(task.deadline)}
                  </p>
                  <h3 className="tp-card-title text-[#F8FAFC] mb-2">{task.title}</h3>
                  <p className="text-[15px] text-[#CBD5E1]/80 line-clamp-2">{task.description}</p>
                </div>
                <div className="flex items-center justify-between pt-4 border-t border-white/[0.08]">
                  <span className="num-currency text-[16px] font-bold text-[#00D98B]">
                    {formatMoney(task.rewardAmount, task.currency)}
                  </span>
                  <Link to="/login" className="text-sm font-medium text-[#F8FAFC] hover:text-[#00D98B]">
                    Sign in to apply
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Live Video Campaigns from Firestore */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="tp-section-title text-[#F8FAFC]">Active Video Campaigns</h2>
            <p className="text-[15px] text-[#94A3B8] mt-1">Sponsored and educational campaigns open for verified viewing.</p>
          </div>
          <Link to="/videos" className="text-sm font-semibold text-[#38BDF8] hover:underline whitespace-nowrap">
            View all videos
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-[#94A3B8]">Loading active video campaigns...</p>
        ) : videos.length === 0 ? (
          <EmptyState
            title="No active video campaigns right now"
            description="When administrators publish verified video campaigns, they will appear here with duration requirements and reward amounts."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {videos.map((v) => (
              <div key={v.id} className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-[#94A3B8] mb-2">
                    {v.requiredWatchSeconds}s required
                    <span aria-hidden="true"> · </span>
                    {v.verificationMode.replace(/_/g, ' ')}
                  </p>
                  <h3 className="tp-card-title text-[#F8FAFC] mb-2">{v.title}</h3>
                  <p className="text-[15px] text-[#CBD5E1]/80 line-clamp-2">{v.description || 'Verified viewing campaign'}</p>
                </div>
                <div className="flex items-center justify-between pt-4 border-t border-white/[0.08]">
                  <span className="num-currency text-[16px] font-bold text-[#38BDF8]">
                    {formatMoney(v.rewardAmount, v.currency)}
                  </span>
                  <Link to="/login" className="text-sm font-medium text-[#F8FAFC] hover:text-[#38BDF8]">
                    Sign in to watch
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Why Choose TASKPAY */}
      <section className="glass-band py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-5">
            <div className="glass-panel h-full rounded-2xl overflow-hidden min-h-[280px] p-1.5">
              <div className="h-full w-full rounded-[calc(1rem-6px)] overflow-hidden">
                <SafeImage src={ABOUT_IMAGE} alt="Students collaborating inside modern library" className="w-full h-full object-cover" />
              </div>
            </div>
          </div>
          <div className="lg:col-span-7 flex flex-col justify-center">
            <h2 className="tp-section-title text-[#F8FAFC] mb-6">
              Why Students Choose TASKPAY.COM
            </h2>
            <div className="divide-y divide-white/[0.08]">
              {[
                { title: 'Immutable Financial Ledger', body: 'Every reward, referral bonus, withdrawal, and adjustment carries a unique transaction ID and audit record preventing duplicate credits.' },
                { title: 'Honest Video Verification', body: 'Playback tracking distinguishes real HTML5 playback telemetry from third-party embeds requiring manual verification.' },
                { title: 'Protected Payout Confirmations', body: 'Withdrawals are marked Paid only after finance confirms an actual payment reference such as an M-Pesa transaction code.' },
                { title: 'Dedicated Review Workflows', body: 'Structured evaluation steps for assignments, videos, payouts, and student support help keep decisions fair and timely.' },
              ].map((item) => (
                <div key={item.title} className="py-5 first:pt-0 last:pb-0">
                  <h3 className="tp-card-title text-[#F8FAFC] mb-1">{item.title}</h3>
                  <p className="text-[15px] text-[#94A3B8] leading-[1.6]">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Genuine Approved Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mb-8">
          <h2 className="tp-section-title text-[#F8FAFC]">Student Voices</h2>
          <p className="text-[15px] text-[#94A3B8] mt-1">
            Only genuine testimonials submitted by verified students and approved by administrators appear here.
          </p>
        </div>

        {testimonials.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-sm text-[#CBD5E1]/85">
            No approved student testimonials have been published yet. Verified students can share feedback from their dashboard once they complete tasks or withdrawals.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonials.map((t) => (
              <blockquote key={t.id} className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-4">
                <p className="text-sm text-[#CBD5E1] leading-relaxed">“{t.quote}”</p>
                <footer className="text-xs text-[#94A3B8]">
                  <strong className="text-[#F8FAFC]">{t.authorName}</strong>
                  {t.institution && <> · {t.institution}</>}
                </footer>
              </blockquote>
            ))}
          </div>
        )}
      </section>

      {/* FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <h2 className="tp-section-title text-[#F8FAFC] mb-8">Frequently Asked Questions</h2>
        <div className="glass-panel rounded-2xl px-6 sm:px-8 divide-y divide-white/[0.08]">
          {FAQS.map((item, idx) => (
            <div key={item.q}>
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
              >
                <span className="text-sm sm:text-base font-medium text-[#F8FAFC]">{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#94A3B8] shrink-0 transition-transform ${
                    openFaq === idx ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaq === idx && (
                <p className="pb-5 text-sm text-[#CBD5E1]/85 leading-relaxed max-w-3xl">{item.a}</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <div className="glass-panel relative overflow-hidden rounded-2xl p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div
            className="pointer-events-none absolute -top-20 -right-16 w-[380px] h-[280px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(0, 217, 139, 0.18) 0%, rgba(139, 92, 246, 0.08) 48%, transparent 74%)',
              filter: 'blur(48px)',
            }}
            aria-hidden="true"
          />
          <div className="relative">
            <h2 className="tp-section-title text-[#F8FAFC] mb-2">Ready to get started?</h2>
            <p className="text-[15px] sm:text-[16px] text-[#CBD5E1]/85 max-w-xl leading-[1.6]">
              Create your free student account to access approved assignments, verified video campaigns, and transparent withdrawals.
            </p>
          </div>
          <div className="relative flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/register"
              className="cta-emerald-glow px-6 py-3 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#0be897] whitespace-nowrap"
            >
              Register Now
            </Link>
            <Link
              to="/contact"
              className="glass-btn px-6 py-3 rounded-xl text-[#F8FAFC] text-sm font-medium whitespace-nowrap"
            >
              Contact Support
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
