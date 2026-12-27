import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { ArrowRight, Briefcase, CheckCircle2, ChevronDown, Lock, MessageSquare, ShieldCheck, Wallet } from 'lucide-react';
import { db } from '../../lib/firebase';
import {
  ABOUT_IMAGE,
  HERO_IMAGE,
  MARKETPLACE_CATEGORIES,
  TASKS_IMAGE,
  VIDEOS_IMAGE,
  formatDate,
  formatMoney,
} from '../../lib/constants';
import { Assignment, Testimonial, VideoCampaign } from '../../lib/types';
import { usePlatform } from '../../contexts/PlatformContext';
import { EmptyState, SafeImage } from '../../components/UIPrimitives';

export function HomePage() {
  const { settings, portalSettings } = usePlatform();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [videos, setVideos] = useState<VideoCampaign[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);

  const siteName = portalSettings.websiteName || settings.siteName || 'TASKPAY.COM';
  const activationFee = portalSettings.activationFeeKes || 50;
  const withdrawalFeePct = portalSettings.withdrawalChargePercent ?? 25;
  const reviewWindowMins = portalSettings.adminReviewWindowMinutes || 90;

  const faqs = [
    {
      q: `How does ${siteName} work for Clients and Workers?`,
      a: 'Clients and students post structured digital tasks with clear budgets, instructions, and deadlines. Verified workers submit competitive proposals, get assigned, deliver completed work inside a protected workflow, and receive approved payouts.',
    },
    {
      q: 'What is the one-time workplace activation fee?',
      a: `Eligible student and service accounts complete a one-time KSh ${activationFee} Paystack-verified workplace activation payment (phone number required) before accessing full earning and marketplace tools. Payments are verified exclusively server-side.`,
    },
    {
      q: 'How are withdrawal transaction deductions calculated?',
      a: `Withdrawal requests deduct the configured ${withdrawalFeePct}% transaction charge transparently before payout confirmation. For example, requesting KSh 1,000 deducts KSh ${(1000 * withdrawalFeePct) / 100} and shows the exact payable balance before you submit.`,
    },
    {
      q: `What is the ${reviewWindowMins}-minute administrative review window?`,
      a: `Once a worker submits completed deliverables, the platform supports a structured ${reviewWindowMins}-minute review window so clients and administrators can verify quality, request corrections, or approve completion with an immutable audit record.`,
    },
    {
      q: 'How does TASKPAY protect user accounts and data?',
      a: 'Authentication, role-based access control, Firestore security rules, Paystack HMAC-SHA512 webhook verification, and encrypted file storage safeguard accounts, transactions, and private TASKPAY CONNECT conversations.',
    },
  ];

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
        // Honest empty states shown gracefully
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
              Unified Digital Tasks, Service Marketplace & Payments
            </p>
            <h1 className="tp-hero-title text-[#F8FAFC] mb-5">
              Work Smarter. Complete Tasks. Earn More.
            </h1>
            <p className="text-[15px] sm:text-[17px] text-[#CBD5E1]/85 leading-[1.65] max-w-xl mb-8">
              {siteName} connects clients, students, agents, and skilled service providers in one secure digital ecosystem — post tasks, review proposals, collaborate via TASKPAY CONNECT, and track server-verified Paystack payments in real time.
            </p>
            <div className="flex flex-wrap items-center gap-3.5">
              <Link
                to="/register"
                className="cta-emerald-glow inline-flex items-center justify-center gap-2 rounded-xl bg-[#00D98B] px-6 py-3.5 text-sm font-semibold text-[#050A12] hover:bg-[#0be897] whitespace-nowrap shrink-0"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/assignments"
                className="glass-btn inline-flex items-center justify-center rounded-xl px-6 py-3.5 text-sm font-semibold text-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                Explore Tasks
              </Link>
            </div>
            <div className="mt-8 pt-6 border-t border-white/[0.09] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#CBD5E1]/75">
              <span>Paystack-Verified Payments</span>
              <span aria-hidden="true">·</span>
              <span>Role-Protected Workplaces</span>
              <span aria-hidden="true">·</span>
              <span>Real-Time TASKPAY CONNECT</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="glass-panel relative w-full rounded-2xl overflow-hidden min-h-[300px] p-1.5">
              <div className="relative w-full h-full rounded-[calc(1rem-6px)] overflow-hidden">
                <SafeImage
                  src={HERO_IMAGE}
                  alt="Professionals and students collaborating inside the TASKPAY.COM digital task platform"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050A12]/88 via-[#050A12]/25 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-6">
                  <p className="text-sm font-semibold text-[#F8FAFC]">
                    One Unified Workspace for Clients, Workers & Students
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-1">
                    Track posted tasks, proposals, deliverables, {reviewWindowMins}-minute quality reviews, and verified payouts end-to-end.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dual How It Works — Clients & Workers */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mb-12">
          <h2 className="tp-section-title text-[#F8FAFC] mb-3">
            How {siteName} Works
          </h2>
          <p className="text-[15px] sm:text-[16px] text-[#94A3B8] leading-[1.6]">
            Clear, auditable workflows designed for both task requesters and skilled service providers.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="glass-panel rounded-2xl p-7">
            <h3 className="tp-card-title text-[#00D98B] mb-5">For Clients & Students</h3>
            <ol className="space-y-4">
              {[
                { num: '01', title: 'Post Your Task', desc: 'Specify title, category, instructions, budget, deadline, and supporting file attachments.' },
                { num: '02', title: 'Compare Proposals', desc: 'Review verified worker offers, delivery timelines, and cover messages inside your portal.' },
                { num: '03', title: 'Track & Collaborate', desc: 'Monitor progress from Job Started to Work Submitted via real-time TASKPAY CONNECT.' },
                { num: '04', title: 'Review & Approve', desc: 'Request revisions if needed or approve completed work with permanent audit tracking.' },
              ].map((s) => (
                <li key={s.num} className="flex items-start gap-4">
                  <span className="num-currency text-xs font-bold text-[#00D98B] mt-1 shrink-0">{s.num}</span>
                  <div>
                    <p className="text-sm font-semibold text-[#F8FAFC]">{s.title}</p>
                    <p className="text-sm text-[#94A3B8] mt-0.5 leading-relaxed">{s.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link to="/register?type=client" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#00D98B] hover:underline">
              Create Client Account <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="glass-panel rounded-2xl p-7">
            <h3 className="tp-card-title text-[#38BDF8] mb-5">For Workers & Service Providers</h3>
            <ol className="space-y-4">
              {[
                { num: '01', title: 'Activate Your Account', desc: 'Register as a Worker, verify your email, and activate workplace access cleanly.' },
                { num: '02', title: 'Browse & Bid', desc: 'Find open marketplace tasks matching your skills and submit clear pricing proposals.' },
                { num: '03', title: 'Deliver Quality Work', desc: 'Start assigned tasks, upload deliverables securely, and address revision notes quickly.' },
                { num: '04', title: 'Earn & Withdraw', desc: `Track approved earnings and request Paystack withdrawals with a transparent ${withdrawalFeePct}% deduction preview.` },
              ].map((s) => (
                <li key={s.num} className="flex items-start gap-4">
                  <span className="num-currency text-xs font-bold text-[#38BDF8] mt-1 shrink-0">{s.num}</span>
                  <div>
                    <p className="text-sm font-semibold text-[#F8FAFC]">{s.title}</p>
                    <p className="text-sm text-[#94A3B8] mt-0.5 leading-relaxed">{s.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link to="/register?type=worker" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#38BDF8] hover:underline">
              Become a Worker <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Services & Task Categories */}
      <section className="glass-band py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="tp-section-title text-[#F8FAFC] mb-2">Services & Task Categories</h2>
            <p className="text-[15px] text-[#94A3B8]">
              Structured digital categories supporting academic assistance, business workflows, research, and verified media tasks.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {MARKETPLACE_CATEGORIES.map((category) => (
              <Link
                key={category}
                to="/assignments"
                className="glass-card rounded-xl p-4 text-sm font-medium text-[#E2E8F0] hover:text-[#00D98B] transition-colors flex items-center gap-2.5"
              >
                <Briefcase className="w-4 h-4 text-[#00D98B] shrink-0" />
                <span className="leading-snug">{category}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Dual Earning Tracks */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="glass-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="h-56 overflow-hidden">
            <SafeImage src={TASKS_IMAGE} alt="Digital assignment marketplace desk" className="w-full h-full object-cover" />
          </div>
          <div className="p-7 flex-1 flex flex-col justify-between">
            <div>
              <h3 className="tp-card-title text-[#F8FAFC] mb-2">Task Marketplace & Assignments</h3>
              <p className="text-[15px] text-[#CBD5E1]/80 leading-[1.6] mb-5">
                Post custom tasks or complete structured research assistance, data entry, document formatting, and transcription assignments with clear deadlines and verified rewards.
              </p>
            </div>
            <Link to="/assignments" className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#00D98B] hover:underline">
              Explore tasks <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div className="glass-panel rounded-2xl overflow-hidden flex flex-col">
          <div className="h-56 overflow-hidden">
            <SafeImage src={VIDEOS_IMAGE} alt="Verified video campaign player" className="w-full h-full object-cover" />
          </div>
          <div className="p-7 flex-1 flex flex-col justify-between">
            <div>
              <h3 className="tp-card-title text-[#F8FAFC] mb-2">Verified Video Campaigns</h3>
              <p className="text-[15px] text-[#CBD5E1]/80 leading-[1.6] mb-5">
                Sponsored and educational video campaigns with transparent viewing verification, minimum duration rules, and anti-skip tracking prior to reviewer approval.
              </p>
            </div>
            <Link to="/videos" className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#38BDF8] hover:underline">
              Explore video campaigns <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Platform Features & Payment Security */}
      <section className="glass-band py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="tp-section-title text-[#F8FAFC] mb-3">Payment & Security Architecture</h2>
            <p className="text-[15px] text-[#94A3B8] leading-[1.6]">
              Every financial event is verified server-side and recorded in permanent audit logs — never trusted solely to the browser.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: Wallet,
                accent: 'text-[#00D98B]',
                title: `KSh ${activationFee} Activation`,
                body: 'One-time Paystack-verified workplace activation linked to your phone number before accessing earning tools.',
              },
              {
                icon: CheckCircle2,
                accent: 'text-[#38BDF8]',
                title: `${withdrawalFeePct}% Deduction Preview`,
                body: 'Withdrawals show gross request, transaction charge, and exact net payable amount upfront before confirmation.',
              },
              {
                icon: Lock,
                accent: 'text-[#8B5CF6]',
                title: 'HMAC-SHA512 Webhooks',
                body: 'All Paystack payment notifications validate cryptographic signatures and idempotency keys to prevent duplicates.',
              },
              {
                icon: MessageSquare,
                accent: 'text-[#00D98B]',
                title: 'TASKPAY CONNECT',
                body: 'Private participant-scoped real-time messaging connecting clients, workers, agents, and authorized support.',
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="glass-card rounded-2xl p-6">
                  <Icon className={`w-5 h-5 ${f.accent} mb-4`} />
                  <h3 className="tp-card-title text-[#F8FAFC] mb-2">{f.title}</h3>
                  <p className="text-sm text-[#94A3B8] leading-relaxed">{f.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live Open Assignments from Firestore */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="tp-section-title text-[#F8FAFC]">Open Tasks & Assignments</h2>
            <p className="text-[15px] text-[#94A3B8] mt-1">Live published opportunities currently accepting applications.</p>
          </div>
          <Link to="/assignments" className="text-sm font-semibold text-[#00D98B] hover:underline whitespace-nowrap">
            View all tasks
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-[#94A3B8]">Loading published assignments...</p>
        ) : assignments.length === 0 ? (
          <EmptyState
            title="No open tasks published yet"
            description="When clients or administrators publish new tasks, they appear here automatically. Create an account to post a task or receive updates."
            action={
              <Link to="/register" className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold">
                Create Account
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

      {/* Live Video Campaigns */}
      {videos.length > 0 && (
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
        </section>
      )}

      {/* Why Choose Section */}
      <section className="glass-band py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-5">
            <div className="glass-panel h-full rounded-2xl overflow-hidden min-h-[280px] p-1.5">
              <div className="h-full w-full rounded-[calc(1rem-6px)] overflow-hidden">
                <SafeImage src={ABOUT_IMAGE} alt="Students and professionals collaborating" className="w-full h-full object-cover" />
              </div>
            </div>
          </div>
          <div className="lg:col-span-7 flex flex-col justify-center">
            <h2 className="tp-section-title text-[#F8FAFC] mb-6">
              Why Clients & Workers Trust {siteName}
            </h2>
            <div className="divide-y divide-white/[0.08]">
              {[
                { title: 'Structured Task Lifecycle', body: 'Every marketplace task progresses transparently through Published → Proposal Accepted → In Progress → Submitted → Review → Approved → Completed.' },
                { title: 'Strict Role Separation', body: 'Clients, Workers, Agents, Students, and authorized staff operate inside dedicated permission-guarded workplaces.' },
                { title: 'Immutable Audit Trail', body: 'Approvals, rejections, corrections, payments, and account status changes are permanently recorded for accountability.' },
                { title: 'Kenyan Law & Data Protection', body: 'Policies align with applicable laws of Kenya including the Data Protection Act, 2019, and clear academic integrity rules.' },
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
          <h2 className="tp-section-title text-[#F8FAFC]">Community Voices</h2>
          <p className="text-[15px] text-[#94A3B8] mt-1">
            Only genuine testimonials submitted by verified members and approved by administrators are shown here.
          </p>
        </div>

        {testimonials.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-sm text-[#CBD5E1]/85 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
            <p>
              No approved testimonials have been published yet. Verified clients, workers, and students can share real feedback after completing tasks or withdrawals.
            </p>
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
          {faqs.map((item, idx) => (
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
            <h2 className="tp-section-title text-[#F8FAFC] mb-2">Ready to work smarter?</h2>
            <p className="text-[15px] sm:text-[16px] text-[#CBD5E1]/85 max-w-xl leading-[1.6]">
              Join {siteName} as a Client, Worker, or Student and operate inside one transparent, verified platform.
            </p>
          </div>
          <div className="relative flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/register"
              className="cta-emerald-glow px-6 py-3 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#0be897] whitespace-nowrap"
            >
              Get Started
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
