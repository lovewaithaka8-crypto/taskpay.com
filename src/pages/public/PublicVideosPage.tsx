import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatMoney } from '../../lib/constants';
import { VideoCampaign } from '../../lib/types';
import { EmptyState, LoadingRows, PageHeader } from '../../components/UIPrimitives';

export function PublicVideosPage() {
  const [items, setItems] = useState<VideoCampaign[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(
          query(collection(db, 'videoCampaigns'), where('status', '==', 'active'), limit(100))
        );
        if (!active) return;
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCampaign, 'id'>) })));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <PageHeader
        title="Watch Videos & Earn"
        subtitle="Sponsored and educational video campaigns with server-checked session tracking and clear verification rules. Rewards are credited only after verified completion approval."
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No active video campaigns"
          description="Administrators have not published any active video campaigns yet. Create an account to start watching as soon as campaigns open."
          action={
            <Link to="/register" className="px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold">
              Create Account
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((v) => (
            <div key={v.id} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs text-[#94A3B8] mb-2">
                  {v.requiredWatchSeconds}s min viewing
                  <span aria-hidden="true"> · </span>
                  {v.verificationMode.replace(/_/g, ' ')}
                </p>
                <h2 className="text-lg font-semibold text-[#F8FAFC] mb-2">{v.title}</h2>
                <p className="text-sm text-[#94A3B8] leading-relaxed line-clamp-3">
                  {v.description || 'Complete the required viewing session and submit for reviewer confirmation.'}
                </p>
              </div>
              <div className="pt-4 border-t border-white/[0.07] flex items-center justify-between">
                <span className="text-lg font-bold text-[#38BDF8] font-mono tabular-nums">
                  {formatMoney(v.rewardAmount, v.currency)}
                </span>
                <Link
                  to="/dashboard/videos"
                  className="px-4 py-2 rounded-xl bg-white/[0.07] border border-white/10 text-sm font-medium text-[#F8FAFC] hover:bg-white/[0.12] whitespace-nowrap"
                >
                  Start Watching
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
