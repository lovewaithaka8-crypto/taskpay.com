import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { ShieldCheck, Star, Upload } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate } from '../../lib/constants';
import {
  ClientReview,
  DEFAULT_REVIEW_SETTINGS,
  ReviewPlatformSettings,
} from '../../lib/communityTypes';
import { computeReviewSummary } from '../../lib/videoAssessmentUtils';
import { uploadReviewAvatar } from '../../lib/storageService';
import { Modal, SafeImage, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../UIPrimitives';

function StarDisplay({ rating, size = 'w-4 h-4' }: { rating: number; size?: string }) {
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${n <= Math.round(rating) ? 'text-amber-400 fill-amber-400' : 'text-[#334155]'}`}
        />
      ))}
    </div>
  );
}

export function ClientReviewsSection() {
  const { firebaseUser, userRecord } = useAuth();
  const { pushToast } = usePlatform();

  const [reviews, setReviews] = useState<ClientReview[]>([]);
  const [settings, setSettings] = useState<ReviewPlatformSettings>(DEFAULT_REVIEW_SETTINGS);
  const [myReview, setMyReview] = useState<ClientReview | null>(null);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [authorName, setAuthorName] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const loadReviews = async () => {
    try {
      const [cfgSnap, listSnap] = await Promise.all([
        getDoc(doc(db, 'platformSettings', 'reviews')).catch(() => null),
        getDocs(query(collection(db, 'clientReviews'), where('status', '==', 'approved'), limit(100))),
      ]);
      if (cfgSnap && cfgSnap.exists()) {
        setSettings({ ...DEFAULT_REVIEW_SETTINGS, ...(cfgSnap.data() as Partial<ReviewPlatformSettings>) });
      }
      const approved = listSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ClientReview, 'id'>) }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setReviews(approved);

      if (firebaseUser?.uid) {
        const ownSnap = await getDoc(doc(db, 'clientReviews', firebaseUser.uid)).catch(() => null);
        if (ownSnap && ownSnap.exists()) {
          const own = { id: ownSnap.id, ...(ownSnap.data() as Omit<ClientReview, 'id'>) };
          setMyReview(own);
        }
      }
    } catch {
      // Honest empty state when unavailable
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReviews();
  }, [firebaseUser?.uid]);

  const summary = useMemo(() => computeReviewSummary(reviews), [reviews]);

  const openModal = () => {
    if (myReview) {
      setAuthorName(myReview.authorName);
      setRating(myReview.rating);
      setReviewText(myReview.reviewText);
    } else {
      setAuthorName(userRecord?.fullName || firebaseUser?.displayName || '');
      setRating(5);
      setReviewText('');
    }
    setAvatarFile(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!reviewText.trim() || rating < 1 || rating > 5) {
      pushToast('Please choose a rating from 1 to 5 stars and write your review.', 'error');
      return;
    }
    setBusy(true);
    try {
      let photoUrl = myReview?.authorPhotoUrl || userRecord?.photoUrl || '';
      if (avatarFile) {
        photoUrl = await uploadReviewAvatar(firebaseUser.uid, avatarFile);
      }
      const now = new Date().toISOString();
      const payload = {
        clientId: firebaseUser.uid,
        authorName: (authorName.trim() || userRecord?.fullName || 'TASKPAY Client').slice(0, 120),
        ...(photoUrl ? { authorPhotoUrl: photoUrl.slice(0, 600) } : {}),
        rating: Math.round(rating),
        reviewText: reviewText.trim().slice(0, 1500),
        status: 'pending' as const,
        createdAt: myReview?.createdAt || now,
        updatedAt: now,
      };
      // Using UID as doc ID mathematically prevents duplicate reviews per client
      await setDoc(doc(db, 'clientReviews', firebaseUser.uid), payload);
      setMyReview({ id: firebaseUser.uid, ...payload });
      setModalOpen(false);
      pushToast(
        myReview
          ? 'Your review was updated and submitted for administrator re-approval.'
          : 'Thank you! Your review has been submitted for administrator approval.',
        'success'
      );
      await loadReviews();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!loading && !settings.reviewsVisible) {
    return null;
  }

  return (
    <section id="client-reviews" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div className="max-w-2xl">
          <h2 className="tp-section-title text-[#F8FAFC]">What Our Clients Say</h2>
          <p className="text-[15px] text-[#94A3B8] mt-1.5">
            Only genuine reviews submitted by registered TASKPAY clients and approved by administrators appear here.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {firebaseUser ? (
            <button type="button" onClick={openModal} className={primaryBtnClass}>
              <Star className="w-4 h-4" />
              {myReview ? 'Edit My Review' : 'Leave a Review'}
            </button>
          ) : (
            <Link to="/login" className={secondaryBtnClass}>
              Sign in to Leave a Review
            </Link>
          )}
        </div>
      </div>

      {/* Rating Summary Card (only when summary is enabled & real approved reviews exist or honest 0 summary) */}
      {settings.showRatingSummary && (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 mb-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-4 text-center md:text-left md:border-r border-white/[0.08] md:pr-8">
            <p className="text-5xl font-bold text-[#F8FAFC] font-mono tabular-nums">
              {summary.totalApproved > 0 ? summary.averageRating.toFixed(1) : '—'}
            </p>
            <div className="mt-2 flex justify-center md:justify-start">
              <StarDisplay rating={summary.averageRating} size="w-5 h-5" />
            </div>
            <p className="text-xs text-[#94A3B8] mt-2">
              Based on {summary.totalApproved} approved client {summary.totalApproved === 1 ? 'review' : 'reviews'}
            </p>
          </div>
          <div className="md:col-span-8 space-y-2.5">
            {([5, 4, 3, 2, 1] as const).map((star) => {
              const count = summary.distribution[star] || 0;
              const pct = summary.totalApproved > 0 ? Math.round((count / summary.totalApproved) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-xs">
                  <span className="w-12 text-[#CBD5E1] font-medium shrink-0 inline-flex items-center gap-1">
                    {star} <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-[width] duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono tabular-nums text-[#94A3B8]">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {myReview && (
        <div className="mb-6 rounded-xl bg-white/[0.03] border border-white/[0.08] px-4 py-3 text-xs text-[#CBD5E1] flex flex-wrap items-center justify-between gap-2">
          <span>
            Your review status:{' '}
            <strong
              className={
                myReview.status === 'approved'
                  ? 'text-[#00D98B]'
                  : myReview.status === 'pending'
                  ? 'text-amber-300'
                  : 'text-rose-300'
              }
            >
              {myReview.status.toUpperCase()}
            </strong>{' '}
            ({myReview.rating}/5 stars)
          </span>
          <button type="button" onClick={openModal} className="text-[#00D98B] hover:underline font-semibold cursor-pointer">
            Update review
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[#94A3B8]">Loading approved client reviews...</p>
      ) : reviews.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-sm text-[#CBD5E1]/85 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#00D98B] shrink-0 mt-0.5" />
          <p>
            No approved client reviews have been published yet. We never display fabricated testimonials or sample ratings — registered clients can be the first to share real feedback.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {reviews.map((r) => (
            <article key={r.id} className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <StarDisplay rating={r.rating} />
                  <span className="text-[11px] text-[#64748B] tabular-nums">{formatDate(r.createdAt)}</span>
                </div>
                <p className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-wrap">“{r.reviewText}”</p>
              </div>
              <footer className="flex items-center gap-3 pt-3 border-t border-white/[0.07]">
                {r.authorPhotoUrl ? (
                  <SafeImage
                    src={r.authorPhotoUrl}
                    alt={r.authorName}
                    className="w-9 h-9 rounded-full object-cover border border-white/10 shrink-0"
                    fallbackTitle={r.authorName.slice(0, 2).toUpperCase()}
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#00D98B]/15 text-[#00D98B] flex items-center justify-center text-xs font-bold shrink-0">
                    {r.authorName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F8FAFC] truncate">{r.authorName}</p>
                  <p className="text-[11px] text-[#94A3B8]">Verified TASKPAY Client</p>
                </div>
              </footer>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={myReview ? 'Edit Your Review' : 'Leave a Client Review'}
        subtitle="Reviews are published on the homepage after administrator approval."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={labelClass}>Your Rating</label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHoverRating(n)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(n)}
                  className="p-1 cursor-pointer"
                  aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
                >
                  <Star
                    className={`w-7 h-7 transition-colors ${
                      n <= (hoverRating || rating) ? 'text-amber-400 fill-amber-400' : 'text-[#334155]'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs text-[#94A3B8]">{rating} / 5</span>
            </div>
          </div>

          <div>
            <label className={labelClass}>Display Name</label>
            <input
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              maxLength={120}
              required
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Written Review</label>
            <textarea
              rows={4}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              maxLength={1500}
              placeholder="Share your honest experience using TASKPAY..."
              required
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Optional Profile Image (JPG, PNG, or WebP, max 5 MB)</label>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs text-[#CBD5E1] cursor-pointer hover:bg-white/[0.08]">
              <Upload className="w-3.5 h-3.5" />
              {avatarFile ? avatarFile.name : 'Choose Image'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnClass}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={primaryBtnClass}>
              {busy ? 'Submitting...' : myReview ? 'Update Review' : 'Submit Review'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
