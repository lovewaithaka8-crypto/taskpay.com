import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { CheckCircle2, EyeOff, Star, Trash2, XCircle } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { logAuditEvent } from '../../lib/firestoreService';
import {
  ClientReview,
  DEFAULT_REVIEW_SETTINGS,
  ReviewPlatformSettings,
  ReviewStatus,
} from '../../lib/communityTypes';
import { computeReviewSummary } from '../../lib/videoAssessmentUtils';
import { formatDateTime, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import {
  EmptyState,
  MetricBlock,
  PageHeader,
  StatusBadge,
  inputClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function AdminReviews() {
  const { firebaseUser, effectiveRole } = useAuth();
  const { pushToast } = usePlatform();

  const [reviews, setReviews] = useState<ClientReview[]>([]);
  const [settings, setSettings] = useState<ReviewPlatformSettings>(DEFAULT_REVIEW_SETTINGS);
  const [filter, setFilter] = useState<'all' | ReviewStatus>('all');
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'clientReviews'), limit(200))),
        getDoc(doc(db, 'platformSettings', 'reviews')),
      ]);
      const rows = rSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ClientReview, 'id'>) }))
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
      setReviews(rows);
      if (sSnap.exists()) {
        setSettings({ ...DEFAULT_REVIEW_SETTINGS, ...(sSnap.data() as ReviewPlatformSettings) });
      }
    } catch {
      pushToast('Could not load client reviews.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSettings = async (patch: Partial<ReviewPlatformSettings>) => {
    const next: ReviewPlatformSettings = {
      ...settings,
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy: firebaseUser?.uid || '',
    };
    try {
      await setDoc(doc(db, 'platformSettings', 'reviews'), next, { merge: true });
      setSettings(next);
      await logAuditEvent({
        action: 'review_settings_updated',
        targetType: 'platformSettings',
        targetId: 'reviews',
        details: `reviewsVisible=${next.reviewsVisible}, showRatingSummary=${next.showRatingSummary}`,
        actorRole: effectiveRole,
      });
      pushToast('Review display settings updated.', 'success');
    } catch {
      pushToast('Failed to update review visibility settings.', 'error');
    }
  };

  const moderate = async (review: ClientReview, status: ReviewStatus) => {
    setBusyId(review.id);
    try {
      const note = (noteById[review.id] || '').trim();
      await updateDoc(doc(db, 'clientReviews', review.id), {
        status,
        moderationNote: note.slice(0, 400),
        moderatedBy: firebaseUser?.uid || '',
        moderatedAt: new Date().toISOString(),
      });
      await logAuditEvent({
        action: `client_review_${status}`,
        targetType: 'clientReviews',
        targetId: review.id,
        details: `Marked review by ${review.authorName} (${review.rating}★) as ${status}${note ? `: ${note}` : ''}`,
        actorRole: effectiveRole,
      });
      pushToast(`Review marked ${formatStatusLabel(status)}.`, 'success');
      await loadData();
    } catch {
      pushToast('Moderation action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (review: ClientReview) => {
    setBusyId(review.id);
    try {
      await deleteDoc(doc(db, 'clientReviews', review.id));
      await logAuditEvent({
        action: 'client_review_deleted',
        targetType: 'clientReviews',
        targetId: review.id,
        details: `Deleted review by ${review.authorName}`,
        actorRole: effectiveRole,
      });
      pushToast('Review removed permanently.', 'success');
      await loadData();
    } catch {
      pushToast('Failed to delete review.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const summary = computeReviewSummary(reviews);
  const pendingCount = reviews.filter((r) => r.status === 'pending').length;
  const hiddenCount = reviews.filter((r) => r.status === 'hidden' || r.status === 'rejected').length;
  const filtered = reviews.filter((r) => filter === 'all' || r.status === filter);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Client Reviews Moderation"
        subtitle="Approve, hide, reject, or delete genuine client reviews and control homepage display visibility."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock
          label="Average Rating"
          value={summary.totalApproved > 0 ? `${summary.averageRating.toFixed(1)} / 5` : '—'}
          hint="Approved reviews only"
          accent="emerald"
        />
        <MetricBlock label="Approved Reviews" value={summary.totalApproved} hint="Shown publicly" accent="blue" />
        <MetricBlock label="Pending Review" value={pendingCount} hint="Awaiting moderation" accent="purple" />
        <MetricBlock label="Hidden / Rejected" value={hiddenCount} hint="Not displayed" />
      </div>

      {/* Homepage Visibility Controls */}
      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 flex flex-wrap items-center gap-6">
        <label className="flex items-center gap-2.5 text-sm text-[#E2E8F0] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.reviewsVisible}
            onChange={(e) => void updateSettings({ reviewsVisible: e.target.checked })}
            className="accent-[#00D98B]"
          />
          <span>Display &ldquo;What Our Clients Say&rdquo; section on homepage</span>
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[#E2E8F0] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.showRatingSummary}
            onChange={(e) => void updateSettings({ showRatingSummary: e.target.checked })}
            className="accent-[#00D98B]"
          />
          <span>Display public rating summary &amp; 1–5 star distribution</span>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'pending', 'approved', 'hidden', 'rejected'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
              filter === s
                ? 'bg-[#00D98B] text-[#050A12]'
                : 'bg-[#0D1726] border border-white/[0.08] text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {s === 'all' ? 'All Reviews' : formatStatusLabel(s)}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[#94A3B8]">Loading client reviews...</p>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No client reviews in this view"
          description="Genuine client reviews submitted from the homepage appear here for administrator approval."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  {r.authorPhotoUrl ? (
                    <img
                      src={r.authorPhotoUrl}
                      alt={r.authorName}
                      className="w-10 h-10 rounded-full object-cover border border-white/[0.1]"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#00D98B]/15 text-[#00D98B] flex items-center justify-center font-bold text-sm">
                      {r.authorName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-[#F8FAFC]">{r.authorName}</p>
                      <StatusBadge label={formatStatusLabel(r.status)} className={getStatusColorClass(r.status)} />
                    </div>
                    <div className="flex items-center gap-1 mt-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= r.rating ? 'text-amber-400 fill-amber-400' : 'text-[#334155]'
                          }`}
                        />
                      ))}
                      <span className="text-xs text-[#64748B] ml-2">
                        Updated {formatDateTime(r.updatedAt || r.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-sm text-[#CBD5E1] leading-relaxed">&ldquo;{r.reviewText}&rdquo;</p>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-white/[0.06]">
                <input
                  value={noteById[r.id] ?? r.moderationNote ?? ''}
                  onChange={(e) => setNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder="Optional moderation note..."
                  className={`${inputClass} sm:max-w-xs`}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void moderate(r, 'approved')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#00D98B] text-[#050A12] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void moderate(r, 'hidden')}
                    className={`${secondaryBtnClass} inline-flex items-center gap-1.5`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    Hide
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void moderate(r, 'rejected')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-300 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void remove(r)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
