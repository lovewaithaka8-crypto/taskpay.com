import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, Trash2, Edit3 } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatMoney } from '../../lib/constants';
import { VideoCampaign, VideoCampaignStatus, VideoSourceType, VideoVerificationMode } from '../../lib/types';
import { makeId } from '../../lib/validators';
import { uploadCampaignVideo } from '../../lib/storageService';
import { logAuditEvent } from '../../lib/firestoreService';
import {
  EmptyState,
  LoadingRows,
  Modal,
  PageHeader,
  StatusText,
  inputClass,
  labelClass,
  primaryBtnClass,
} from '../../components/UIPrimitives';

export function AdminVideos() {
  const { firebaseUser, effectiveRole } = useAuth();
  const { settings, pushToast } = usePlatform();

  const [items, setItems] = useState<VideoCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VideoCampaign | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sourceType, setSourceType] = useState<VideoSourceType>('youtube');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [verificationMode, setVerificationMode] = useState<VideoVerificationMode>('timer_assisted');
  const [rewardAmount, setRewardAmount] = useState('50');
  const [requiredWatchSeconds, setRequiredWatchSeconds] = useState('60');
  const [maxParticipants, setMaxParticipants] = useState('100');
  const [status, setStatus] = useState<VideoCampaignStatus>('active');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const snap = await getDocs(collection(db, 'videoCampaigns'));
      setItems(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoCampaign, 'id'>) }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setSourceType('youtube');
    setVideoUrl('');
    setVideoFile(null);
    setVerificationMode('timer_assisted');
    setRewardAmount('50');
    setRequiredWatchSeconds('60');
    setMaxParticipants('100');
    setStatus('active');
    setModalOpen(true);
  };

  const openEdit = (v: VideoCampaign) => {
    setEditing(v);
    setTitle(v.title);
    setDescription(v.description || '');
    setSourceType(v.sourceType);
    setVideoUrl(v.videoUrl);
    setVideoFile(null);
    setVerificationMode(v.verificationMode);
    setRewardAmount(String(v.rewardAmount));
    setRequiredWatchSeconds(String(v.requiredWatchSeconds));
    setMaxParticipants(String(v.maxParticipants || 0));
    setStatus(v.status);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setBusy(true);
    try {
      const id = editing?.id || makeId('vid');
      let finalUrl = videoUrl.trim();
      if (sourceType === 'direct_video' && videoFile) {
        finalUrl = await uploadCampaignVideo(id, videoFile);
      }
      if (!finalUrl) {
        pushToast('Provide a video URL or upload an MP4/WebM file.', 'error');
        setBusy(false);
        return;
      }

      const now = new Date().toISOString();
      const payload = {
        title: title.trim().slice(0, 160),
        description: description.trim().slice(0, 2000),
        sourceType,
        videoUrl: finalUrl.slice(0, 1000),
        verificationMode:
          sourceType === 'direct_video'
            ? 'playback_verified'
            : sourceType === 'external_link'
            ? 'manual_review'
            : verificationMode,
        rewardAmount: Math.max(0, Number(rewardAmount) || 0),
        currency: settings.currency,
        requiredWatchSeconds: Math.max(5, Number(requiredWatchSeconds) || 30),
        maxParticipants: Math.max(0, Number(maxParticipants) || 0),
        participantCount: editing?.participantCount || 0,
        status,
        createdBy: editing?.createdBy || firebaseUser.uid,
        createdAt: editing?.createdAt || now,
        updatedAt: now,
      };

      if (editing) {
        await updateDoc(doc(db, 'videoCampaigns', id), payload);
        pushToast('Video campaign updated.', 'success');
      } else {
        await setDoc(doc(db, 'videoCampaigns', id), payload);
        pushToast('Video campaign created.', 'success');
      }
      await logAuditEvent({
        action: editing ? 'video_campaign_updated' : 'video_campaign_created',
        targetType: 'videoCampaigns',
        targetId: id,
        details: `${payload.title} (${payload.status})`,
        actorRole: effectiveRole,
      });
      setModalOpen(false);
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save video campaign.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Video Campaigns"
        subtitle="Create, upload, pause, resume, or close video earning campaigns with explicit verification modes."
        action={
          <button type="button" onClick={openNew} className={primaryBtnClass}>
            <Plus className="w-4 h-4" />
            New Video Campaign
          </button>
        }
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No video campaigns yet"
          description="Create a direct-upload, YouTube, or external-review campaign to let students earn verified rewards."
          action={
            <button type="button" onClick={openNew} className={primaryBtnClass}>
              Create Campaign
            </button>
          }
        />
      ) : (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-white/[0.08]">
                  <th className="px-5 py-3.5 font-medium">Campaign</th>
                  <th className="px-5 py-3.5 font-medium">Verification</th>
                  <th className="px-5 py-3.5 font-medium">Watch Time</th>
                  <th className="px-5 py-3.5 font-medium">Participants</th>
                  <th className="px-5 py-3.5 font-medium">Status</th>
                  <th className="px-5 py-3.5 font-medium text-right">Reward</th>
                  <th className="px-5 py-3.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {items.map((v) => (
                  <tr key={v.id}>
                    <td className="px-5 py-3.5 font-medium text-[#F8FAFC]">{v.title}</td>
                    <td className="px-5 py-3.5 text-xs text-[#94A3B8]">{v.verificationMode.replace(/_/g, ' ')}</td>
                    <td className="px-5 py-3.5 text-xs font-mono tabular-nums text-[#CBD5E1]">{v.requiredWatchSeconds}s</td>
                    <td className="px-5 py-3.5 text-xs tabular-nums text-[#CBD5E1]">
                      {v.participantCount || 0}{v.maxParticipants ? ` / ${v.maxParticipants}` : ''}
                    </td>
                    <td className="px-5 py-3.5"><StatusText status={v.status} /></td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[#38BDF8] tabular-nums whitespace-nowrap">
                      {formatMoney(v.rewardAmount, v.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button type="button" onClick={() => openEdit(v)} className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDoc(doc(db, 'videoCampaigns', v.id));
                          pushToast('Campaign deleted.', 'info');
                          await load();
                        }}
                        className="p-1.5 text-[#94A3B8] hover:text-rose-400 cursor-pointer ml-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Video Campaign' : 'Create Video Campaign'} maxWidth="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Campaign Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Source Type</label>
              <select value={sourceType} onChange={(e) => setSourceType(e.target.value as VideoSourceType)} className={inputClass}>
                <option value="direct_video">Direct Video (MP4/WebM — playback verified)</option>
                <option value="youtube">YouTube Embed (timer-assisted review)</option>
                <option value="external_link">External Link (manual review)</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as VideoCampaignStatus)} className={inputClass}>
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          {sourceType === 'direct_video' && (
            <div>
              <label className={labelClass}>Upload Video File (MP4/WebM, max 100 MB)</label>
              <input type="file" accept="video/mp4,video/webm" onChange={(e) => setVideoFile(e.target.files?.[0] || null)} className="text-xs text-[#94A3B8]" />
            </div>
          )}

          <div>
            <label className={labelClass}>Video URL {sourceType === 'direct_video' ? '(or leave blank if uploading file above)' : ''}</label>
            <input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://..." className={inputClass} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Reward ({settings.currency})</label>
              <input type="number" min="0" step="0.01" value={rewardAmount} onChange={(e) => setRewardAmount(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Min Watch Seconds</label>
              <input type="number" min="5" value={requiredWatchSeconds} onChange={(e) => setRequiredWatchSeconds(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Max Participants</label>
              <input type="number" min="0" value={maxParticipants} onChange={(e) => setMaxParticipants(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div>
            <label className={labelClass}>Description</label>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
          </div>

          <button type="submit" disabled={busy} className={primaryBtnClass}>
            {busy ? 'Saving...' : editing ? 'Save Campaign' : 'Publish Campaign'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
