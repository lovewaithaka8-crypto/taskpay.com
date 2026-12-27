import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { ArrowLeft, Download, UploadCloud } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { formatDate, formatMoney } from '../../lib/constants';
import { Assignment, AssignmentSubmission } from '../../lib/types';
import { uploadValidatedDocument } from '../../lib/storageService';
import { createNotification } from '../../lib/firestoreService';
import { triggerAutomatedEmail } from '../../lib/emailNotificationClient';
import { isValidSafeUrl, makeId } from '../../lib/validators';
import { LoadingRows, StatusText, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from '../../components/UIPrimitives';

export function AssignmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { firebaseUser, userRecord } = useAuth();
  const { settings, pushToast } = usePlatform();

  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [mySubmission, setMySubmission] = useState<AssignmentSubmission | null>(null);
  const [reserved, setReserved] = useState(false);
  const [loading, setLoading] = useState(true);

  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id || !firebaseUser?.uid) return;
    let active = true;
    async function load() {
      try {
        const [aSnap, sSnap, rSnap] = await Promise.all([
          getDoc(doc(db, 'assignments', id!)),
          getDocs(
            query(
              collection(db, 'assignmentSubmissions'),
              where('assignmentId', '==', id!),
              where('studentId', '==', firebaseUser!.uid),
              limit(1)
            )
          ),
          getDoc(doc(db, 'assignmentReservations', `res_${id}_${firebaseUser!.uid}`)),
        ]);
        if (!active) return;
        if (aSnap.exists()) {
          setAssignment({ id: aSnap.id, ...(aSnap.data() as Omit<Assignment, 'id'>) });
        }
        if (!sSnap.empty) {
          const d = sSnap.docs[0];
          const data = { id: d.id, ...(d.data() as Omit<AssignmentSubmission, 'id'>) };
          setMySubmission(data);
          setNotes(data.notes || '');
        }
        setReserved(rSnap.exists());
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [id, firebaseUser?.uid]);

  const handleReserve = async () => {
    if (!assignment || !firebaseUser) return;
    setBusy(true);
    try {
      const resId = `res_${assignment.id}_${firebaseUser.uid}`;
      await setDoc(doc(db, 'assignmentReservations', resId), {
        assignmentId: assignment.id,
        studentId: firebaseUser.uid,
        status: 'reserved',
        createdAt: new Date().toISOString(),
      });
      setReserved(true);
      pushToast('Assignment slot reserved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to reserve assignment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment || !firebaseUser || !userRecord) return;
    if (userRecord.accountStatus !== 'active') {
      pushToast('Your account must be approved and active before submitting assignments.', 'error');
      return;
    }
    if (!notes.trim() && !file && !mySubmission?.fileUrl) {
      pushToast('Provide submission notes or attach your completed file.', 'error');
      return;
    }

    setBusy(true);
    try {
      let fileUrl = mySubmission?.fileUrl || '';
      let fileName = mySubmission?.fileName || '';
      if (file) {
        const uploaded = await uploadValidatedDocument(
          `submissions/${firebaseUser.uid}/${assignment.id}`,
          file,
          settings.maxUploadSizeMb || 10
        );
        fileUrl = uploaded.url;
        fileName = uploaded.name;
      }

      const now = new Date().toISOString();
      if (mySubmission && mySubmission.status === 'correction_required') {
        await updateDoc(doc(db, 'assignmentSubmissions', mySubmission.id), {
          notes: notes.trim().slice(0, 3000),
          fileUrl,
          fileName,
          status: 'submitted',
          updatedAt: now,
        });
        setMySubmission({ ...mySubmission, notes, fileUrl, fileName, status: 'submitted', updatedAt: now });
        void triggerAutomatedEmail({
          eventType: 'submission.resubmitted',
          entityId: mySubmission.id,
          discriminator: now.slice(0, 16),
        });
        pushToast('Corrected work resubmitted for review.', 'success');
      } else {
        const subId = makeId('sub');
        const payload: Omit<AssignmentSubmission, 'id'> = {
          assignmentId: assignment.id,
          assignmentTitle: assignment.title.slice(0, 160),
          studentId: firebaseUser.uid,
          studentName: userRecord.fullName.slice(0, 120),
          studentEmail: userRecord.email.slice(0, 200),
          notes: notes.trim().slice(0, 3000),
          fileUrl,
          fileName,
          rewardAmount: assignment.rewardAmount,
          currency: assignment.currency,
          status: 'submitted',
          rewardCredited: false,
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(doc(db, 'assignmentSubmissions', subId), payload);
        if (reserved) {
          try {
            await updateDoc(doc(db, 'assignmentReservations', `res_${assignment.id}_${firebaseUser.uid}`), {
              status: 'submitted',
            });
          } catch {
            // Non-blocking reservation status sync
          }
        }
        try {
          await updateDoc(doc(db, 'assignments', assignment.id), {
            submissionCount: (assignment.submissionCount || 0) + 1,
            updatedAt: now,
          });
        } catch {
          // Non-blocking counter update
        }
        await createNotification({
          userId: firebaseUser.uid,
          title: 'Assignment Submitted',
          message: `We received your submission for "${assignment.title}". It is now queued for review.`,
          category: 'assignment',
        });
        setMySubmission({ id: subId, ...payload });
        void triggerAutomatedEmail({
          eventType: 'submission.received',
          entityId: subId,
        });
        pushToast('Assignment submitted for review.', 'success');
      }
      setFile(null);
    } catch (err) {
      if (err instanceof Error && err.message.includes('storage/')) {
        pushToast(`Upload failed: ${err.message}. Check Firebase Storage configuration.`, 'error');
      } else {
        try {
          handleFirestoreError(err, OperationType.WRITE, 'assignmentSubmissions');
        } catch {
          pushToast(err instanceof Error ? err.message : 'Submission failed.', 'error');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingRows rows={4} />;
  if (!assignment) {
    return (
      <div className="space-y-4">
        <Link to="/dashboard/assignments" className="inline-flex items-center gap-2 text-sm text-[#94A3B8] hover:text-[#F8FAFC]">
          <ArrowLeft className="w-4 h-4" /> Back to Assignments
        </Link>
        <p className="text-sm text-[#94A3B8]">Assignment not found.</p>
      </div>
    );
  }

  const canSubmit = !mySubmission || mySubmission.status === 'correction_required';

  return (
    <div className="max-w-4xl space-y-6">
      <Link to="/dashboard/assignments" className="inline-flex items-center gap-2 text-sm text-[#94A3B8] hover:text-[#F8FAFC]">
        <ArrowLeft className="w-4 h-4" /> Back to Assignments
      </Link>

      <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-xs text-[#94A3B8] mb-2">
              {assignment.category}
              <span aria-hidden="true"> · </span>
              Deadline {formatDate(assignment.deadline)}
            </p>
            <h1 className="text-2xl font-bold text-[#F8FAFC]">{assignment.title}</h1>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <p className="text-xs text-[#94A3B8]">Approved Reward</p>
            <p className="text-2xl font-bold text-[#00D98B] font-mono tabular-nums">
              {formatMoney(assignment.rewardAmount, assignment.currency)}
            </p>
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-white/[0.07] text-sm text-[#CBD5E1] leading-relaxed">
          <div>
            <h2 className="text-xs font-semibold text-[#94A3B8] mb-1.5">Brief & Description</h2>
            <p className="whitespace-pre-wrap">{assignment.description}</p>
          </div>
          {assignment.requirements && (
            <div>
              <h2 className="text-xs font-semibold text-[#94A3B8] mb-1.5">Requirements</h2>
              <p className="whitespace-pre-wrap">{assignment.requirements}</p>
            </div>
          )}
          {assignment.attachmentUrl && isValidSafeUrl(assignment.attachmentUrl) && (
            <div className="pt-2">
              <a
                href={assignment.attachmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={secondaryBtnClass}
              >
                <Download className="w-4 h-4" />
                Download {assignment.attachmentName || 'Attachment'}
              </a>
            </div>
          )}
        </div>

        {!reserved && !mySubmission && (
          <div className="pt-4 border-t border-white/[0.07]">
            <button type="button" disabled={busy} onClick={handleReserve} className={secondaryBtnClass}>
              Reserve this assignment slot
            </button>
          </div>
        )}
      </div>

      {/* Existing submission status */}
      {mySubmission && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#F8FAFC]">Your Submission</h2>
            <StatusText status={mySubmission.status} />
          </div>
          {mySubmission.reviewerFeedback && (
            <div className="rounded-xl bg-[#080F1B] border border-white/[0.07] p-4 text-sm text-[#CBD5E1]">
              <p className="text-xs font-semibold text-[#94A3B8] mb-1">Reviewer Feedback</p>
              <p>{mySubmission.reviewerFeedback}</p>
            </div>
          )}
          {mySubmission.fileUrl && isValidSafeUrl(mySubmission.fileUrl) && (
            <a
              href={mySubmission.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs text-[#38BDF8] hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              {mySubmission.fileName || 'View submitted file'}
            </a>
          )}
          {mySubmission.rewardCredited && mySubmission.transactionId && (
            <p className="text-xs text-[#00D98B] font-mono">
              Reward credited · Transaction ID: {mySubmission.transactionId}
            </p>
          )}
        </div>
      )}

      {/* Submission / Resubmission form */}
      {canSubmit && (
        <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-7">
          <h2 className="text-lg font-bold text-[#F8FAFC] mb-1">
            {mySubmission?.status === 'correction_required' ? 'Resubmit Corrected Work' : 'Submit Completed Work'}
          </h2>
          <p className="text-xs text-[#94A3B8] mb-5">
            Accepted formats: PDF, DOC, DOCX, JPG, PNG (max {settings.maxUploadSizeMb || 10} MB). Rewards are credited only after authorized review.
          </p>

          <form onSubmit={handleSubmitWork} className="space-y-4">
            <div>
              <label className={labelClass}>Completion notes / summary</label>
              <textarea
                rows={5}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Summarize your deliverable or include relevant notes for the reviewer..."
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Attach document or image</label>
              <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#080F1B] px-4 py-7 text-center cursor-pointer hover:border-[#00D98B]/50 transition-colors">
                <UploadCloud className="w-6 h-6 text-[#00D98B] mb-2" />
                <span className="text-sm text-[#CBD5E1]">
                  {file ? file.name : 'Click to select PDF, DOC, DOCX, JPG, or PNG'}
                </span>
                <span className="text-xs text-[#64748B] mt-1">
                  {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : `Maximum ${settings.maxUploadSizeMb || 10} MB`}
                </span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>

            <button type="submit" disabled={busy} className={primaryBtnClass}>
              {busy
                ? 'Submitting...'
                : mySubmission?.status === 'correction_required'
                ? 'Resubmit Work'
                : 'Submit for Review'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
