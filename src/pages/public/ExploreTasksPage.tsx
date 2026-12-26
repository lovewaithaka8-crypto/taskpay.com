import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Search } from 'lucide-react';
import { db } from '../../lib/firebase';
import { ASSIGNMENT_CATEGORIES, formatDate, formatMoney } from '../../lib/constants';
import { Assignment } from '../../lib/types';
import { EmptyState, LoadingRows, PageHeader, inputClass } from '../../components/UIPrimitives';

export function ExploreTasksPage() {
  const [items, setItems] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(
          query(collection(db, 'assignments'), where('status', '==', 'open'), limit(100))
        );
        if (!active) return;
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) })));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filtered = items.filter((t) => {
    const matchesCat = category === 'all' || t.category === category;
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <PageHeader
        title="Explore Available Assignments"
        subtitle="Browse open digital tasks published by TASKPAY.COM administrators. Sign in to reserve tasks and submit completed work."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, keyword, or category..."
            className={`${inputClass} pl-10`}
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
          <option value="all">All categories</option>
          {ASSIGNMENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching open assignments"
          description="Published assignments will appear here automatically. Check back soon or create an account to receive alerts."
          action={
            <Link to="/register" className="px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold">
              Create Student Account
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((task) => (
            <div key={task.id} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs text-[#94A3B8] mb-2">
                  {task.category}
                  <span aria-hidden="true"> · </span>
                  Due {formatDate(task.deadline)}
                  {task.maxSubmissions ? ` · Limit ${task.maxSubmissions}` : ''}
                </p>
                <h2 className="text-lg font-semibold text-[#F8FAFC] mb-2">{task.title}</h2>
                <p className="text-sm text-[#94A3B8] leading-relaxed line-clamp-3">{task.description}</p>
              </div>
              <div className="pt-4 border-t border-white/[0.07] flex items-center justify-between gap-4">
                <span className="text-lg font-bold text-[#00D98B] font-mono tabular-nums">
                  {formatMoney(task.rewardAmount, task.currency)}
                </span>
                <Link
                  to={`/dashboard/assignments/${task.id}`}
                  className="px-4 py-2 rounded-xl bg-white/[0.07] border border-white/10 text-sm font-medium text-[#F8FAFC] hover:bg-white/[0.12] transition-colors whitespace-nowrap"
                >
                  Open Task
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
