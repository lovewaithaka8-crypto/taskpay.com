import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Search, ShieldAlert } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { ASSIGNMENT_CATEGORIES, formatDate, formatMoney } from '../../lib/constants';
import { Assignment } from '../../lib/types';
import { EmptyState, LoadingRows, PageHeader, inputClass } from '../../components/UIPrimitives';

export function StudentAssignments() {
  const { userRecord } = useAuth();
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

  const filtered = items.filter((a) => {
    const matchCat = category === 'all' || a.category === category;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <div>
      <PageHeader
        title="Available Assignments"
        subtitle="Select an open task to view requirements, download attachments, reserve your slot, and submit completed work."
      />

      {userRecord && userRecord.accountStatus !== 'active' && (
        <div className="mb-6 rounded-2xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 flex items-start gap-3 text-xs text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Your student account is currently <strong className="capitalize">{userRecord.accountStatus.replace(/_/g, ' ')}</strong>. You can browse open assignments now, and reserving or submitting work will unlock once your account is approved.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assignments..."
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
          title="No available assignments match"
          description="Administrators have not published any open assignments in this category yet."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((task) => {
            const slotsFull =
              Boolean(task.maxSubmissions) &&
              (task.submissionCount || 0) >= (task.maxSubmissions || 0);
            return (
              <div
                key={task.id}
                className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-[#94A3B8] mb-2">
                    {task.category}
                    <span aria-hidden="true"> · </span>
                    Deadline {formatDate(task.deadline)}
                    {task.maxSubmissions ? ` · ${task.submissionCount || 0}/${task.maxSubmissions} submitted` : ''}
                  </p>
                  <h2 className="text-lg font-semibold text-[#F8FAFC] mb-2">{task.title}</h2>
                  <p className="text-sm text-[#94A3B8] line-clamp-3 leading-relaxed">{task.description}</p>
                </div>
                <div className="pt-4 border-t border-white/[0.07] flex items-center justify-between gap-4">
                  <span className="text-lg font-bold text-[#00D98B] font-mono tabular-nums">
                    {formatMoney(task.rewardAmount, task.currency)}
                  </span>
                  <Link
                    to={`/dashboard/assignments/${task.id}`}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap ${
                      slotsFull
                        ? 'bg-white/[0.05] text-[#64748B]'
                        : 'bg-[#00D98B] text-[#050A12] hover:bg-[#00c47d]'
                    }`}
                  >
                    {slotsFull ? 'View Task' : 'Open & Submit'}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
