import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Scale, Search, ShieldCheck } from 'lucide-react';
import { PlatformPolicy, PolicyCategoryKey } from '../../lib/types';
import {
  DEFAULT_PLATFORM_POLICIES,
  POLICY_CATEGORIES,
  POLICY_CATEGORY_MAP,
  loadPublishedPolicies,
} from '../../lib/policies';
import { formatDate } from '../../lib/constants';
import { EmptyState, inputClass } from '../../components/UIPrimitives';

const ACCENT_STYLES: Record<'emerald' | 'blue' | 'purple', string> = {
  emerald: 'text-[#00D98B] border-[#00D98B]/25 bg-[#00D98B]/10',
  blue: 'text-[#38BDF8] border-[#38BDF8]/25 bg-[#38BDF8]/10',
  purple: 'text-[#C4B5FD] border-[#8B5CF6]/25 bg-[#8B5CF6]/10',
};

export function LegalDirectoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCat = (searchParams.get('category') as PolicyCategoryKey | 'all') || 'all';

  const [policies, setPolicies] = useState<PlatformPolicy[]>(DEFAULT_PLATFORM_POLICIES);
  const [loading, setLoading] = useState(true);
  const [queryText, setQueryText] = useState('');
  const [activeCategory, setActiveCategory] = useState<PolicyCategoryKey | 'all'>(
    POLICY_CATEGORY_MAP[initialCat as PolicyCategoryKey] ? initialCat : 'all'
  );

  useEffect(() => {
    document.title = 'Legal & Policies Centre — TASKPAY.COM';
    let mounted = true;
    void loadPublishedPolicies().then((list) => {
      if (mounted) {
        setPolicies(list);
        setLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleCategoryChange = (cat: PolicyCategoryKey | 'all') => {
    setActiveCategory(cat);
    if (cat === 'all') {
      searchParams.delete('category');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ category: cat }, { replace: true });
    }
  };

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: policies.length };
    for (const p of policies) {
      map[p.category] = (map[p.category] || 0) + 1;
    }
    return map;
  }, [policies]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return policies.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.policyId.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q)
      );
    });
  }, [policies, queryText, activeCategory]);

  const grouped = useMemo(() => {
    return POLICY_CATEGORIES.map((cat) => ({
      category: cat,
      items: filtered.filter((p) => p.category === cat.key),
    })).filter((group) => group.items.length > 0);
  }, [filtered]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
      {/* Hero Banner */}
      <section className="glass-panel rounded-3xl p-7 sm:p-10 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 font-heading text-[12px] font-semibold uppercase tracking-wider text-[#00D98B]">
              <Scale className="w-4 h-4" />
              TASKPAY.COM Legal & Governance
            </div>
            <h1 className="tp-section-title text-[#F8FAFC]">
              Legal & Policies Centre
            </h1>
            <p className="text-[15px] sm:text-[16px] text-[#94A3B8] leading-[1.6]">
              Browse all {policies.length} structured platform policies covering general governance, digital assignments, academic integrity, video verification, wallet balances, withdrawals, referrals, data protection, and support procedures.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/faq"
              className="glass-btn px-4 py-2.5 rounded-xl text-sm font-medium text-[#F8FAFC] whitespace-nowrap"
            >
              Read FAQ
            </Link>
            <Link
              to="/submit-complaint"
              className="cta-emerald-glow px-4 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold hover:bg-[#0be897] whitespace-nowrap"
            >
              Submit Complaint
            </Link>
          </div>
        </div>

        {/* Legal review transparency notice */}
        <div className="rounded-2xl bg-[#38BDF8]/8 border border-[#38BDF8]/20 px-4 py-3.5 flex items-start gap-3 text-xs text-[#BAE6FD] leading-relaxed">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#38BDF8]" />
          <p>
            <strong className="font-semibold text-[#F8FAFC]">Drafting & Legal Review Notice:</strong>{' '}
            These documents establish TASKPAY.COM operational rules and reference principles of applicable Kenyan law (including the Data Protection Act, 2019 where applicable). They do not represent external certification or claim attorney endorsement; provisions involving statutory obligations should be reviewed by a qualified Kenyan legal professional before formal commercial reliance.
          </p>
        </div>

        {/* Search */}
        <div className="relative max-w-2xl">
          <Search className="w-4 h-4 text-[#64748B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search policies by title, Policy ID (e.g. TP-FIN-041), or keyword..."
            className={`${inputClass} pl-11`}
            aria-label="Search policies"
          />
        </div>
      </section>

      {/* Category Filters */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => handleCategoryChange('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer border ${
            activeCategory === 'all'
              ? 'bg-[#00D98B]/15 border-[#00D98B]/35 text-[#00D98B]'
              : 'bg-[#0D1726] border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC]'
          }`}
        >
          All Categories ({categoryCounts.all || 0})
        </button>
        {POLICY_CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => handleCategoryChange(cat.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer border ${
              activeCategory === cat.key
                ? ACCENT_STYLES[cat.accent]
                : 'bg-[#0D1726] border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {cat.code}. {cat.shortLabel} ({categoryCounts[cat.key] || 0})
          </button>
        ))}
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
        <p>
          Showing <span className="font-semibold text-[#F8FAFC]">{filtered.length}</span> of{' '}
          {policies.length} published {policies.length === 1 ? 'policy' : 'policies'}
          {loading ? ' · Syncing live updates...' : ''}
        </p>
        {queryText && (
          <button
            type="button"
            onClick={() => setQueryText('')}
            className="text-[#38BDF8] hover:underline cursor-pointer"
          >
            Clear search
          </button>
        )}
      </div>

      {/* Grouped Policy Cards */}
      {grouped.length === 0 ? (
        <EmptyState
          title="No matching policies found"
          description="Try clearing your search term or selecting a different policy category."
          icon={<BookOpen className="w-8 h-8" />}
          action={
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                handleCategoryChange('all');
              }}
              className="px-4 py-2 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold cursor-pointer"
            >
              Show All Policies
            </button>
          }
        />
      ) : (
        <div className="space-y-12">
          {grouped.map(({ category, items }) => (
            <section key={category.key} id={`cat-${category.key}`} className="space-y-5">
              <div className="border-b border-white/[0.08] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <span
                    className={`inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-lg border mb-2 ${ACCENT_STYLES[category.accent]}`}
                  >
                    Category {category.code}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#F8FAFC]">
                    {category.label}
                  </h2>
                  <p className="text-sm text-[#94A3B8] mt-1 max-w-3xl">{category.description}</p>
                </div>
                <span className="text-xs font-medium text-[#64748B] whitespace-nowrap">
                  {items.length} {items.length === 1 ? 'document' : 'documents'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((policy) => (
                  <Link
                    key={policy.slug}
                    to={`/legal/${policy.slug}`}
                    className="group glass-card rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-[#38BDF8]">
                          {policy.policyId}
                        </span>
                        <span className="text-[#64748B]">v{policy.version}</span>
                      </div>
                      <h3 className="tp-card-title text-[#F8FAFC] group-hover:text-[#00D98B] transition-colors">
                        {policy.title}
                      </h3>
                      <p className="text-[13px] text-[#94A3B8] leading-[1.55] line-clamp-3">
                        {policy.summary}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
                      <span className="text-[#64748B]">
                        Updated {formatDate(policy.lastUpdated)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#00D98B]">
                        Read
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
