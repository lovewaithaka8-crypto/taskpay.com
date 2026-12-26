import React, { useCallback, useEffect, useState } from 'react';
import { collection, doc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatMoney } from '../../lib/constants';
import { VideoCampaign } from '../../lib/types';
import { makeId } from '../../lib/validators';
import { createNotification } from '../../lib/firestoreService';
import { ShieldAlert } from 'lucide-react';
import { EmptyState, LoadingRows, Modal, PageHeader, primaryBtnClass } from '../../components/UIPrimitives';
import { VideoPlayerWidget } from '../../components/VideoPlayerWidget';

export function StudentVideos() {
  const { firebaseUser, userRecord } = useAuth();
  const { pushToast } = usePlatform();

  const [campaigns, setCampaigns] = useState<VideoCampaign[]>([]);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [activeCampaign, setActiveCampaign] = useState<VideoCampaign | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    let active = true;
    async function load() {
      try {
        const [cSnap, compSnap] = await Promise.all([
          getDocs(query(collection(db, 'videoCampaigns'), where('status', '==', 'active'), limit(100))),
          getDocs(query(collection(db, 'videoCompletions'), where('studentId', '==', firebaseUser!.uid), limit(100))),
        ]);
        if (!active) return;
        setCampaigns(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCampaign, 'id'>) })));
        setCompletedIds(new Set(compSnap.docs.map((d) => d.data().campaignId as string)));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const startCampaign = async (campaign: VideoCampaign) => {
    if (!firebaseUser || !userRecord) return;
    if (userRecord.accountStatus !== 'active') {
      pushToast('Your account must be approved and active before starting video campaigns.', 'error');
      return;
    }
    if (completedIds.has(campaign.id)) {
      pushToast('You have already submitted a completion for this campaign.', 'info');
      return;
    }
    const newSessionId = makeId('vsess');
    try {
      await setDoc(doc(db, 'videoSessions', newSessionId), {
        campaignId: campaign.id,
        studentId: firebaseUser.uid,
        watchedSeconds: 0,
        requiredWatchSeconds: campaign.requiredWatchSeconds,
        tabBlurCount: 0,
        seekSkipDetected: false,
        playbackMethod: campaign.sourceType,
        status: 'in_progress',
        startedAt: new Date().toISOString(),
        lastHeartbeatAt: new Date().toISOString(),
      });
      setSessionId(newSessionId);
      setActiveCampaign(campaign);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start video session.', 'error');
    }
  };

  const handleProgress = useCallback(
    (state: { watchedSeconds: number; tabBlurCount: number; seekSkipDetected: boolean }) => {
      if (!sessionId) return;
      void updateDoc(doc(db, 'videoSessions', sessionId), {
        watchedSeconds: state.watchedSeconds,
        tabBlurCount: state.tabBlurCount,
        seekSkipDetected: state.seekSkipDetected,
        lastHeartbeatAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [sessionId]
  );

  const handleComplete = async (state: {
    watchedSeconds: number;
    tabBlurCount: number;
    seekSkipDetected: boolean;
  }) => {
    if (!activeCampaign || !sessionId || !firebaseUser || !userRecord) return;
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      const suspiciousFlag = state.seekSkipDetected || state.tabBlurCount >= 3;
      const compId = `vc_${activeCampaign.id}_${firebaseUser.uid}`.slice(0, 128);

      await updateDoc(doc(db, 'videoSessions', sessionId), {
        watchedSeconds: state.watchedSeconds,
        tabBlurCount: state.tabBlurCount,
        seekSkipDetected: state.seekSkipDetected,
        status: suspiciousFlag ? 'flagged' : 'completed',
        lastHeartbeatAt: now,
      });

      await setDoc(doc(db, 'videoCompletions', compId), {
        campaignId: activeCampaign.id,
        campaignTitle: activeCampaign.title.slice(0, 160),
        sessionId,
        studentId: firebaseUser.uid,
        studentName: userRecord.fullName.slice(0, 120),
        studentEmail: userRecord.email.slice(0, 200),
        watchedSeconds: state.watchedSeconds,
        requiredWatchSeconds: activeCampaign.requiredWatchSeconds,
        verificationMode: activeCampaign.verificationMode,
        tabBlurCount: state.tabBlurCount,
        seekSkipDetected: state.seekSkipDetected,
        suspiciousFlag,
        rewardAmount: activeCampaign.rewardAmount,
        currency: activeCampaign.currency,
        status: 'pending_review',
        rewardCredited: false,
        createdAt: now,
        updatedAt: now,
      });

      try {
        await updateDoc(doc(db, 'videoCampaigns', activeCampaign.id), {
          participantCount: (activeCampaign.participantCount || 0) + 1,
          updatedAt: now,
        });
      } catch {
        // Non-blocking
      }

      await createNotification({
        userId: firebaseUser.uid,
        title: 'Video Completion Submitted',
        message: `Your viewing session for "${activeCampaign.title}" is pending Video Reviewer approval.`,
        category: 'video',
      });

      setCompletedIds((prev) => new Set(prev).add(activeCampaign.id));
      pushToast('Viewing session submitted for review.', 'success');
      setActiveCampaign(null);
      setSessionId(null);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to submit completion.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Watch Videos & Earn"
        subtitle="Start a tracked viewing session. Direct videos track playback progress and block forward skipping. Rewards are credited only after Video Reviewer approval."
      />

      {userRecord && userRecord.accountStatus !== 'active' && (
        <div className="mb-6 rounded-2xl bg-amber-500/10 border border-amber-500/25 px-4 py-3 flex items-start gap-3 text-xs text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Your student account is currently <strong className="capitalize">{userRecord.accountStatus.replace(/_/g, ' ')}</strong>. You can browse active campaigns now, and starting verified viewing sessions will unlock once your account is approved.
          </p>
        </div>
      )}

      {loading ? (
        <LoadingRows rows={4} />
      ) : campaigns.length === 0 ? (
        <EmptyState
          title="No active video campaigns right now"
          description="Check back once administrators publish new sponsored or educational video campaigns."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {campaigns.map((c) => {
            const done = completedIds.has(c.id);
            const full =
              Boolean(c.maxParticipants) && (c.participantCount || 0) >= (c.maxParticipants || 0);
            return (
              <div key={c.id} className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-[#94A3B8] mb-2">
                    {c.requiredWatchSeconds}s required
                    <span aria-hidden="true"> · </span>
                    {c.sourceType.replace(/_/g, ' ')}
                  </p>
                  <h2 className="text-lg font-semibold text-[#F8FAFC] mb-2">{c.title}</h2>
                  <p className="text-sm text-[#94A3B8] leading-relaxed line-clamp-3">
                    {c.description || 'Complete the viewing requirements to submit for reward approval.'}
                  </p>
                </div>
                <div className="pt-4 border-t border-white/[0.07] flex items-center justify-between gap-3">
                  <span className="text-base font-bold text-[#38BDF8] font-mono tabular-nums">
                    {formatMoney(c.rewardAmount, c.currency)}
                  </span>
                  <button
                    type="button"
                    disabled={done || full || userRecord?.accountStatus !== 'active'}
                    onClick={() => void startCampaign(c)}
                    className={primaryBtnClass}
                  >
                    {done ? 'Submitted' : full ? 'Full' : userRecord?.accountStatus !== 'active' ? 'Approval Required' : 'Start Campaign'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(activeCampaign)}
        onClose={() => {
          setActiveCampaign(null);
          setSessionId(null);
        }}
        title={activeCampaign?.title || 'Video Campaign'}
        subtitle={
          activeCampaign
            ? `Minimum watch time: ${activeCampaign.requiredWatchSeconds} seconds · Reward: ${formatMoney(activeCampaign.rewardAmount, activeCampaign.currency)}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {activeCampaign && (
          <VideoPlayerWidget
            campaign={activeCampaign}
            onProgress={handleProgress}
            onComplete={handleComplete}
            submitting={submitting}
          />
        )}
      </Modal>
    </div>
  );
}
