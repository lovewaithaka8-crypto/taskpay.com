import React, { useState } from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import { Star } from 'lucide-react';
import { db } from '../../lib/firebase';
import { MarketplaceTask } from '../../lib/types';
import { inputClass, primaryBtnClass } from '../UIPrimitives';

export function MarketplaceReviewForm({
  task,
  reviewerId,
  reviewerName,
  reviewerRole,
  onSubmitted,
  onError,
}: {
  task: MarketplaceTask;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: 'client' | 'worker';
  onSubmitted: () => void;
  onError: (message: string) => void;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const revieweeId = reviewerRole === 'client' ? task.assignedWorkerId || '' : task.clientId;
  const revieweeName =
    reviewerRole === 'client'
      ? task.assignedWorkerName || 'Assigned Worker'
      : task.clientName || 'Client';

  if (!revieweeId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = comment.trim();
    if (trimmed.length < 3) {
      onError('Please write a short review comment (at least 3 characters).');
      return;
    }
    setBusy(true);
    try {
      const reviewId = `rev_${task.id}_${reviewerRole}`.slice(0, 128);
      const now = new Date().toISOString();
      await runTransaction(db, async (tx) => {
        const revRef = doc(db, 'marketplaceReviews', reviewId);
        const taskRef = doc(db, 'marketplaceTasks', task.id);
        const revSnap = await tx.get(revRef);
        if (revSnap.exists()) {
          throw new Error('You have already submitted a review for this job.');
        }
        tx.set(revRef, {
          id: reviewId,
          taskId: task.id,
          taskTitle: task.title,
          reviewerId,
          reviewerName,
          reviewerRole,
          revieweeId,
          revieweeName,
          rating,
          comment: trimmed.slice(0, 1500),
          createdAt: now,
        });
        tx.update(taskRef, {
          [reviewerRole === 'client' ? 'clientReviewId' : 'workerReviewId']: reviewId,
          updatedAt: now,
        });
      });
      setComment('');
      onSubmitted();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="pt-3 border-t border-white/[0.08] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#CBD5E1]">
          Rate & review {revieweeName}
        </p>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className="p-1 cursor-pointer focus-visible:outline focus-visible:outline-[#00D98B] rounded"
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
              aria-checked={rating === star}
              role="radio"
            >
              <Star
                className={`w-4 h-4 transition-colors ${
                  star <= rating ? 'fill-[#00D98B] text-[#00D98B]' : 'text-[#475569]'
                }`}
              />
            </button>
          ))}
        </div>
      </div>
      <textarea
        rows={2}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Share clear, professional feedback on communication, quality, and delivery."
        className={inputClass}
        required
      />
      <button type="submit" disabled={busy} className={primaryBtnClass}>
        {busy ? 'Submitting review...' : 'Submit Review'}
      </button>
    </form>
  );
}
