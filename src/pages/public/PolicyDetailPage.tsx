import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronRight,
  FileText,
  Mail,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { PlatformPolicy } from '../../lib/types';
import {
  DEFAULT_PLATFORM_POLICIES,
  POLICY_CATEGORY_MAP,
  loadPublishedPolicies,
} from '../../lib/policies';
import { DEFAULT_LEGAL_REVIEW_NOTE, parsePolicyContent } from '../../lib/policyTypes';
import { formatDate } from '../../lib/constants';
import { usePlatform } from '../../contexts/PlatformContext';
import { EmptyState } from '../../components/UIPrimitives';

export function PolicyDetailPage({ overrideSlug }: { overrideSlug?: string }) {
  const params = useParams();
  const slug = overrideSlug || params.slug || '';
  const { settings } = usePlatform();

  const [policies, setPolicies] = useState<PlatformPolicy[]>(DEFAULT_PLATFORM_POLICIES);
  const [tocOpenMobile, setTocOpenMobile] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    let mounted = true;
    void loadPublishedPolicies().then((list) => {
      if (mounted) setPolicies(list);
    });
    return () => {
      mounted = false;
    };
  }, [slug]);

  const policyIndex = policies.findIndex((p) => p.slug === slug);
  const policy = policyIndex >= 0 ? policies[policyIndex] : null;
  const prevPolicy = policyIndex > 0 ? policies[policyIndex - 1] : null;
  const nextPolicy =
    policyIndex >= 0 && policyIndex < policies.length - 1 ? policies[policyIndex + 1] : null;

  useEffect(() => {
    if (policy) {
      document.title = `${policy.title} (${policy.policyId}) — TASKPAY.COM`;
    } else {
      document.title = 'Policy Not Found — TASKPAY.COM';
    }
  }, [policy]);

  const sections = useMemo(() => (policy ? parsePolicyContent(policy.content) : []), [policy]);

  const relatedPolicies = useMemo(() => {
    if (!policy) return [];
    const bySlug = new Map(policies.map((p) => [p.slug, p]));
    const explicit = (policy.relatedSlugs || [])
      .map((s) => bySlug.get(s))
      .filter((item): item is PlatformPolicy => Boolean(item && item.slug !== policy.slug));
    if (explicit.length >= 3) return explicit.slice(0, 6);
    const sameCat = policies.filter(
      (p) => p.category === policy.category && p.slug !== policy.slug && !explicit.some((e) => e.slug === p.slug)
    );
    return [...explicit, ...sameCat].slice(0, 6);
  }, [policy, policies]);

  if (!policy) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <EmptyState
          title="Policy Document Not Found"
          description="This policy link may have been updated, archived, or mistyped. Browse the full Legal & Policies Centre to locate the current document."
          icon={<BookOpen className="w-8 h-8" />}
          action={
            <Link
              to="/legal"
              className="px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold"
            >
              Open Legal & Policies Centre
            </Link>
          }
        />
      </div>
    );
  }

  const category = POLICY_CATEGORY_MAP[policy.category];

  return (
    <article className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8 print-policy">
      {/* Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <nav className="flex items-center gap-2 text-xs text-[#94A3B8] flex-wrap" aria-label="Breadcrumb">
          <Link to="/" className="hover:text-[#F8FAFC]">Home</Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
          <Link to="/legal" className="hover:text-[#F8FAFC]">Legal & Policies Centre</Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
          <Link to={`/legal?category=${policy.category}`} className="hover:text-[#00D98B]">
            {category?.shortLabel || policy.category}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
          <span className="text-[#F8FAFC] truncate max-w-[200px] sm:max-w-none">{policy.title}</span>
        </nav>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-white/[0.06] border border-white/[0.1] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:bg-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          Print Policy
        </button>
      </div>

      {/* Document Header */}
      <header className="bg-[#0D1726] border border-white/[0.09] rounded-3xl p-6 sm:p-10 space-y-5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-mono font-semibold text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/25 px-2.5 py-1 rounded-lg">
            {policy.policyId}
          </span>
          <span className="font-semibold text-[#00D98B] bg-[#00D98B]/10 border border-[#00D98B]/25 px-2.5 py-1 rounded-lg">
            Category {category?.code}: {category?.label}
          </span>
          <span className="text-[#CBD5E1] bg-white/[0.05] border border-white/[0.09] px-2.5 py-1 rounded-lg">
            Version {policy.version}
          </span>
          {policy.requiresReacceptance && (
            <span className="text-amber-200 bg-amber-500/10 border border-amber-500/25 px-2.5 py-1 rounded-lg">
              Requires Explicit Acceptance
            </span>
          )}
        </div>

        <h1 className="tp-section-title text-[#F8FAFC]">
          {policy.title}
        </h1>

        <p className="text-[15px] sm:text-[16px] text-[#CBD5E1] leading-[1.65] max-w-4xl">
          {policy.summary}
        </p>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-white/[0.08] text-xs text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#00D98B]" />
            Effective Date: <strong className="text-[#F8FAFC]">{formatDate(policy.effectiveDate)}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#38BDF8]" />
            Last Updated: <strong className="text-[#F8FAFC]">{formatDate(policy.lastUpdated)}</strong>
          </span>
        </div>

        <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] px-4 py-3 flex items-start gap-2.5 text-xs text-[#94A3B8]">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p>{policy.legalReviewNote || DEFAULT_LEGAL_REVIEW_NOTE}</p>
        </div>
      </header>

      {/* Main Content + Sticky Table of Contents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Table of Contents */}
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-24 no-print">
          <div className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setTocOpenMobile((o) => !o)}
              className="w-full px-5 py-4 flex items-center justify-between text-left border-b border-white/[0.07] lg:cursor-default cursor-pointer"
            >
              <span className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
                Table of Contents
              </span>
              <span className="text-xs text-[#64748B] lg:hidden">
                {tocOpenMobile ? 'Hide' : 'Show'} ({sections.length})
              </span>
            </button>
            <nav
              className={`p-3 space-y-1 max-h-[65vh] overflow-y-auto ${
                tocOpenMobile ? 'block' : 'hidden lg:block'
              }`}
              aria-label="Policy sections"
            >
              {sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  onClick={() => setTocOpenMobile(false)}
                  className="flex items-start gap-2 px-3 py-2 rounded-lg text-xs text-[#94A3B8] hover:text-[#00D98B] hover:bg-white/[0.04] transition-colors leading-snug"
                >
                  <span className="font-mono text-[#64748B] shrink-0">{sec.number}.</span>
                  <span>{sec.heading}</span>
                </a>
              ))}
            </nav>
          </div>
        </aside>

        {/* Policy Body */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-8">
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-3xl p-6 sm:p-10 space-y-9">
            {sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-3.5">
                <h2 className="font-heading text-[19px] sm:text-[21px] font-bold text-[#F8FAFC] flex items-baseline gap-2.5">
                  <span className="text-[#00D98B] num-currency text-[16px]">{sec.number}.</span>
                  <span>{sec.heading}</span>
                </h2>
                {sec.paragraphs.map((para, idx) => (
                  <p key={idx} className="text-[15px] sm:text-[16px] leading-[1.75] text-[#CBD5E1]">
                    {para}
                  </p>
                ))}
                {sec.bullets.length > 0 && (
                  <ul className="space-y-2.5 pl-5 list-disc marker:text-[#00D98B] text-[15px] sm:text-[16px] leading-[1.75] text-[#CBD5E1]">
                    {sec.bullets.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            {/* Contact & Official Reference */}
            <section className="pt-8 border-t border-white/[0.08] space-y-3">
              <h2 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#38BDF8]" />
                Policy Inquiries & Official Contact
              </h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                For questions, clarifications, complaints, or appeals concerning <strong className="text-[#F8FAFC]">{policy.title}</strong> ({policy.policyId}), contact TASKPAY.COM at{' '}
                <a href={`mailto:${settings.supportEmail}`} className="text-[#38BDF8] hover:underline">
                  {settings.supportEmail}
                </a>
                {settings.supportPhone ? ` or ${settings.supportPhone}` : ''}, or use our dedicated online channels:
              </p>
              <div className="flex flex-wrap gap-3 text-xs no-print pt-1">
                <Link to="/contact" className="text-[#00D98B] hover:underline">Contact Support</Link>
                <span aria-hidden="true" className="text-[#64748B]">·</span>
                <Link to="/submit-complaint" className="text-[#00D98B] hover:underline">Submit a Complaint</Link>
                <span aria-hidden="true" className="text-[#64748B]">·</span>
                <Link to="/appeal" className="text-[#00D98B] hover:underline">Appeal a Decision</Link>
                <span aria-hidden="true" className="text-[#64748B]">·</span>
                <Link to="/report-problem" className="text-[#00D98B] hover:underline">Report a Problem</Link>
              </div>
            </section>
          </div>

          {/* Related Policies */}
          {relatedPolicies.length > 0 && (
            <section className="space-y-4 no-print">
              <h2 className="text-lg font-bold text-[#F8FAFC]">Related Policies</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {relatedPolicies.map((rel) => (
                  <Link
                    key={rel.slug}
                    to={`/legal/${rel.slug}`}
                    className="group bg-[#0D1726]/85 border border-white/[0.08] hover:border-[#00D98B]/30 rounded-2xl p-4 space-y-1.5 transition-colors"
                  >
                    <p className="text-[11px] font-mono text-[#38BDF8]">{rel.policyId}</p>
                    <p className="text-sm font-semibold text-[#F8FAFC] group-hover:text-[#00D98B] transition-colors">
                      {rel.title}
                    </p>
                    <p className="text-xs text-[#94A3B8] line-clamp-2">{rel.summary}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Previous / Next Navigation */}
          <nav
            className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 no-print"
            aria-label="Adjacent policy navigation"
          >
            {prevPolicy ? (
              <Link
                to={`/legal/${prevPolicy.slug}`}
                className="bg-[#0D1726]/85 border border-white/[0.08] hover:border-[#38BDF8]/35 rounded-2xl p-5 flex items-center gap-3 transition-colors"
              >
                <ArrowLeft className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64748B]">Previous Policy</p>
                  <p className="text-sm font-semibold text-[#F8FAFC] truncate">{prevPolicy.title}</p>
                </div>
              </Link>
            ) : (
              <div />
            )}

            {nextPolicy ? (
              <Link
                to={`/legal/${nextPolicy.slug}`}
                className="bg-[#0D1726]/85 border border-white/[0.08] hover:border-[#00D98B]/35 rounded-2xl p-5 flex items-center justify-end gap-3 text-right transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[11px] text-[#64748B]">Next Policy</p>
                  <p className="text-sm font-semibold text-[#F8FAFC] truncate">{nextPolicy.title}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#00D98B] shrink-0" />
              </Link>
            ) : (
              <div />
            )}
          </nav>
        </div>
      </div>
    </article>
  );
}
