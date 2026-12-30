import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { CheckCircle2, Clock, PenTool, PlaySquare, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import {
  VIDEO_SIGNATURE_STATEMENT,
  VideoAssessmentSubmission,
  VideoAssessmentTask,
} from '../../lib/communityTypes';
import { generateReference } from '../../lib/videoAssessmentUtils';
import { formatMoney, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import { makeId } from '../../lib/validators';
import { VideoAssessmentPlayer } from '../../components/video/VideoAssessmentPlayer';
import { SignaturePad, SignaturePayload } from '../../components/video/SignaturePad';
import {
  EmptyState,
  PageHeader,
  StatusBadge,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

export function ClientVideoTasks() {
  const { firebaseUser, userRecord } = useAuth();
  const { pushToast } = usePlatform();

  const [tasks, setTasks] = useState<VideoAssessmentTask[]>([]);
  const [submissions, setSubmissions] = useState<VideoAssessmentSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTask, setActiveTask] = useState<VideoAssessmentTask | null>(null);
  const [activeSub, setActiveSub] = useState<VideoAssessmentSubmission | null>(null);
  const [signingSub, setSigningSub] = useState<{ task: VideoAssessmentTask; sub: VideoAssessmentSubmission } | null>(null);
  const [signingBusy, setSigningBusy] = useState(false);

  const loadData = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [tSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'videoAssessments'), where('status', '==', 'active'), limit(50))),
        getDocs(
          query(
            collection(db, 'videoAssessmentSubmissions'),
            where('clientId', '==', firebaseUser.uid),
            limit(100)
          )
        ),
      ]);

      const nowIso = new Date().toISOString();
      const eligibleTasks = tSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoAssessmentTask, 'id'>) }))
        .filter((t) => {
          if (t.eligibleGroup === 'selected_clients') {
            return (t.assignedClientIds || []).includes(firebaseUser.uid);
          }
          if (t.availableFrom && nowIso < t.availableFrom) return false;
          if (t.availableUntil && nowIso > t.availableUntil) return false;
          return true;
        });

      const mySubs = sSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoAssessmentSubmission, 'id'>) }))
        .sort((a, b) => (b.updatedAt || b.startedAt).localeCompare(a.updatedAt || a.startedAt));

      setTasks(eligibleTasks);
      setSubmissions(mySubs);
    } catch {
      pushToast('Could not load assigned video assessment tasks.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser?.uid]);

  const startOrResumeTask = async (task: VideoAssessmentTask, existing?: VideoAssessmentSubmission, retry = false) => {
    if (!firebaseUser) return;
    if (existing && !retry) {
      setActiveTask(task);
      setActiveSub(existing);
      return;
    }

    const attemptsForTask = submissions.filter((s) => s.taskId === task.id);
    if (attemptsForTask.length >= (task.maxAttempts || 3)) {
      pushToast('You have reached the maximum number of attempts for this video assessment.', 'error');
      return;
    }

    try {
      const id = makeId('vas');
      const now = new Date().toISOString();
      const newSub: VideoAssessmentSubmission = {
        id,
        reference: generateReference('TP-VAS'),
        taskId: task.id,
        taskTitle: task.title,
        clientId: firebaseUser.uid,
        clientName: userRecord?.fullName || firebaseUser.displayName || 'Client',
        clientEmail: userRecord?.email || firebaseUser.email || '',
        attemptNumber: attemptsForTask.length + 1,
        durationSeconds: task.durationSeconds,
        elapsedActiveSeconds: 0,
        lastCheckpointSeconds: 0,
        maxPlaybackReachedSeconds: 0,
        tabBlurCount: 0,
        seekSkipCount: 0,
        suspiciousActivity: false,
        suspiciousReasons: [],
        answers: [],
        questionsAnsweredCount: 0,
        totalQuestionsCount: (task.questions || []).length,
        initialScore: null,
        initialPassed: false,
        status: 'watching',
        rewardAmount: task.rewardAmount || 0,
        currency: task.currency || 'KES',
        rewardCredited: false,
        startedAt: now,
        updatedAt: now,
      };
      const { id: _ignore, ...payload } = newSub;
      void _ignore;
      await setDoc(doc(db, 'videoAssessmentSubmissions', id), payload);
      setSubmissions((prev) => [newSub, ...prev]);
      setActiveTask(task);
      setActiveSub(newSub);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start video assessment.', 'error');
    }
  };

  const handleSaveSignature = async (payload: SignaturePayload) => {
    if (!firebaseUser || !signingSub) return;
    setSigningBusy(true);
    try {
      const sigId = makeId('sig');
      const now = new Date().toISOString();
      await setDoc(doc(db, 'videoAssessmentSignatures', sigId), {
        submissionId: signingSub.sub.id,
        taskId: signingSub.task.id,
        taskTitle: signingSub.task.title,
        taskReference: signingSub.task.reference,
        clientId: firebaseUser.uid,
        clientName: userRecord?.fullName || firebaseUser.displayName || 'Client',
        clientEmail: userRecord?.email || firebaseUser.email || '',
        signatureMethod: payload.signatureMethod,
        ...(payload.signatureDataUrl ? { signatureDataUrl: payload.signatureDataUrl } : {}),
        ...(payload.typedFullName ? { typedFullName: payload.typedFullName } : {}),
        statementConfirmed: true,
        confirmationStatement: VIDEO_SIGNATURE_STATEMENT,
        signedAt: now,
      });

      await updateDoc(doc(db, 'videoAssessmentSubmissions', signingSub.sub.id), {
        signatureId: sigId,
        signedAt: now,
        status: 'awaiting_signature',
        updatedAt: now,
      });

      pushToast('Signature permanently recorded! Finance will finalize your completion and payout shortly.', 'success');
      setSigningSub(null);
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save electronic signature.', 'error');
    } finally {
      setSigningBusy(false);
    }
  };

  if (activeTask && activeSub) {
    return (
      <VideoAssessmentPlayer
        task={activeTask}
        submission={activeSub}
        onUpdated={(next) => {
          setActiveSub(next);
          setSubmissions((prev) => prev.map((s) => (s.id === next.id ? next : s)));
        }}
        onClose={() => {
          setActiveTask(null);
          setActiveSub(null);
          void loadData();
        }}
      />
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Video Tasks"
        subtitle="Complete assigned video assessments, answer required checkpoints, pass review (75%+), and sign electronically to unlock verified rewards."
      />

      {loading ? (
        <p className="text-sm text-[#94A3B8]">Loading video assessments...</p>
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No video assessment tasks available"
          description="When administrators assign video assessment tasks to your account or client group, they will appear here automatically."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {tasks.map((task) => {
            const taskSubs = submissions.filter((s) => s.taskId === task.id);
            const latest = taskSubs[0];
            const displayStatus = latest ? latest.status : 'available';
            const canRetry =
              latest?.status === 'assessment_failed' && taskSubs.length < (task.maxAttempts || 3);
            const needsSignature =
              (latest?.status === 'approved' ||
                (latest?.status === 'awaiting_signature' && !latest.signatureId)) &&
              !latest.signatureId;

            return (
              <div
                key={task.id}
                className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#38BDF8]">{task.reference}</span>
                    <StatusBadge
                      label={
                        latest?.signatureId && latest.status === 'awaiting_signature'
                          ? 'Signed — Pending Final Payout'
                          : formatStatusLabel(displayStatus)
                      }
                      className={getStatusColorClass(displayStatus)}
                    />
                  </div>
                  <h3 className="text-lg font-bold text-[#F8FAFC]">{task.title}</h3>
                  <p className="text-sm text-[#94A3B8] leading-relaxed">{task.description}</p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#CBD5E1]/85 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
                      {Math.ceil(task.durationSeconds / 60)} min video
                    </span>
                    <span>{(task.questions || []).length} checkpoints</span>
                    <span>Pass: {task.minInitialScore || 65}% initial / {task.minReviewScore || 75}% review</span>
                    <span>
                      Attempts: {taskSubs.length} / {task.maxAttempts || 3}
                    </span>
                  </div>

                  {latest && (
                    <div className="rounded-xl bg-[#070E1A] border border-white/[0.07] p-3.5 text-xs space-y-1 text-[#CBD5E1]">
                      <div className="flex justify-between">
                        <span>Active time watched:</span>
                        <span className="font-mono">{latest.elapsedActiveSeconds}s / {Math.floor(task.durationSeconds * 0.9)}s</span>
                      </div>
                      {latest.initialScore !== null && (
                        <div className="flex justify-between">
                          <span>Initial score:</span>
                          <span className={latest.initialPassed ? 'text-[#00D98B] font-semibold' : 'text-rose-400 font-semibold'}>
                            {latest.initialScore}%
                          </span>
                        </div>
                      )}
                      {latest.reviewScore !== undefined && latest.reviewScore !== null && (
                        <div className="flex justify-between">
                          <span>Reviewer score:</span>
                          <span className="text-[#00D98B] font-semibold">{latest.reviewScore}%</span>
                        </div>
                      )}
                      {latest.reviewComments && (
                        <p className="text-[#94A3B8] pt-1 border-t border-white/[0.06]">
                          Reviewer note: {latest.reviewComments}
                        </p>
                      )}
                      {latest.signatureId && (
                        <p className="text-[#00D98B] flex items-center gap-1 pt-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Electronic signature recorded
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/[0.07]">
                  <span className="num-currency text-base font-bold text-[#00D98B]">
                    {formatMoney(task.rewardAmount, task.currency)}
                  </span>

                  <div className="flex flex-wrap gap-2">
                    {!latest && (
                      <button
                        type="button"
                        onClick={() => void startOrResumeTask(task)}
                        className={`${primaryBtnClass} inline-flex items-center gap-2`}
                      >
                        <PlaySquare className="w-4 h-4" />
                        Start Video Task
                      </button>
                    )}

                    {(latest?.status === 'watching' || latest?.status === 'assessment_in_progress') && (
                      <button
                        type="button"
                        onClick={() => void startOrResumeTask(task, latest)}
                        className={`${primaryBtnClass} inline-flex items-center gap-2`}
                      >
                        <PlaySquare className="w-4 h-4" />
                        Resume Assessment
                      </button>
                    )}

                    {canRetry && (
                      <button
                        type="button"
                        onClick={() => void startOrResumeTask(task, latest, true)}
                        className={`${secondaryBtnClass} inline-flex items-center gap-2`}
                      >
                        <RefreshCw className="w-4 h-4" />
                        Retry Attempt
                      </button>
                    )}

                    {needsSignature && latest && (
                      <button
                        type="button"
                        onClick={() => setSigningSub({ task, sub: latest })}
                        className={`${primaryBtnClass} inline-flex items-center gap-2`}
                      >
                        <PenTool className="w-4 h-4" />
                        Sign to Complete
                      </button>
                    )}

                    {latest?.status === 'completed' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00D98B]">
                        <CheckCircle2 className="w-4 h-4" />
                        Completed & Paid
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Final Immutable Electronic Signature Modal */}
      {signingSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-[#0D1726] border border-white/[0.1] rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#F8FAFC]">Final Completion Signature</h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">{signingSub.task.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSigningSub(null)}
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <SignaturePad
                defaultFullName={userRecord?.fullName || ''}
                allowTypedSignature={signingSub.task.allowTypedSignature !== false}
                submitting={signingBusy}
                onSubmit={handleSaveSignature}
                onCancel={() => setSigningSub(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
