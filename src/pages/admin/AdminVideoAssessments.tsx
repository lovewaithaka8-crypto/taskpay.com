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
import {
  CheckCircle2,
  CreditCard,
  PenTool,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Video,
  XCircle,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatform } from '../../contexts/PlatformContext';
import { createNotification, logAuditEvent } from '../../lib/firestoreService';
import { finalizeVideoAssessmentPayoutAtomic } from '../../lib/communityService';
import { uploadCampaignVideo } from '../../lib/storageService';
import {
  AssessmentQuestionType,
  VideoAssessmentQuestion,
  VideoAssessmentSignature,
  VideoAssessmentSubmission,
  VideoAssessmentTask,
  VideoAssessmentTaskStatus,
} from '../../lib/communityTypes';
import {
  AUTO_CHECKPOINT_THRESHOLD_SECONDS,
  DEFAULT_MIN_INITIAL_SCORE,
  DEFAULT_MIN_REVIEW_SCORE,
  canApproveVideoReview,
  generateCheckpointSchedule,
  generateReference,
  shouldAutoEnableCheckpoints,
} from '../../lib/videoAssessmentUtils';
import { AuditLog, StaffProfile } from '../../lib/types';
import { formatDateTime, formatMoney, formatStatusLabel, getStatusColorClass } from '../../lib/constants';
import { makeId } from '../../lib/validators';
import {
  EmptyState,
  MetricBlock,
  PageHeader,
  StatusBadge,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from '../../components/UIPrimitives';

type AdminTab = 'tasks' | 'questions' | 'reviews' | 'signatures' | 'payouts';

export function AdminVideoAssessments() {
  const { firebaseUser, userRecord, effectiveRole, isAdmin } = useAuth();
  const { pushToast } = usePlatform();

  const [tab, setTab] = useState<AdminTab>('tasks');
  const [tasks, setTasks] = useState<VideoAssessmentTask[]>([]);
  const [submissions, setSubmissions] = useState<VideoAssessmentSubmission[]>([]);
  const [signatures, setSignatures] = useState<VideoAssessmentSignature[]>([]);
  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Task form
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [sourceType, setSourceType] = useState<'direct_video' | 'youtube'>('youtube');
  const [videoUrl, setVideoUrl] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(180);
  const [checkpointsEnabled, setCheckpointsEnabled] = useState(true);
  const [checkpointIntervalSeconds, setCheckpointIntervalSeconds] = useState(120);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [minInitialScore, setMinInitialScore] = useState(DEFAULT_MIN_INITIAL_SCORE);
  const [minReviewScore, setMinReviewScore] = useState(DEFAULT_MIN_REVIEW_SCORE);
  const [availableFrom, setAvailableFrom] = useState('');
  const [availableUntil, setAvailableUntil] = useState('');
  const [eligibleGroup, setEligibleGroup] = useState<'all_active' | 'selected_clients'>('all_active');
  const [assignedClientIdsText, setAssignedClientIdsText] = useState('');
  const [rewardAmount, setRewardAmount] = useState(100);
  const [currency, setCurrency] = useState('KES');
  const [completionRequirements, setCompletionRequirements] = useState(
    'Watch at least 90% actively, score >=65% initially, pass >=75% human review, and sign electronically.'
  );
  const [allowTypedSignature, setAllowTypedSignature] = useState(true);
  const [status, setStatus] = useState<VideoAssessmentTaskStatus>('active');
  const [uploadingVideo, setUploadingVideo] = useState(false);

  // Question builder
  const [selectedTaskForQ, setSelectedTaskForQ] = useState<string>('');
  const [qPrompt, setQPrompt] = useState('');
  const [qType, setQType] = useState<AssessmentQuestionType>('multiple_choice');
  const [qCheckpointSec, setQCheckpointSec] = useState(60);
  const [qOptionsText, setQOptionsText] = useState('Option A\nOption B\nOption C\nOption D');
  const [qCorrectText, setQCorrectText] = useState('Option A');
  const [qPoints, setQPoints] = useState(10);

  // Review modal state
  const [selectedSub, setSelectedSub] = useState<VideoAssessmentSubmission | null>(null);
  const [reviewScoreInput, setReviewScoreInput] = useState<number>(80);
  const [reviewComments, setReviewComments] = useState('');
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tSnap, sSnap, sigSnap, stSnap, aSnap] = await Promise.all([
        getDocs(query(collection(db, 'videoAssessments'), limit(100))),
        getDocs(query(collection(db, 'videoAssessmentSubmissions'), limit(200))),
        getDocs(query(collection(db, 'videoAssessmentSignatures'), limit(200))),
        getDocs(query(collection(db, 'staffProfiles'), limit(100))),
        getDocs(query(collection(db, 'auditLogs'), where('targetType', '==', 'videoAssessmentSubmissions'), limit(50))),
      ]);
      const tRows = tSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoAssessmentTask, 'id'>) }))
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
      setTasks(tRows);
      if (!selectedTaskForQ && tRows.length > 0) setSelectedTaskForQ(tRows[0].id);

      setSubmissions(
        sSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoAssessmentSubmission, 'id'>) }))
          .sort((a, b) => (b.updatedAt || b.startedAt).localeCompare(a.updatedAt || a.startedAt))
      );
      setSignatures(
        sigSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<VideoAssessmentSignature, 'id'>) }))
          .sort((a, b) => b.signedAt.localeCompare(a.signedAt))
      );
      setStaffList(
        stSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffProfile, 'id'>) } as StaffProfile))
          .filter((s) => s.active)
      );
      setAuditLogs(
        aSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch {
      pushToast('Failed to load video assessment records.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTitle('');
    setDescription('');
    setInstructions('');
    setSourceType('youtube');
    setVideoUrl('');
    setDurationSeconds(180);
    setCheckpointsEnabled(true);
    setCheckpointIntervalSeconds(120);
    setMaxAttempts(3);
    setMinInitialScore(DEFAULT_MIN_INITIAL_SCORE);
    setMinReviewScore(DEFAULT_MIN_REVIEW_SCORE);
    setAvailableFrom('');
    setAvailableUntil('');
    setEligibleGroup('all_active');
    setAssignedClientIdsText('');
    setRewardAmount(100);
    setCurrency('KES');
    setAllowTypedSignature(true);
    setStatus('active');
  };

  const handleVideoFileUpload = async (file: File) => {
    setUploadingVideo(true);
    try {
      const tempId = editingTaskId || makeId('va');
      const uploadedUrl = await uploadCampaignVideo(tempId, file);
      setVideoUrl(uploadedUrl);
      setSourceType('direct_video');
      pushToast('Video file uploaded successfully.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Video upload failed.', 'error');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!title.trim() || !videoUrl.trim()) {
      pushToast('Title and video URL/file are required.', 'error');
      return;
    }

    setBusy(true);
    try {
      const id = editingTaskId || makeId('va');
      const now = new Date().toISOString();
      const existing = tasks.find((t) => t.id === id);
      const effectiveCheckpoints = shouldAutoEnableCheckpoints(durationSeconds, checkpointsEnabled);
      const assignedClientIds = assignedClientIdsText
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload: Omit<VideoAssessmentTask, 'id'> = {
        reference: existing?.reference || generateReference('TP-VA'),
        title: title.trim().slice(0, 160),
        description: description.trim().slice(0, 1500),
        instructions: instructions.trim().slice(0, 2000),
        sourceType,
        videoUrl: videoUrl.trim(),
        durationSeconds: Math.max(10, Math.floor(Number(durationSeconds) || 60)),
        checkpointsEnabled: effectiveCheckpoints,
        checkpointIntervalSeconds: Math.max(30, Math.floor(Number(checkpointIntervalSeconds) || 120)),
        maxAttempts: Math.max(1, Math.floor(Number(maxAttempts) || 3)),
        minInitialScore: Math.max(0, Math.min(100, Number(minInitialScore) || 65)),
        minReviewScore: Math.max(0, Math.min(100, Number(minReviewScore) || 75)),
        ...(availableFrom ? { availableFrom } : {}),
        ...(availableUntil ? { availableUntil } : {}),
        eligibleGroup,
        assignedClientIds,
        rewardAmount: Math.max(0, Number(rewardAmount) || 0),
        currency,
        completionRequirements: completionRequirements.trim().slice(0, 1000),
        allowTypedSignature,
        questions: existing?.questions || [],
        status,
        createdBy: existing?.createdBy || firebaseUser.uid,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      await setDoc(doc(db, 'videoAssessments', id), payload);
      await logAuditEvent({
        action: editingTaskId ? 'video_assessment_updated' : 'video_assessment_created',
        targetType: 'videoAssessments',
        targetId: id,
        details: `${payload.reference}: "${payload.title}" (checkpoints=${effectiveCheckpoints}, >20m auto=${durationSeconds > AUTO_CHECKPOINT_THRESHOLD_SECONDS})`,
        actorRole: effectiveRole,
      });
      pushToast(editingTaskId ? 'Video assessment updated.' : 'Video assessment created.', 'success');
      resetTaskForm();
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save video assessment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const task = tasks.find((t) => t.id === selectedTaskForQ);
    if (!task) return;
    if (!qPrompt.trim()) {
      pushToast('Question prompt is required.', 'error');
      return;
    }

    const options =
      qType === 'true_false'
        ? ['True', 'False']
        : qType === 'short_answer'
        ? []
        : qOptionsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);

    const correctAnswers = qCorrectText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const newQ: VideoAssessmentQuestion = {
      id: makeId('vaq'),
      taskId: task.id,
      prompt: qPrompt.trim().slice(0, 500),
      type: qType,
      checkpointSeconds: Math.max(5, Math.min(task.durationSeconds, Math.floor(Number(qCheckpointSec) || 60))),
      options,
      correctAnswers,
      points: Math.max(1, Number(qPoints) || 10),
      order: (task.questions || []).length + 1,
      required: true,
    };

    const nextQuestions = [...(task.questions || []), newQ].sort(
      (a, b) => a.checkpointSeconds - b.checkpointSeconds || a.order - b.order
    );

    setBusy(true);
    try {
      await updateDoc(doc(db, 'videoAssessments', task.id), {
        questions: nextQuestions,
        checkpointsEnabled: true,
        updatedAt: new Date().toISOString(),
      });
      setQPrompt('');
      pushToast('Checkpoint question added.', 'success');
      await loadAll();
    } catch {
      pushToast('Failed to add checkpoint question.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveQuestion = async (task: VideoAssessmentTask, qId: string) => {
    setBusy(true);
    try {
      const next = (task.questions || []).filter((q) => q.id !== qId);
      await updateDoc(doc(db, 'videoAssessments', task.id), {
        questions: next,
        updatedAt: new Date().toISOString(),
      });
      pushToast('Question removed.', 'success');
      await loadAll();
    } catch {
      pushToast('Failed to remove question.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignReviewer = async (sub: VideoAssessmentSubmission, staffUid: string) => {
    const member = staffList.find((s) => s.uid === staffUid);
    try {
      await updateDoc(doc(db, 'videoAssessmentSubmissions', sub.id), {
        assignedReviewerId: staffUid || '',
        assignedReviewerName: member?.fullName || '',
        updatedAt: new Date().toISOString(),
      });
      pushToast(member ? `Assigned reviewer: ${member.fullName}` : 'Reviewer unassigned.', 'success');
      await loadAll();
    } catch {
      pushToast('Could not assign reviewer.', 'error');
    }
  };

  const handleDecision = async (decision: 'approve' | 'reject' | 'request_corrections') => {
    if (!selectedSub || !firebaseUser) return;
    const task = tasks.find((t) => t.id === selectedSub.taskId);
    const minInit = task?.minInitialScore ?? DEFAULT_MIN_INITIAL_SCORE;
    const minRev = task?.minReviewScore ?? DEFAULT_MIN_REVIEW_SCORE;

    if (decision === 'approve') {
      const check = canApproveVideoReview({
        reviewScore: reviewScoreInput,
        minReviewScore: minRev,
        initialScore: selectedSub.initialScore,
        minInitialScore: minInit,
        isAdminOverride: overrideEnabled,
        overrideReason,
        actorCanOverride: isAdmin,
      });
      if (!check.allowed) {
        pushToast(check.reason || 'Approval blocked by score requirement.', 'error');
        return;
      }
    }

    setBusy(true);
    try {
      const now = new Date().toISOString();
      const nextStatus =
        decision === 'approve'
          ? selectedSub.signatureId
            ? 'awaiting_signature'
            : 'approved'
          : decision === 'request_corrections'
          ? 'corrections_required'
          : 'assessment_failed';

      await updateDoc(doc(db, 'videoAssessmentSubmissions', selectedSub.id), {
        reviewerId: firebaseUser.uid,
        reviewerName: userRecord?.fullName || firebaseUser.displayName || 'Reviewer',
        reviewScore: Math.max(0, Math.min(100, Number(reviewScoreInput) || 0)),
        reviewComments: reviewComments.trim().slice(0, 2000),
        reviewDecision: decision,
        adminOverride: overrideEnabled && isAdmin,
        ...(overrideEnabled && isAdmin ? { adminOverrideReason: overrideReason.trim().slice(0, 600) } : {}),
        reviewedAt: now,
        status: nextStatus,
        updatedAt: now,
      });

      await logAuditEvent({
        action: `video_assessment_${decision}`,
        targetType: 'videoAssessmentSubmissions',
        targetId: selectedSub.id,
        details: `${selectedSub.reference}: decision=${decision}, reviewScore=${reviewScoreInput}%${
          overrideEnabled && isAdmin ? ` [ADMIN OVERRIDE: ${overrideReason.trim()}]` : ''
        }`,
        actorRole: effectiveRole,
      });

      await createNotification({
        userId: selectedSub.clientId,
        title:
          decision === 'approve'
            ? `Video Assessment Approved — Sign to Complete`
            : decision === 'request_corrections'
            ? 'Corrections Requested on Video Assessment'
            : 'Video Assessment Review Update',
        message:
          decision === 'approve'
            ? `Your submission for "${selectedSub.taskTitle}" passed review (${reviewScoreInput}%). Open Video Tasks to record your final electronic signature.`
            : reviewComments.trim() || `Review decision: ${formatStatusLabel(decision)}.`,
        category: 'video',
      });

      pushToast(
        decision === 'approve'
          ? 'Approved! Client can now record their final electronic signature.'
          : `Submission marked ${formatStatusLabel(decision)}.`,
        'success'
      );
      setSelectedSub(null);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to record review decision.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFinalizePayout = async (sub: VideoAssessmentSubmission) => {
    const task = tasks.find((t) => t.id === sub.taskId);
    setBusy(true);
    try {
      const result = await finalizeVideoAssessmentPayoutAtomic({
        submission: sub,
        minInitialScore: task?.minInitialScore ?? DEFAULT_MIN_INITIAL_SCORE,
        minReviewScore: task?.minReviewScore ?? DEFAULT_MIN_REVIEW_SCORE,
        actorRole: effectiveRole,
      });
      pushToast(
        result.alreadyCredited
          ? 'Reward was already credited (idempotent guard).'
          : `Completed & credited! Ref: ${result.txId}`,
        'success'
      );
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Payout finalization blocked.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const currentQTask = tasks.find((t) => t.id === selectedTaskForQ);
  const autoCheckpointWarning = Number(durationSeconds) > AUTO_CHECKPOINT_THRESHOLD_SECONDS;
  const awaitingReviewCount = submissions.filter((s) => s.status === 'awaiting_review').length;
  const awaitingPayoutCount = submissions.filter(
    (s) => s.reviewDecision === 'approve' && Boolean(s.signatureId) && !s.rewardCredited
  ).length;
  const completedCount = submissions.filter((s) => s.status === 'completed').length;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Video Assessment Management"
        subtitle="Create video assessment tasks with automatic >20 min checkpoints, review submissions (75%+ gate), inspect immutable signatures, and finalize 5-gate wallet payouts."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Active Tasks" value={tasks.filter((t) => t.status === 'active').length} hint={`${tasks.length} total`} accent="blue" />
        <MetricBlock label="Awaiting Review" value={awaitingReviewCount} hint="Passed 65%+ initial" accent="purple" />
        <MetricBlock label="Signed — Ready to Pay" value={awaitingPayoutCount} hint="All 5 gates ready" accent="emerald" />
        <MetricBlock label="Completed & Paid" value={completedCount} hint={`${signatures.length} signatures stored`} accent="emerald" />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
        {(
          [
            ['tasks', 'Tasks & Videos'],
            ['questions', 'Checkpoint Questions'],
            ['reviews', `Review Queue (${submissions.length})`],
            ['signatures', `Signatures (${signatures.length})`],
            ['payouts', 'Payouts, Performance & Logs'],
          ] as [AdminTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === key ? 'bg-[#00D98B] text-[#050A12]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[#94A3B8]">Loading video assessment workspace...</p>
      ) : tab === 'tasks' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveTask}
            className="xl:col-span-5 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <Video className="w-4 h-4 text-[#00D98B]" />
              {editingTaskId ? 'Edit Video Assessment' : 'Create Video Assessment Task'}
            </h2>
            <div>
              <label className={labelClass}>Task title</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Description</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Instructions for client</label>
              <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Source type</label>
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as 'direct_video' | 'youtube')}
                  className={inputClass}
                >
                  <option value="youtube">YouTube URL</option>
                  <option value="direct_video">Direct Video / Upload</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Duration (seconds)</label>
                <input
                  type="number"
                  min={10}
                  value={durationSeconds}
                  onChange={(e) => {
                    const v = Number(e.target.value) || 0;
                    setDurationSeconds(v);
                    if (v > AUTO_CHECKPOINT_THRESHOLD_SECONDS) setCheckpointsEnabled(true);
                  }}
                  className={inputClass}
                />
              </div>
            </div>

            {autoCheckpointWarning && (
              <div className="rounded-xl bg-[#38BDF8]/10 border border-[#38BDF8]/25 px-3.5 py-2.5 text-xs text-[#BAE6FD]">
                Duration exceeds 20 minutes (1,200s): checkpoints are <strong>automatically enabled</strong>.
              </div>
            )}

            <div>
              <label className={labelClass}>Video URL</label>
              <input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://..." className={inputClass} required />
              <label className="mt-2 inline-flex items-center gap-2 text-xs text-[#38BDF8] cursor-pointer">
                <span>{uploadingVideo ? 'Uploading video...' : 'Or upload MP4/WebM video file'}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleVideoFileUpload(f);
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Interval (s)</label>
                <input
                  type="number"
                  min={30}
                  value={checkpointIntervalSeconds}
                  onChange={(e) => setCheckpointIntervalSeconds(Number(e.target.value) || 120)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Initial %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={minInitialScore}
                  onChange={(e) => setMinInitialScore(Number(e.target.value) || 65)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Review %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={minReviewScore}
                  onChange={(e) => setMinReviewScore(Number(e.target.value) || 75)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Reward</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={rewardAmount}
                  onChange={(e) => setRewardAmount(Number(e.target.value) || 0)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Currency</label>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>
                  <option value="KES">KES</option>
                  <option value="USD">USD</option>
                  <option value="NGN">NGN</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Max attempts</label>
                <input
                  type="number"
                  min={1}
                  value={maxAttempts}
                  onChange={(e) => setMaxAttempts(Number(e.target.value) || 3)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Available from</label>
                <input type="date" value={availableFrom} onChange={(e) => setAvailableFrom(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Available until</label>
                <input type="date" value={availableUntil} onChange={(e) => setAvailableUntil(e.target.value)} className={inputClass} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Eligibility</label>
                <select
                  value={eligibleGroup}
                  onChange={(e) => setEligibleGroup(e.target.value as 'all_active' | 'selected_clients')}
                  className={inputClass}
                >
                  <option value="all_active">All active clients</option>
                  <option value="selected_clients">Selected client UIDs</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as VideoAssessmentTaskStatus)}
                  className={inputClass}
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            </div>

            {eligibleGroup === 'selected_clients' && (
              <div>
                <label className={labelClass}>Assigned Client UIDs (comma or newline separated)</label>
                <textarea
                  value={assignedClientIdsText}
                  onChange={(e) => setAssignedClientIdsText(e.target.value)}
                  rows={2}
                  className={inputClass}
                />
              </div>
            )}

            <div className="space-y-2 text-xs text-[#CBD5E1]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCheckpointWarning || checkpointsEnabled}
                  disabled={autoCheckpointWarning}
                  onChange={(e) => setCheckpointsEnabled(e.target.checked)}
                  className="accent-[#00D98B]"
                />
                <span>Enable checkpoint questions (mandatory &gt; 20 min)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowTypedSignature}
                  onChange={(e) => setAllowTypedSignature(e.target.checked)}
                  className="accent-[#00D98B]"
                />
                <span>Allow typed full legal name alongside drawn signature</span>
              </label>
            </div>

            <div className="flex gap-2">
              <button type="submit" disabled={busy || uploadingVideo} className={`${primaryBtnClass} flex-1`}>
                {editingTaskId ? 'Save Changes' : 'Create Video Task'}
              </button>
              {editingTaskId && (
                <button type="button" onClick={resetTaskForm} className={secondaryBtnClass}>
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="xl:col-span-7 space-y-4">
            {tasks.length === 0 ? (
              <EmptyState
                title="No video assessment tasks yet"
                description="Create your first video task on the left. Videos longer than 20 minutes automatically enable checkpoints."
              />
            ) : (
              tasks.map((t) => (
                <div
                  key={t.id}
                  className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#38BDF8]">{t.reference}</span>
                    <StatusBadge label={formatStatusLabel(t.status)} className={getStatusColorClass(t.status)} />
                  </div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">{t.title}</h3>
                  <p className="text-xs text-[#94A3B8]">
                    {Math.ceil(t.durationSeconds / 60)} min ({t.durationSeconds}s) · {(t.questions || []).length} checkpoint(s) · Pass {t.minInitialScore}% / {t.minReviewScore}% ·{' '}
                    <span className="text-[#00D98B] font-semibold">{formatMoney(t.rewardAmount, t.currency)}</span>
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTaskId(t.id);
                        setTitle(t.title);
                        setDescription(t.description);
                        setInstructions(t.instructions);
                        setSourceType(t.sourceType);
                        setVideoUrl(t.videoUrl);
                        setDurationSeconds(t.durationSeconds);
                        setCheckpointsEnabled(t.checkpointsEnabled);
                        setCheckpointIntervalSeconds(t.checkpointIntervalSeconds);
                        setMaxAttempts(t.maxAttempts);
                        setMinInitialScore(t.minInitialScore);
                        setMinReviewScore(t.minReviewScore);
                        setAvailableFrom(t.availableFrom || '');
                        setAvailableUntil(t.availableUntil || '');
                        setEligibleGroup(t.eligibleGroup);
                        setAssignedClientIdsText((t.assignedClientIds || []).join(', '));
                        setRewardAmount(t.rewardAmount);
                        setCurrency(t.currency);
                        setCompletionRequirements(t.completionRequirements);
                        setAllowTypedSignature(t.allowTypedSignature);
                        setStatus(t.status);
                      }}
                      className={secondaryBtnClass}
                    >
                      Edit Task
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTaskForQ(t.id);
                        setTab('questions');
                      }}
                      className={secondaryBtnClass}
                    >
                      Manage Questions ({(t.questions || []).length})
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : tab === 'questions' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs text-[#94A3B8]">Select Video Assessment:</label>
            <select
              value={selectedTaskForQ}
              onChange={(e) => setSelectedTaskForQ(e.target.value)}
              className={`${inputClass} max-w-md`}
            >
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.reference} — {t.title} ({t.durationSeconds}s)
                </option>
              ))}
            </select>
            {currentQTask && (
              <button
                type="button"
                onClick={() => {
                  const schedule = generateCheckpointSchedule(
                    currentQTask.durationSeconds,
                    currentQTask.checkpointIntervalSeconds || 120
                  );
                  if (schedule.length === 0) {
                    pushToast('Video duration is too short for interval suggestions.', 'info');
                  } else {
                    setQCheckpointSec(schedule[0]);
                    pushToast(`Suggested checkpoints: ${schedule.map((s) => `${s}s`).join(', ')}`, 'info');
                  }
                }}
                className={`${secondaryBtnClass} inline-flex items-center gap-1.5`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
                Suggest Interval Schedule
              </button>
            )}
          </div>

          {!currentQTask ? (
            <EmptyState title="Create a video task first" description="Add a video assessment task before attaching checkpoint questions." />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <form
                onSubmit={handleAddQuestion}
                className="xl:col-span-5 bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4 h-fit"
              >
                <h3 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#00D98B]" />
                  Add Checkpoint Question
                </h3>
                <div>
                  <label className={labelClass}>Question prompt</label>
                  <textarea value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} rows={2} className={inputClass} required />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className={labelClass}>Type</label>
                    <select
                      value={qType}
                      onChange={(e) => setQType(e.target.value as AssessmentQuestionType)}
                      className={inputClass}
                    >
                      <option value="multiple_choice">MCQ</option>
                      <option value="true_false">True / False</option>
                      <option value="multiple_answer">Multi Answer</option>
                      <option value="short_answer">Short Answer</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>At second</label>
                    <input
                      type="number"
                      min={5}
                      max={currentQTask.durationSeconds}
                      value={qCheckpointSec}
                      onChange={(e) => setQCheckpointSec(Number(e.target.value) || 60)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Points</label>
                    <input
                      type="number"
                      min={1}
                      value={qPoints}
                      onChange={(e) => setQPoints(Number(e.target.value) || 10)}
                      className={inputClass}
                    />
                  </div>
                </div>
                {(qType === 'multiple_choice' || qType === 'multiple_answer') && (
                  <div>
                    <label className={labelClass}>Options (one per line)</label>
                    <textarea
                      value={qOptionsText}
                      onChange={(e) => setQOptionsText(e.target.value)}
                      rows={3}
                      className={inputClass}
                    />
                  </div>
                )}
                <div>
                  <label className={labelClass}>
                    {qType === 'short_answer'
                      ? 'Expected keywords (leave blank for manual human grading)'
                      : 'Correct answer(s) (comma or newline separated)'}
                  </label>
                  <textarea
                    value={qCorrectText}
                    onChange={(e) => setQCorrectText(e.target.value)}
                    rows={2}
                    placeholder={qType === 'true_false' ? 'True' : 'Exact matching option(s)'}
                    className={inputClass}
                  />
                </div>
                <button type="submit" disabled={busy} className={`${primaryBtnClass} w-full`}>
                  Add Checkpoint Question
                </button>
              </form>

              <div className="xl:col-span-7 space-y-3">
                {(currentQTask.questions || []).length === 0 ? (
                  <EmptyState title="No checkpoint questions yet" description="Add MCQ, True/False, multi-answer, or short written questions for this video." />
                ) : (
                  (currentQTask.questions || []).map((q) => (
                    <div
                      key={q.id}
                      className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1 text-xs">
                        <p className="text-[#38BDF8] font-semibold">
                          At {q.checkpointSeconds}s · {formatStatusLabel(q.type)} · {q.points} pts
                        </p>
                        <p className="text-sm font-semibold text-[#F8FAFC]">{q.prompt}</p>
                        {q.options.length > 0 && (
                          <p className="text-[#94A3B8]">Options: {q.options.join(' | ')}</p>
                        )}
                        <p className="text-[#00D98B]">
                          Correct: {q.correctAnswers.length > 0 ? q.correctAnswers.join(', ') : 'Manual reviewer grading'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveQuestion(currentQTask, q.id)}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                        aria-label="Delete question"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      ) : tab === 'reviews' ? (
        <div className="space-y-4">
          {submissions.length === 0 ? (
            <EmptyState
              title="No video assessment submissions yet"
              description="Submissions from clients who complete videos and checkpoints appear here for quality review."
            />
          ) : (
            <div className="space-y-4">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[#38BDF8] font-semibold">{sub.reference}</span>
                      <StatusBadge label={formatStatusLabel(sub.status)} className={getStatusColorClass(sub.status)} />
                      {sub.suspiciousActivity && (
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <ShieldAlert className="w-3.5 h-3.5" /> Suspicious flags
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-[#F8FAFC]">
                      {sub.taskTitle} — {sub.clientName} ({sub.clientEmail})
                    </p>
                    <p className="text-[#94A3B8]">
                      Active: {sub.elapsedActiveSeconds}s/{sub.durationSeconds}s · Initial: {sub.initialScore ?? '—'}% · Review: {sub.reviewScore ?? '—'}% · Signed: {sub.signatureId ? 'Yes' : 'No'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={sub.assignedReviewerId || ''}
                      onChange={(e) => void handleAssignReviewer(sub, e.target.value)}
                      className="rounded-xl bg-[#070E1A] border border-white/[0.1] px-3 py-1.5 text-xs text-[#F8FAFC]"
                    >
                      <option value="">Assign reviewer...</option>
                      {staffList.map((st) => (
                        <option key={st.uid} value={st.uid}>
                          {st.fullName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSub(sub);
                        setReviewScoreInput(sub.reviewScore ?? sub.initialScore ?? 75);
                        setReviewComments(sub.reviewComments || '');
                        setOverrideEnabled(false);
                        setOverrideReason('');
                      }}
                      className={primaryBtnClass}
                    >
                      Inspect &amp; Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Review Drawer Modal */}
          {selectedSub && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
              <div className="w-full max-w-3xl bg-[#0D1726] border border-white/[0.1] rounded-2xl p-6 space-y-5 max-h-[92vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                  <div>
                    <p className="font-mono text-xs text-[#38BDF8]">{selectedSub.reference}</p>
                    <h2 className="text-lg font-bold text-[#F8FAFC]">{selectedSub.taskTitle}</h2>
                    <p className="text-xs text-[#94A3B8]">
                      Client: {selectedSub.clientName} ({selectedSub.clientEmail}) · Attempt #{selectedSub.attemptNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSub(null)}
                    className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                {selectedSub.suspiciousActivity && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 space-y-1">
                    <p className="font-semibold">Integrity Warnings Detected:</p>
                    <ul className="list-disc pl-4">
                      {selectedSub.suspiciousReasons.map((rs) => (
                        <li key={rs}>{rs}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase text-[#94A3B8]">Checkpoint Answers</h3>
                  {selectedSub.answers.map((a) => (
                    <div key={a.questionId} className="rounded-xl bg-[#070E1A] border border-white/[0.07] p-3 text-xs space-y-1">
                      <p className="text-[#F8FAFC] font-semibold">
                        [{a.checkpointSeconds}s] {a.prompt}
                      </p>
                      <p className="text-[#CBD5E1]">
                        Answer: {a.writtenAnswer || a.submittedAnswers.join(', ') || '—'}
                      </p>
                      <p className="text-[#94A3B8]">
                        Auto-graded: {a.isAutoGraded ? (a.isCorrect ? 'Correct' : 'Incorrect') : 'Manual grading required'} · {a.earnedPoints}/{a.maxPoints} pts
                      </p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/[0.08]">
                  <div>
                    <label className={labelClass}>Final human review score (0–100%, min 75% to approve)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={reviewScoreInput}
                      onChange={(e) => setReviewScoreInput(Number(e.target.value) || 0)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Initial automatic score</label>
                    <div className="rounded-xl bg-[#070E1A] border border-white/[0.08] px-4 py-2.5 text-sm font-bold text-[#00D98B]">
                      {selectedSub.initialScore ?? 0}%
                    </div>
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Reviewer comments / feedback</label>
                  <textarea
                    value={reviewComments}
                    onChange={(e) => setReviewComments(e.target.value)}
                    rows={3}
                    className={inputClass}
                  />
                </div>

                {isAdmin && (
                  <div className="rounded-xl bg-[#080F1B] border border-amber-500/25 p-4 space-y-2">
                    <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overrideEnabled}
                        onChange={(e) => setOverrideEnabled(e.target.checked)}
                        className="accent-amber-400"
                      />
                      <span>Authorized Admin Override (allow approval below score threshold with audit reason)</span>
                    </label>
                    {overrideEnabled && (
                      <input
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="Mandatory written override reason (min 10 chars)..."
                        className={inputClass}
                      />
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDecision('reject')}
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-300 cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDecision('request_corrections')}
                    className={secondaryBtnClass}
                  >
                    Request Corrections
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDecision('approve')}
                    className={`${primaryBtnClass} inline-flex items-center gap-1.5`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve (Unlock Client Signature)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : tab === 'signatures' ? (
        <div className="space-y-4">
          {signatures.length === 0 ? (
            <EmptyState
              title="No electronic signatures recorded yet"
              description="Immutable client completion signatures appear here once clients sign approved assessments."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {signatures.map((sig) => (
                <div
                  key={sig.id}
                  className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#00D98B] font-semibold">
                      <PenTool className="w-3.5 h-3.5" />
                      Immutable ({sig.signatureMethod})
                    </span>
                    <span className="text-[#64748B]">{formatDateTime(sig.signedAt)}</span>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#F8FAFC]">{sig.clientName}</p>
                    <p className="text-xs text-[#94A3B8]">
                      {sig.clientEmail} · {sig.taskReference} ({sig.taskTitle})
                    </p>
                  </div>
                  {sig.signatureDataUrl ? (
                    <img
                      src={sig.signatureDataUrl}
                      alt={`Signature by ${sig.clientName}`}
                      className="h-20 rounded-xl border border-white/[0.1] bg-[#070E1A] object-contain p-2"
                    />
                  ) : (
                    <div className="rounded-xl border border-white/[0.1] bg-[#070E1A] px-4 py-3 font-serif italic text-xl text-[#00D98B]">
                      {sig.typedFullName}
                    </div>
                  )}
                  <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                    &ldquo;{sig.confirmationStatement}&rdquo;
                  </p>
                  {sig.supersedesSignatureId && (
                    <p className="text-[11px] text-amber-300">
                      Supersedes signature: {sig.supersedesSignatureId}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#00D98B]" />
              5-Gate Completion &amp; Wallet Payout Queue
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Rewards are credited atomically &amp; idempotently ONLY when all 5 gates pass: (1) active watch duration, (2) initial score ≥ 65%, (3) review score ≥ 75%, (4) approved decision, and (5) immutable electronic signature.
            </p>
            {submissions.filter((s) => s.reviewDecision === 'approve').length === 0 ? (
              <p className="text-xs text-[#64748B]">No approved submissions queued yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[#64748B] border-b border-white/[0.07]">
                      <th className="py-2 pr-4">Submission</th>
                      <th className="py-2 pr-4">Client</th>
                      <th className="py-2 pr-4">Scores</th>
                      <th className="py-2 pr-4">Signed</th>
                      <th className="py-2 pr-4">Reward</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {submissions
                      .filter((s) => s.reviewDecision === 'approve')
                      .map((sub) => (
                        <tr key={sub.id}>
                          <td className="py-3 pr-4 font-mono text-[#38BDF8]">{sub.reference}</td>
                          <td className="py-3 pr-4 text-[#F8FAFC]">{sub.clientName}</td>
                          <td className="py-3 pr-4 text-[#CBD5E1]">
                            {sub.initialScore ?? '—'}% / {sub.reviewScore ?? '—'}%
                          </td>
                          <td className="py-3 pr-4">
                            {sub.signatureId ? (
                              <span className="text-[#00D98B] font-semibold">Yes</span>
                            ) : (
                              <span className="text-amber-300">Pending</span>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-[#00D98B] font-semibold">
                            {formatMoney(sub.rewardAmount, sub.currency)}
                          </td>
                          <td className="py-3 text-right">
                            {sub.rewardCredited ? (
                              <span className="text-[#00D98B] font-semibold">Paid ({sub.transactionId})</span>
                            ) : (
                              <button
                                type="button"
                                disabled={busy || !sub.signatureId}
                                onClick={() => void handleFinalizePayout(sub)}
                                className={`${primaryBtnClass} py-1.5 px-3 text-xs`}
                              >
                                Finalize &amp; Pay
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-[#0D1726] border border-white/[0.08] rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#F8FAFC]">Recent Video Assessment Audit Logs</h3>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-[#64748B]">No video assessment audit events recorded yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="flex justify-between gap-4 border-b border-white/[0.05] pb-2">
                    <p className="text-[#CBD5E1]">
                      <strong className="text-[#F8FAFC]">{log.action}</strong> · {log.details}
                    </p>
                    <span className="text-[#64748B] whitespace-nowrap">{formatDateTime(log.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
