import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { AlertTriangle, CheckCircle2, Clock, Pause, Play, ShieldAlert } from 'lucide-react';
import { db } from '../../lib/firebase';
import {
  CheckpointAnswerRecord,
  VideoAssessmentQuestion,
  VideoAssessmentSubmission,
  VideoAssessmentTask,
} from '../../lib/communityTypes';
import {
  calculateInitialAssessmentScore,
  evaluateSuspiciousPlayback,
  gradeCheckpointAnswer,
} from '../../lib/videoAssessmentUtils';
import { inputClass, primaryBtnClass, secondaryBtnClass } from '../UIPrimitives';

interface YouTubePlayerInstance {
  getCurrentTime?: () => number;
  getPlayerState?: () => number;
  pauseVideo?: () => void;
  playVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead: boolean) => void;
  destroy?: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, unknown>;
          events?: {
            onStateChange?: (event: { data: number }) => void;
          };
        }
      ) => YouTubePlayerInstance;
      PlayerState?: { PLAYING: number; PAUSED: number; ENDED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.replace('/', '') || null;
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const parts = u.pathname.split('/');
    const embedIdx = parts.indexOf('embed');
    if (embedIdx >= 0 && parts[embedIdx + 1]) return parts[embedIdx + 1];
    return null;
  } catch {
    return null;
  }
}

interface VideoAssessmentPlayerProps {
  task: VideoAssessmentTask;
  submission: VideoAssessmentSubmission;
  onUpdated: (next: VideoAssessmentSubmission) => void;
  onClose: () => void;
}

export function VideoAssessmentPlayer({
  task,
  submission,
  onUpdated,
  onClose,
}: VideoAssessmentPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YouTubePlayerInstance | null>(null);

  const sortedQuestions = useMemo(
    () =>
      [...(task.questions || [])].sort(
        (a, b) => a.checkpointSeconds - b.checkpointSeconds || a.order - b.order
      ),
    [task.questions]
  );

  const [answers, setAnswers] = useState<CheckpointAnswerRecord[]>(submission.answers || []);
  const [elapsedActive, setElapsedActive] = useState<number>(submission.elapsedActiveSeconds || 0);
  const [maxReached, setMaxReached] = useState<number>(submission.maxPlaybackReachedSeconds || 0);
  const [currentTime, setCurrentTime] = useState<number>(submission.lastCheckpointSeconds || 0);
  const [tabBlurs, setTabBlurs] = useState<number>(submission.tabBlurCount || 0);
  const [seekSkips, setSeekSkips] = useState<number>(submission.seekSkipCount || 0);
  const [isPlaying, setIsPlaying] = useState(false);

  const [activeQuestion, setActiveQuestion] = useState<VideoAssessmentQuestion | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [writtenAnswer, setWrittenAnswer] = useState('');
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');

  const answersRef = useRef(answers);
  const activeTimeRef = useRef(elapsedActive);
  const maxReachedRef = useRef(maxReached);
  const tabBlursRef = useRef(tabBlurs);
  const seekSkipsRef = useRef(seekSkips);
  const isPlayingRef = useRef(isPlaying);
  const activeQuestionRef = useRef(activeQuestion);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    activeTimeRef.current = elapsedActive;
  }, [elapsedActive]);
  useEffect(() => {
    maxReachedRef.current = maxReached;
  }, [maxReached]);
  useEffect(() => {
    tabBlursRef.current = tabBlurs;
  }, [tabBlurs]);
  useEffect(() => {
    seekSkipsRef.current = seekSkips;
  }, [seekSkips]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    activeQuestionRef.current = activeQuestion;
  }, [activeQuestion]);

  const answeredIds = useMemo(() => new Set(answers.map((a) => a.questionId)), [answers]);

  const pauseActivePlayer = () => {
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    if (ytPlayerRef.current?.pauseVideo) {
      ytPlayerRef.current.pauseVideo();
    }
    setIsPlaying(false);
  };

  const resumeActivePlayer = () => {
    if (videoRef.current) {
      void videoRef.current.play().catch(() => {});
    }
    if (ytPlayerRef.current?.playVideo) {
      ytPlayerRef.current.playVideo();
    }
  };

  const persistProgress = async (
    nextAnswers: CheckpointAnswerRecord[],
    extra?: Partial<VideoAssessmentSubmission>
  ) => {
    const now = new Date().toISOString();
    const evalSus = evaluateSuspiciousPlayback({
      seekSkipCount: seekSkipsRef.current,
      tabBlurCount: tabBlursRef.current,
      elapsedActiveSeconds: activeTimeRef.current,
      durationSeconds: task.durationSeconds,
    });
    const patch: Partial<VideoAssessmentSubmission> = {
      elapsedActiveSeconds: activeTimeRef.current,
      maxPlaybackReachedSeconds: maxReachedRef.current,
      tabBlurCount: tabBlursRef.current,
      seekSkipCount: seekSkipsRef.current,
      suspiciousActivity: evalSus.suspicious,
      suspiciousReasons: evalSus.reasons,
      answers: nextAnswers,
      questionsAnsweredCount: nextAnswers.length,
      totalQuestionsCount: sortedQuestions.length,
      updatedAt: now,
      ...extra,
    };
    try {
      await updateDoc(doc(db, 'videoAssessmentSubmissions', submission.id), patch);
      onUpdated({ ...submission, ...patch } as VideoAssessmentSubmission);
    } catch {
      // Heartbeat retry happens next interval
    }
  };

  const checkForDueCheckpoint = (playbackSeconds: number) => {
    if (activeQuestionRef.current) return;
    if (!task.checkpointsEnabled && sortedQuestions.length === 0) return;
    const answeredSet = new Set(answersRef.current.map((a) => a.questionId));
    const due = sortedQuestions.find(
      (q) => !answeredSet.has(q.id) && playbackSeconds >= q.checkpointSeconds
    );
    if (due) {
      pauseActivePlayer();
      setActiveQuestion(due);
      setSelectedOptions([]);
      setWrittenAnswer('');
      setError('');
      void persistProgress(answersRef.current, {
        status: 'assessment_in_progress',
        lastCheckpointSeconds: due.checkpointSeconds,
      });
    }
  };

  // Track active playing time ONLY (never increments when paused or tab hidden)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!isPlayingRef.current || activeQuestionRef.current || document.hidden) return;
      setElapsedActive((prev) => prev + 1);

      if (task.sourceType === 'youtube' && ytPlayerRef.current?.getCurrentTime) {
        const ytTime = Math.floor(ytPlayerRef.current.getCurrentTime() || 0);
        if (ytTime > maxReachedRef.current + 6) {
          setSeekSkips((s) => s + 1);
          ytPlayerRef.current.seekTo?.(maxReachedRef.current, true);
          return;
        }
        setCurrentTime(ytTime);
        if (ytTime > maxReachedRef.current) setMaxReached(ytTime);
        checkForDueCheckpoint(ytTime);
      }
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.sourceType, sortedQuestions]);

  // Heartbeat save every 15 seconds strictly while playing (quota-safe)
  useEffect(() => {
    const hb = window.setInterval(() => {
      if (isPlayingRef.current && !activeQuestionRef.current) {
        void persistProgress(answersRef.current, { status: 'watching' });
      }
    }, 15_000);
    return () => window.clearInterval(hb);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submission.id]);

  // Track tab switches / blur events
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && isPlayingRef.current) {
        setTabBlurs((c) => c + 1);
        pauseActivePlayer();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Initialize YouTube IFrame API player if sourceType === 'youtube'
  useEffect(() => {
    if (task.sourceType !== 'youtube' || !ytContainerRef.current) return;
    const videoId = extractYouTubeId(task.videoUrl);
    if (!videoId) {
      setError('Invalid YouTube video URL configured for this assessment.');
      return;
    }

    let cancelled = false;
    const mountPlayer = () => {
      if (cancelled || !ytContainerRef.current || !window.YT) return;
      ytPlayerRef.current = new window.YT.Player(ytContainerRef.current, {
        videoId,
        playerVars: { rel: 0, modestbranding: 1, disablekb: 1 },
        events: {
          onStateChange: (ev) => {
            if (ev.data === 1) setIsPlaying(true);
            else setIsPlaying(false);
          },
        },
      });
    };

    if (window.YT?.Player) {
      mountPlayer();
    } else {
      const existing = document.getElementById('yt-iframe-api');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
      window.onYouTubeIframeAPIReady = mountPlayer;
    }

    return () => {
      cancelled = true;
      ytPlayerRef.current?.destroy?.();
      ytPlayerRef.current = null;
    };
  }, [task.sourceType, task.videoUrl]);

  // Direct HTML5 Video anti-skip & checkpoint hooks
  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    const t = Math.floor(el.currentTime || 0);
    if (t > maxReachedRef.current + 5) {
      setSeekSkips((s) => s + 1);
      el.currentTime = maxReachedRef.current;
      return;
    }
    setCurrentTime(t);
    if (t > maxReachedRef.current) setMaxReached(t);
    checkForDueCheckpoint(t);
  };

  const handleSubmitCheckpointAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuestion) return;
    if (answeredIds.has(activeQuestion.id)) {
      setActiveQuestion(null);
      return;
    }

    if (activeQuestion.type === 'short_answer') {
      if (writtenAnswer.trim().length < 2) {
        setError('Please enter your answer before continuing.');
        return;
      }
    } else if (selectedOptions.length === 0) {
      setError('Please select an answer before continuing.');
      return;
    }

    setSubmittingAnswer(true);
    setError('');
    try {
      const record = gradeCheckpointAnswer(activeQuestion, selectedOptions, writtenAnswer);
      const nextAnswers = [...answers, record];
      setAnswers(nextAnswers);
      await persistProgress(nextAnswers, {
        status: 'watching',
        lastCheckpointSeconds: activeQuestion.checkpointSeconds,
      });
      setActiveQuestion(null);
      setSelectedOptions([]);
      setWrittenAnswer('');
      resumeActivePlayer();
    } catch {
      setError('Could not save your checkpoint answer. Please try again.');
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const minWatchRequired = Math.max(5, Math.floor(task.durationSeconds * 0.9));
  const watchSatisfied = elapsedActive >= minWatchRequired;
  const unansweredCount = sortedQuestions.filter((q) => !answeredIds.has(q.id)).length;
  const canSubmitAssessment = watchSatisfied && unansweredCount === 0;

  const handleFinalizeSubmission = async () => {
    if (!canSubmitAssessment) {
      setError(
        `Complete the active viewing requirement (${elapsedActive}s / ${minWatchRequired}s) and answer all checkpoint questions (${unansweredCount} remaining).`
      );
      return;
    }

    setFinishing(true);
    setError('');
    try {
      const scoreInfo = calculateInitialAssessmentScore(
        sortedQuestions,
        answers,
        task.minInitialScore || 65
      );
      const nextStatus = scoreInfo.passed ? 'awaiting_review' : 'assessment_failed';
      const now = new Date().toISOString();

      await persistProgress(answers, {
        initialScore: scoreInfo.score,
        initialPassed: scoreInfo.passed,
        status: nextStatus,
        submittedAt: now,
      });
      onClose();
    } catch {
      setError('Failed to submit your video assessment. Please try again.');
    } finally {
      setFinishing(false);
    }
  };

  const progressPct = Math.min(100, Math.round((elapsedActive / Math.max(1, task.durationSeconds)) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-[#38BDF8]">{task.reference}</p>
          <h2 className="text-xl font-bold text-[#F8FAFC]">{task.title}</h2>
        </div>
        <button type="button" onClick={onClose} className={secondaryBtnClass}>
          Save & Exit Player
        </button>
      </div>

      {/* Live viewing telemetry */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl bg-[#070E1A] border border-white/[0.08] p-3">
          <p className="text-[#94A3B8] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#00D98B]" /> Active Watch Time
          </p>
          <p className="text-sm font-bold text-[#F8FAFC] mt-1 tabular-nums">
            {elapsedActive}s / {minWatchRequired}s
          </p>
        </div>
        <div className="rounded-xl bg-[#070E1A] border border-white/[0.08] p-3">
          <p className="text-[#94A3B8]">Checkpoints Answered</p>
          <p className="text-sm font-bold text-[#F8FAFC] mt-1 tabular-nums">
            {answers.length} / {sortedQuestions.length}
          </p>
        </div>
        <div className="rounded-xl bg-[#070E1A] border border-white/[0.08] p-3">
          <p className="text-[#94A3B8]">Player State</p>
          <p className="text-sm font-bold mt-1 flex items-center gap-1.5 text-[#38BDF8]">
            {isPlaying ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {activeQuestion ? 'Checkpoint Paused' : isPlaying ? 'Playing' : 'Paused'}
          </p>
        </div>
        <div className="rounded-xl bg-[#070E1A] border border-white/[0.08] p-3">
          <p className="text-[#94A3B8]">Integrity Flags</p>
          <p className={`text-sm font-bold mt-1 ${seekSkips > 0 || tabBlurs >= 3 ? 'text-amber-400' : 'text-[#00D98B]'}`}>
            {seekSkips} skips · {tabBlurs} blurs
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2.5 rounded-full bg-white/[0.08] overflow-hidden">
        <div
          className="h-full bg-[#00D98B] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {(seekSkips > 0 || tabBlurs > 0) && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          Forward seeking and switching tabs are logged for reviewer inspection. Keep this tab focused while playing.
        </div>
      )}

      {/* Video Player */}
      <div className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-black aspect-video">
        {task.sourceType === 'direct_video' ? (
          <video
            ref={videoRef}
            src={task.videoUrl}
            controls
            controlsList="nodownload noplaybackrate"
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              checkForDueCheckpoint(task.durationSeconds);
            }}
            onTimeUpdate={handleTimeUpdate}
            className="w-full h-full object-contain"
          />
        ) : (
          <div ref={ytContainerRef} className="w-full h-full" />
        )}

        {/* Checkpoint Question Overlay — strictly blocks playback until answered */}
        {activeQuestion && (
          <div className="absolute inset-0 bg-[#050A12]/95 backdrop-blur-md p-6 sm:p-8 flex items-center justify-center overflow-y-auto">
            <form
              onSubmit={handleSubmitCheckpointAnswer}
              className="w-full max-w-xl bg-[#0D1726] border border-[#00D98B]/40 rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#00D98B] font-semibold uppercase tracking-wider">
                  Checkpoint Question · {activeQuestion.checkpointSeconds}s
                </span>
                <span className="text-[#94A3B8]">{activeQuestion.points} pt(s)</span>
              </div>
              <h3 className="text-base font-bold text-[#F8FAFC] leading-snug">{activeQuestion.prompt}</h3>

              {activeQuestion.type === 'short_answer' ? (
                <textarea
                  value={writtenAnswer}
                  onChange={(e) => setWrittenAnswer(e.target.value)}
                  rows={3}
                  placeholder="Write your truthful answer here..."
                  className={inputClass}
                  required
                />
              ) : (
                <div className="space-y-2">
                  {(activeQuestion.type === 'true_false'
                    ? ['True', 'False']
                    : activeQuestion.options || []
                  ).map((opt) => {
                    const isMulti = activeQuestion.type === 'multiple_answer';
                    const checked = selectedOptions.includes(opt);
                    return (
                      <label
                        key={opt}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-sm cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#00D98B] bg-[#00D98B]/10 text-[#F8FAFC]'
                            : 'border-white/[0.08] bg-[#070E1A] text-[#CBD5E1] hover:border-white/20'
                        }`}
                      >
                        <input
                          type={isMulti ? 'checkbox' : 'radio'}
                          name={`q_${activeQuestion.id}`}
                          checked={checked}
                          onChange={() => {
                            if (isMulti) {
                              setSelectedOptions((prev) =>
                                prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]
                              );
                            } else {
                              setSelectedOptions([opt]);
                            }
                          }}
                          className="accent-[#00D98B]"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {error && (
                <p className="text-xs text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {error}
                </p>
              )}

              <button type="submit" disabled={submittingAnswer} className={`${primaryBtnClass} w-full`}>
                {submittingAnswer ? 'Saving answer...' : 'Submit Answer & Resume Video'}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Instructions & Final Submission */}
      <div className="rounded-2xl bg-[#0D1726] border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-xs text-[#94A3B8] space-y-1">
          <p className="text-sm font-semibold text-[#F8FAFC]">
            Initial pass mark: {task.minInitialScore || 65}% · Human review pass mark: {task.minReviewScore || 75}%
          </p>
          <p>
            Active viewing pauses never count toward required duration. Submit once all checkpoints are answered and active time reaches {minWatchRequired}s.
            {task.sourceType === 'direct_video' && ` Current playback: ${currentTime}s.`}
          </p>
          {error && !activeQuestion && <p className="text-rose-300 pt-1">{error}</p>}
        </div>
        <button
          type="button"
          disabled={!canSubmitAssessment || finishing}
          onClick={() => void handleFinalizeSubmission()}
          className={`${primaryBtnClass} inline-flex items-center gap-2 whitespace-nowrap`}
        >
          <CheckCircle2 className="w-4 h-4" />
          {finishing ? 'Grading & submitting...' : 'Submit Assessment for Review'}
        </button>
      </div>
    </div>
  );
}
