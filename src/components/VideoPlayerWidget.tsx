import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Pause, Play, ShieldAlert } from 'lucide-react';
import { VideoCampaign } from '../lib/types';
import { extractYouTubeId, isValidSafeUrl } from '../lib/validators';

interface VideoPlayerWidgetProps {
  campaign: VideoCampaign;
  onProgress: (state: {
    watchedSeconds: number;
    tabBlurCount: number;
    seekSkipDetected: boolean;
    playbackMethod: string;
  }) => void;
  onComplete: (state: {
    watchedSeconds: number;
    tabBlurCount: number;
    seekSkipDetected: boolean;
    playbackMethod: string;
  }) => void;
  submitting?: boolean;
}

export function VideoPlayerWidget({
  campaign,
  onProgress,
  onComplete,
  submitting = false,
}: VideoPlayerWidgetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastAllowedTimeRef = useRef(0);
  const [watchedSeconds, setWatchedSeconds] = useState(0);
  const [tabBlurCount, setTabBlurCount] = useState(0);
  const [seekSkipDetected, setSeekSkipDetected] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [externalStarted, setExternalStarted] = useState(false);
  const [warning, setWarning] = useState('');

  const safeUrl = isValidSafeUrl(campaign.videoUrl) ? campaign.videoUrl : '';
  const youtubeId = campaign.sourceType === 'youtube' ? extractYouTubeId(campaign.videoUrl) : null;
  const required = Math.max(5, Number(campaign.requiredWatchSeconds) || 30);
  const pct = Math.min(100, Math.round((watchedSeconds / required) * 100));
  const metThreshold = watchedSeconds >= required;

  // Detect tab switching / hidden page during active viewing
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && (isPlaying || externalStarted)) {
        setTabBlurCount((c) => c + 1);
        setWarning('Tab switch detected. Keep this tab active during playback verification.');
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isPlaying, externalStarted]);

  // Controlled playback timer for YouTube embed / external link review sessions
  useEffect(() => {
    if (campaign.sourceType === 'direct_video') return;
    if (!externalStarted) return;

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setWatchedSeconds((prev) => {
          const next = prev + 1;
          return next;
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [campaign.sourceType, externalStarted]);

  // Periodic heartbeat callback every 10s
  useEffect(() => {
    if (watchedSeconds > 0 && watchedSeconds % 10 === 0) {
      onProgress({
        watchedSeconds,
        tabBlurCount,
        seekSkipDetected,
        playbackMethod:
          campaign.sourceType === 'direct_video'
            ? 'html5_playback_api'
            : campaign.sourceType === 'youtube'
            ? 'youtube_embed_timer'
            : 'external_manual_review',
      });
    }
  }, [watchedSeconds, tabBlurCount, seekSkipDetected, campaign.sourceType, onProgress]);

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const current = v.currentTime;
    const delta = current - lastAllowedTimeRef.current;

    if (delta > 3.5) {
      // Student attempted to skip forward past unplayed segment
      setSeekSkipDetected(true);
      setWarning('Forward seeking detected and flagged for reviewer inspection.');
      v.currentTime = lastAllowedTimeRef.current;
      return;
    }

    if (delta > 0 && delta <= 3.5) {
      lastAllowedTimeRef.current = current;
      setWatchedSeconds((prev) => Math.max(prev, Math.floor(current)));
    }
  };

  const handleCompleteClick = () => {
    onComplete({
      watchedSeconds,
      tabBlurCount,
      seekSkipDetected,
      playbackMethod:
        campaign.sourceType === 'direct_video'
          ? 'html5_playback_api'
          : campaign.sourceType === 'youtube'
          ? 'youtube_embed_timer'
          : 'external_manual_review',
    });
  };

  if (!safeUrl) {
    return (
      <div className="bg-[#080F1B] border border-rose-500/30 rounded-2xl p-6 text-sm text-rose-300">
        This campaign URL failed safety validation and cannot be embedded.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Verification transparency banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#94A3B8] bg-[#080F1B] border border-white/[0.08] rounded-xl px-4 py-3">
        <div>
          <span className="font-semibold text-[#F8FAFC]">Verification Method: </span>
          {campaign.sourceType === 'direct_video' && 'Direct HTML5 playback progress tracking (skip-guarded)'}
          {campaign.sourceType === 'youtube' && 'YouTube embed with active-tab session timer (requires reviewer confirmation)'}
          {campaign.sourceType === 'external_link' && 'External link — playback cannot be directly measured; marked for manual review'}
        </div>
        <div className="tabular-nums font-mono text-[#38BDF8] whitespace-nowrap">
          {Math.min(watchedSeconds, required)}s / {required}s ({pct}%)
        </div>
      </div>

      {/* Player surface */}
      {campaign.sourceType === 'direct_video' && (
        <div className="rounded-2xl overflow-hidden bg-black border border-white/[0.08]">
          <video
            ref={videoRef}
            src={safeUrl}
            controls
            playsInline
            controlsList="nodownload"
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onTimeUpdate={handleTimeUpdate}
            onEnded={() => {
              setIsPlaying(false);
              if (videoRef.current) {
                setWatchedSeconds((prev) => Math.max(prev, Math.floor(videoRef.current!.duration || 0)));
              }
            }}
            className="w-full max-h-[460px] object-contain"
          />
        </div>
      )}

      {campaign.sourceType === 'youtube' && youtubeId && (
        <div className="space-y-3">
          <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/[0.08]">
            <iframe
              src={`https://www.youtube.com/embed/${youtubeId}?rel=0&modestbranding=1`}
              title={campaign.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setExternalStarted((s) => !s)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.07] border border-white/10 text-sm font-medium text-[#F8FAFC] hover:bg-white/[0.12] cursor-pointer"
            >
              {externalStarted ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {externalStarted ? 'Pause session timer' : 'Start active viewing timer'}
            </button>
            <span className="text-xs text-[#94A3B8]">
              Because third-party YouTube iframes limit direct frame telemetry, keep this tab open while watching.
            </span>
          </div>
        </div>
      )}

      {campaign.sourceType === 'external_link' && (
        <div className="bg-[#080F1B] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm text-[#CBD5E1] leading-relaxed">
              <p className="font-semibold text-[#F8FAFC] mb-1">External Video Notice</p>
              <p className="text-[#94A3B8]">
                TASKPAY.COM cannot directly verify playback on this third-party domain. Your session timer and focus signals will be submitted for manual review before any reward is credited.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setExternalStarted(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-sm font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25"
            >
              <ExternalLink className="w-4 h-4" />
              Open Campaign Video
            </a>
            <button
              type="button"
              onClick={() => setExternalStarted((s) => !s)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-[#F8FAFC] cursor-pointer"
            >
              {externalStarted ? 'Pause Timer' : 'Start Session Timer'}
            </button>
          </div>
        </div>
      )}

      {/* Progress bar */}
      <div className="space-y-2">
        <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full bg-[#00D98B] transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
          <span>
            Tab blurs recorded: <strong className="text-[#F8FAFC] tabular-nums">{tabBlurCount}</strong>
            <span aria-hidden="true"> · </span>
            Seek skip flag: <strong className={seekSkipDetected ? 'text-rose-400' : 'text-[#00D98B]'}>{seekSkipDetected ? 'Yes' : 'No'}</strong>
          </span>
          {warning && (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <ShieldAlert className="w-3.5 h-3.5" />
              {warning}
            </span>
          )}
        </div>
      </div>

      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-[#94A3B8]">
          Completion submits a verification record for Video Reviewer approval. Rewards are never auto-credited merely for opening a URL.
        </p>
        <button
          type="button"
          disabled={!metThreshold || submitting}
          onClick={handleCompleteClick}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00D98B] px-5 py-2.5 text-sm font-semibold text-[#050A12] hover:bg-[#00c47d] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? 'Submitting...' : metThreshold ? 'Submit for Review' : `Watch ${required - watchedSeconds}s more`}
        </button>
      </div>
    </div>
  );
}
