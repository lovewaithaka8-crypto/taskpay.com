import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { ArrowRight, PlaySquare, Video } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { formatMoney, formatStatusLabel } from '../../lib/constants';
import { VideoCampaign } from '../../lib/types';
import {
  EmptyState,
  LoadingRows,
  MetricBlock,
  PageHeader,
  StatusText,
} from '../../components/UIPrimitives';

export function VideoCampaignManagerDashboard() {
  const { hasPermission } = useAuth();
  const [campaigns, setCampaigns] = useState<VideoCampaign[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(collection(db, 'videoCampaigns'));
        if (!active) return;
        setCampaigns(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCampaign, 'id'>) }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const activeCount = campaigns.filter((c) => c.status === 'active').length;
  const draftCount = campaigns.filter((c) => c.status === 'draft').length;
  const pausedCount = campaigns.filter((c) => c.status === 'paused').length;
  const closedCount = campaigns.filter((c) => c.status === 'closed').length;
  const totalParticipants = campaigns.reduce((s, c) => s + (c.participantCount || 0), 0);

  const byMode = {
    playback_verified: campaigns.filter((c) => c.verificationMode === 'playback_verified').length,
    timer_assisted: campaigns.filter((c) => c.verificationMode === 'timer_assisted').length,
    manual_review: campaigns.filter((c) => c.verificationMode === 'manual_review').length,
  };

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Video Campaign Manager Workplace"
        subtitle="Create video campaigns, configure video links, USD rewards, viewing requirements, and campaign schedules."
        action={
          <div className="flex flex-wrap gap-2.5">
            {hasPermission('review_videos') && (
              <Link
                to="/staff/videos"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0D1726] border border-white/[0.1] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#38BDF8]/50 whitespace-nowrap"
              >
                <PlaySquare className="w-4 h-4 text-[#38BDF8]" />
                Video Reviews
              </Link>
            )}
            <Link
              to="/staff/manage-videos"
              className="inline-flex items-center gap-2 rounded-xl bg-[#00D98B] px-4 py-2.5 text-xs font-semibold text-[#050A12] hover:bg-[#00c47d] whitespace-nowrap"
            >
              <Video className="w-4 h-4" />
              Manage Campaigns
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricBlock label="Active" value={activeCount} hint="Live for viewers" accent="emerald" />
        <MetricBlock label="Drafts" value={draftCount} hint="Not published yet" accent="blue" />
        <MetricBlock label="Paused" value={pausedCount} hint="On hold" />
        <MetricBlock label="Closed" value={closedCount} hint="Completed runs" />
        <MetricBlock label="Total Participants" value={totalParticipants} hint="Started sessions" accent="purple" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#F8FAFC]">Campaign Inventory</h2>
            <Link
              to="/staff/manage-videos"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:underline whitespace-nowrap"
            >
              Open campaign manager <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {campaigns.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No video campaigns yet"
                description="Publish a sponsored or educational video campaign in Manage Campaigns."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.07]">
                    <th className="px-5 py-3 font-medium">Campaign</th>
                    <th className="px-5 py-3 font-medium">Verification Mode</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Reward</th>
                    <th className="px-5 py-3 font-medium text-right">Viewers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {campaigns.slice(0, 8).map((c) => (
                    <tr key={c.id}>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-medium text-[#F8FAFC]">{c.title}</p>
                        <p className="text-[#94A3B8]">
                          {c.requiredWatchSeconds}s required · {formatStatusLabel(c.sourceType)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">
                        {formatStatusLabel(c.verificationMode)}
                      </td>
                      <td className="px-5 py-3.5"><StatusText status={c.status} /></td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#00D98B] tabular-nums whitespace-nowrap">
                        {formatMoney(c.rewardAmount, c.currency || 'USD')}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                        {c.participantCount || 0}
                        {c.maxParticipants ? ` / ${c.maxParticipants}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#F8FAFC]">Verification Breakdown</h2>
          <p className="text-xs text-[#94A3B8]">
            Distribution of configured verification modes across campaigns.
          </p>
          <div className="space-y-3 text-xs pt-2">
            <div className="flex items-center justify-between py-2 border-b border-white/[0.06]">
              <span className="text-[#CBD5E1]">Playback Verified</span>
              <span className="font-mono font-bold text-[#00D98B] tabular-nums">{byMode.playback_verified}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-white/[0.06]">
              <span className="text-[#CBD5E1]">Timer Assisted</span>
              <span className="font-mono font-bold text-[#38BDF8] tabular-nums">{byMode.timer_assisted}</span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-[#CBD5E1]">Manual Review</span>
              <span className="font-mono font-bold text-[#8B5CF6] tabular-nums">{byMode.manual_review}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
