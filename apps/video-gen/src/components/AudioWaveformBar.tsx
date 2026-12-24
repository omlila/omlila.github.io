import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Upload,
  Music,
  Scissors,
} from 'lucide-react';
import type { ClipRangeConfig } from '../types';
import { extractAudioWaveformPeaks } from '../utils/thumbnailGenerator';
import { getEffectiveTimeWindow } from '../utils/studioTimeline';

interface AudioWaveformBarProps {
  audioUrl: string;
  audioName: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  videoFadeInSec?: number;
  videoFadeOutSec?: number;
  audioFadeInSec?: number;
  audioFadeOutSec?: number;
  clipRange?: ClipRangeConfig;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onVolumeChange: (vol: number) => void;
  onUploadAudio: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onQuickClipRange: (seconds: number | null) => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const AudioWaveformBar: React.FC<AudioWaveformBarProps> = ({
  audioUrl,
  audioName,
  isPlaying,
  currentTime,
  duration,
  volume,
  videoFadeInSec = 0,
  videoFadeOutSec = 0,
  audioFadeInSec = 0,
  audioFadeOutSec = 0,
  clipRange,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onUploadAudio,
  onQuickClipRange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [peaksState, setPeaksState] = useState<{ url: string; peaks: number[] }>({ url: '', peaks: [] });
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [mutedBackupVol, setMutedBackupVol] = useState(0.8);

  const safeDuration = Math.max(1, duration || 24);
  const effectiveWin = getEffectiveTimeWindow(safeDuration, clipRange);
  const peaks = peaksState.url === audioUrl ? peaksState.peaks : [];

  useEffect(() => {
    let cancelled = false;
    if (!audioUrl) return;
    extractAudioWaveformPeaks(audioUrl, 110).then((extracted) => {
      if (!cancelled) setPeaksState({ url: audioUrl, peaks: extracted });
    });
    return () => {
      cancelled = true;
    };
  }, [audioUrl]);

  // Draw crisp HiDPI waveform + playhead + fade envelopes + Reel clip range
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const cssW = Math.max(120, Math.floor(rect.width));
    const cssH = 44;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const styles = getComputedStyle(document.documentElement);
    const primary = styles.getPropertyValue('--md-sys-color-primary').trim() || '#34d399';
    const secondary = styles.getPropertyValue('--md-sys-color-secondary').trim() || '#fbbf24';
    const barMuted = 'rgba(148, 163, 184, 0.28)';

    // Fallback gentle deterministic bars if audio waveform hasn't decoded yet
    const barData =
      peaks.length > 0
        ? peaks
        : Array.from({ length: 90 }, (_, i) =>
            0.22 + 0.55 * Math.abs(Math.sin(i * 0.34) * Math.cos(i * 0.13))
          );

    const barCount = barData.length;
    const gap = 2;
    const barW = Math.max(1.5, (cssW - gap * (barCount - 1)) / barCount);
    const playRatio = Math.max(0, Math.min(1, currentTime / safeDuration));
    const playX = playRatio * cssW;

    // Shaded active Reel Clip Window if enabled
    if (effectiveWin.isClipped) {
      const startX = (effectiveWin.startSec / safeDuration) * cssW;
      const endX = (effectiveWin.endSec / safeDuration) * cssW;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(0, 0, startX, cssH);
      ctx.fillRect(endX, 0, cssW - endX, cssH);

      ctx.fillStyle = 'rgba(52, 211, 153, 0.08)';
      ctx.fillRect(startX, 0, endX - startX, cssH);

      ctx.fillStyle = primary;
      ctx.fillRect(startX, 0, 2, cssH);
      ctx.fillRect(Math.max(startX + 2, endX - 2), 0, 2, cssH);
    }

    // Draw symmetric waveform bars
    const midY = cssH / 2;
    for (let i = 0; i < barCount; i++) {
      const x = i * (barW + gap);
      const h = Math.max(4, barData[i] * (cssH - 12));
      const barCenterX = x + barW / 2;
      const isPlayed = barCenterX <= playX;
      ctx.fillStyle = isPlayed ? primary : barMuted;
      ctx.globalAlpha = isPlayed ? 0.92 : 0.72;
      ctx.beginPath();
      ctx.roundRect(x, midY - h / 2, barW, h, 1.5);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Subtle visual ramp markers for Fade In / Fade Out
    const fadeIn = Math.max(videoFadeInSec, audioFadeInSec);
    const fadeOut = Math.max(videoFadeOutSec, audioFadeOutSec);
    const winStartX = (effectiveWin.startSec / safeDuration) * cssW;
    const winEndX = (effectiveWin.endSec / safeDuration) * cssW;

    if (fadeIn > 0) {
      const fadeW = Math.min(winEndX - winStartX, (fadeIn / safeDuration) * cssW);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(winStartX, cssH - 4);
      ctx.lineTo(winStartX + fadeW, 5);
      ctx.stroke();
    }
    if (fadeOut > 0) {
      const fadeW = Math.min(winEndX - winStartX, (fadeOut / safeDuration) * cssW);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(winEndX - fadeW, 5);
      ctx.lineTo(winEndX, cssH - 4);
      ctx.stroke();
    }

    // Crisp Playhead Needle
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.max(0, Math.min(cssW - 2, playX - 1)), 2, 2, cssH - 4);
    ctx.beginPath();
    ctx.arc(Math.max(4, Math.min(cssW - 4, playX)), 5, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }, [
    peaks,
    currentTime,
    safeDuration,
    effectiveWin.isClipped,
    effectiveWin.startSec,
    effectiveWin.endSec,
    videoFadeInSec,
    videoFadeOutSec,
    audioFadeInSec,
    audioFadeOutSec,
  ]);

  const scrubFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(Number((ratio * safeDuration).toFixed(2)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    scrubFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    scrubFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    setIsScrubbing(false);
  };

  const handleToggleMute = () => {
    if (volume > 0) {
      setMutedBackupVol(volume);
      onVolumeChange(0);
    } else {
      onVolumeChange(mutedBackupVol || 0.8);
    }
  };

  const activeClipPreset = !effectiveWin.isClipped
    ? 'full'
    : Math.abs(effectiveWin.durationSec - 15) < 1
    ? '15'
    : Math.abs(effectiveWin.durationSec - 30) < 1
    ? '30'
    : Math.abs(effectiveWin.durationSec - 60) < 1
    ? '60'
    : 'custom';

  return (
    <div className="md-surface-container px-4 py-3 space-y-2.5">
      {/* Row 1: Transport + Waveform Scrubber + Volume */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause playback' : 'Play preview'}
            className="w-9 h-9 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] flex items-center justify-center hover:brightness-110 transition cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--md-sys-color-surface-container)]"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSeek(effectiveWin.isClipped ? effectiveWin.startSec : 0)}
            title="Restart from beginning"
            aria-label="Restart from beginning"
            className="w-8 h-8 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] flex items-center justify-center transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="text-xs font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] shrink-0 min-w-[82px]">
          <span className="text-[var(--md-sys-color-on-surface)] font-semibold">
            {formatTime(currentTime)}
          </span>
          <span> / {formatTime(safeDuration)}</span>
        </div>

        {/* Interactive Audio Waveform Scrubber */}
        <div
          ref={containerRef}
          role="slider"
          tabIndex={0}
          aria-label="Audio timeline scrubber"
          aria-valuemin={0}
          aria-valuemax={Math.round(safeDuration)}
          aria-valuenow={Math.round(currentTime)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              onSeek(Math.min(safeDuration, currentTime + 1));
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              onSeek(Math.max(0, currentTime - 1));
            }
          }}
          className="relative flex-1 h-11 rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden cursor-ew-resize select-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)] focus-visible:outline-none"
        >
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>

        {/* Compact Volume Control */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={volume === 0 ? 'Unmute audio' : 'Mute audio'}
            className="text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer p-1"
          >
            {volume === 0 ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            aria-label="Audio volume"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="w-20"
          />
        </div>
      </div>

      {/* Row 2: Active Track + Quick Replace + Quick Reel Length Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]/60 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Music className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" aria-hidden="true" />
          <span className="font-medium text-[var(--md-sys-color-on-surface)] truncate max-w-[200px]">
            {audioName}
          </span>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)] cursor-pointer transition font-medium">
            <Upload className="w-3 h-3" aria-hidden="true" />
            <span>Change Audio</span>
            <input
              type="file"
              accept="audio/*,.wav,.mp3,.aac,.flac,.m4a,.ogg"
              onChange={onUploadAudio}
              className="hidden"
            />
          </label>
        </div>

        {/* Quick Reel Clip Range Selector */}
        <div className="flex items-center gap-1.5" role="group" aria-label="Reel length selector">
          <span className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] hidden md:inline-flex items-center gap-1 mr-0.5">
            <Scissors className="w-3 h-3" aria-hidden="true" />
            <span>Length:</span>
          </span>
          {([
            { id: 'full', label: 'Full', sec: null },
            { id: '15', label: '15s', sec: 15 },
            { id: '30', label: '30s', sec: 30 },
            { id: '60', label: '60s', sec: 60 },
          ] as const).map((opt) => {
            const isDisabled = opt.sec !== null && safeDuration < opt.sec + 0.5;
            const isActive = activeClipPreset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isDisabled}
                onClick={() => onQuickClipRange(opt.sec)}
                aria-pressed={isActive}
                title={
                  isDisabled
                    ? `Audio is shorter than ${opt.label}`
                    : opt.sec
                    ? `Clip a ${opt.label} Reel/Short segment`
                    : 'Use full track length'
                }
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  isActive
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/60'
                    : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border border-transparent hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
          {effectiveWin.isClipped && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--md-sys-color-primary)] ml-1">
              {formatTime(effectiveWin.startSec)}–{formatTime(effectiveWin.endSec)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
