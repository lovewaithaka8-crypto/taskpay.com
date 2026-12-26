import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTime, formatMoney } from '../../lib/constants';
import { VideoCompletion } from '../../lib/types';
import { EmptyState, LoadingRows, PageHeader, StatusText } from '../../components/UIPrimitives';

export function StudentVideoHistory() {
  const { firebaseUser } = useAuth();
  const [items, setItems] = useState<VideoCompletion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(
          query(collection(db, 'videoCompletions'), where('studentId', '==', firebaseUser!.uid), limit(100))
        );
        if (!active) return;
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCompletion, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setItems(rows);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  return (
    <div>
      <PageHeader
        title="Video History"
        subtitle="Review every video campaign viewing session you submitted and its verification status."
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No video completions yet"
          description="Complete an active video campaign to see its review status and reward history here."
          action={
            <Link to="/dashboard/videos" className="px-5 py-2.5 rounded-xl bg-[#00D98B] text-[#050A12] text-sm font-semibold">
              Watch Videos
            </Link>
          }
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Campaign</th>
                  <th className="px-5 py-3.5 font-medium">Watched</th>
                  <th className="px-5 py-3.5 font-medium">Submitted</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Reward</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {items.map((vc) => (
                  <tr key={vc.id}>
                    <td className="px-5 py-4">
                      <p className="font-medium text-[#F8FAFC]">{vc.campaignTitle || vc.campaignId}</p>
                      {vc.suspiciousFlag && (
                        <p className="text-xs text-amber-400 mt-0.5">Flagged for manual verification check</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-[#94A3B8] tabular-nums font-mono">
                      {vc.watchedSeconds}s / {vc.requiredWatchSeconds}s
                    </td>
                    <td className="px-5 py-4 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                      {formatDateTime(vc.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusText status={vc.status} />
                    </td>
                    <td className="px-5 py-4 text-right font-mono text-xs font-semibold text-[#38BDF8] tabular-nums whitespace-nowrap">
                      {formatMoney(vc.rewardAmount, vc.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
