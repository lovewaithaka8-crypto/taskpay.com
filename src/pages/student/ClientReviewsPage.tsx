import React, { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Star } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDateTime } from '../../lib/constants';
import { LoadingRows, PageHeader, StatusText, inputClass, labelClass, primaryBtnClass } from '../../components/UIPrimitives';

export function ClientReviewsPage() {
  const { firebaseUser, userRecord } = useAuth();
  const { pushToast: rawPushToast } = usePlatform();
  const pushToast = (type: 'success' | 'error' | 'info', message: string) => rawPushToast(message, type);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [existing, setExisting] = useState<Record<string, any> | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    let active = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'clientReviews', uid));
        if (active && snap.exists()) {
          const data = snap.data();
          setExisting(data);
          setRating(Number(data.rating || 5));
          setReviewText(String(data.reviewText || ''));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !reviewText.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const payload = {
        clientId: firebaseUser.uid,
        authorName: (userRecord?.fullName || firebaseUser.displayName || 'Client').slice(0, 120),
        ...(userRecord?.photoUrl ? { authorPhotoUrl: userRecord.photoUrl } : {}),
        rating,
        reviewText: reviewText.trim().slice(0, 1500),
        status: 'pending',
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'clientReviews', firebaseUser.uid), payload);
      setExisting(payload);
      pushToast('success', 'Your review has been submitted for moderation.');
    } catch {
      pushToast('error', 'Could not save your review right now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title="My Reviews"
        subtitle="Share honest feedback about your experience on TASKPAY.COM. Reviews are published on the homepage after administrator moderation."
      />

      {loading ? (
        <LoadingRows rows={3} />
      ) : (
        <form onSubmit={handleSubmit} className="bg-[#0D1726]/90 border border-white/[0.08] rounded-2xl p-6 space-y-5">
          {existing && (
            <div className="rounded-xl bg-[#080F1B] border border-white/[0.06] p-4 flex items-center justify-between text-xs">
              <div>
                <p className="text-[#94A3B8]">Current Moderation Status</p>
                <p className="text-[#CBD5E1] mt-0.5">Last updated {formatDateTime(existing.updatedAt)}</p>
              </div>
              <StatusText status={existing.status} />
            </div>
          )}

          <div>
            <label className={labelClass}>Star Rating</label>
            <div className="flex items-center gap-2 pt-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1.5 rounded-lg hover:bg-white/5 cursor-pointer"
                  aria-label={`Rate ${star} stars`}
                >
                  <Star
                    className={`w-6 h-6 ${star <= rating ? 'fill-[#FBBF24] text-[#FBBF24]' : 'text-[#475569]'}`}
                  />
                </button>
              ))}
              <span className="text-sm text-[#94A3B8] ml-2">{rating} / 5</span>
            </div>
          </div>

          <div>
            <label className={labelClass}>Your Review</label>
            <textarea
              rows={5}
              maxLength={1500}
              className={inputClass}
              placeholder="Tell other clients what worked well or what could improve..."
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              required
            />
            <p className="text-[11px] text-[#64748B] mt-1">{reviewText.length} / 1500 characters</p>
          </div>

          <button type="submit" disabled={saving} className={primaryBtnClass}>
            {existing ? 'Update Review (Re-submit for Moderation)' : 'Submit Review'}
          </button>
        </form>
      )}
    </div>
  );
}
