import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Upload,
  Music,
  Scissors,
  Flag,
  X,
} from 'lucide-react';
import type { ClipRangeConfig } from '../types';
import { extractAudioWaveformPeaks } from '../utils/thumbnailGenerator';
import {
  getEffectiveTimeWindow,
  snapClipWindowToPoint,
  updateClipRangeByDrag,
  type ClipRangeDragMode,
} from '../utils/studioTimeline';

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
  markers?: number[];
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onVolumeChange: (vol: number) => void;
  onUploadAudio: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onQuickClipRange: (seconds: number | 'custom' | null) => void;
  onChangeClipRange: (range: ClipRangeConfig) => void;
  onClipRangeDragStart?: () => void;
  onAddMarker?: (timeSec: number) => void;
  onRemoveMarker?: (timeSec: number) => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatPreciseTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = (safe % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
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
  markers = [],
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onUploadAudio,
  onQuickClipRange,
  onChangeClipRange,
  onClipRangeDragStart,
  onAddMarker,
  onRemoveMarker,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cleanupDragListenersRef = useRef<(() => void) | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const [peaksState, setPeaksState] = useState<{ url: string; peaks: number[] }>({ url: '', peaks: [] });
  const [activeRangeDrag, setActiveRangeDrag] = useState<ClipRangeDragMode | null>(null);
  const [mutedBackupVol, setMutedBackupVol] = useState(0.8);

  const safeDuration = Math.max(1, duration || 24);
  const effectiveWin = getEffectiveTimeWindow(safeDuration, clipRange);
  const peaks = peaksState.url === audioUrl ? peaksState.peaks : [];

  // 5 clean evenly spaced ruler ticks across the full audio duration
  const rulerTicks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      ratio,
      sec: ratio * safeDuration,
      label: formatTime(ratio * safeDuration),
    }));
  }, [safeDuration]);

  useEffect(() => {
    let cancelled = false;
    if (!audioUrl) return;
    extractAudioWaveformPeaks(audioUrl, 120).then((extracted) => {
      if (!cancelled) setPeaksState({ url: audioUrl, peaks: extracted });
    });
    return () => {
      cancelled = true;
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      cleanupDragListenersRef.current?.();
    };
  }, []);

  // Draw crisp HiDPI waveform + playhead + fade envelopes + dimmed outside clip range
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const cssW = Math.max(120, Math.floor(rect.width));
    const cssH = 56;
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

    const barData =
      peaks.length > 0
        ? peaks
        : Array.from({ length: 96 }, (_, i) =>
            0.22 + 0.55 * Math.abs(Math.sin(i * 0.34) * Math.cos(i * 0.13))
          );

    const barCount = barData.length;
    const gap = 2;
    const barW = Math.max(1.5, (cssW - gap * (barCount - 1)) / barCount);
    const playRatio = Math.max(0, Math.min(1, currentTime / safeDuration));
    const playX = playRatio * cssW;

    const winStartX = (effectiveWin.startSec / safeDuration) * cssW;
    const winEndX = (effectiveWin.endSec / safeDuration) * cssW;

    // Draw symmetric waveform bars
    const waveTop = 6;
    const waveH = cssH - 12;
    const midY = waveTop + waveH / 2;
    for (let i = 0; i < barCount; i++) {
      const x = i * (barW + gap);
      const h = Math.max(4, barData[i] * (waveH - 4));
      const barCenterX = x + barW / 2;
      const insideWindow = !effectiveWin.isClipped || (barCenterX >= winStartX && barCenterX <= winEndX);
      const isPlayed = barCenterX <= playX && insideWindow;
      ctx.fillStyle = isPlayed ? primary : insideWindow ? 'rgba(226, 232, 240, 0.44)' : barMuted;
      ctx.globalAlpha = insideWindow ? (isPlayed ? 0.95 : 0.78) : 0.34;
      ctx.beginPath();
      ctx.roundRect(x, midY - h / 2, barW, h, 1.5);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Dim areas outside the active clip window
    if (effectiveWin.isClipped) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(0, 0, winStartX, cssH);
      ctx.fillRect(winEndX, 0, cssW - winEndX, cssH);
    }

    // Subtle visual ramp markers for Fade In / Fade Out
    const fadeIn = Math.max(videoFadeInSec, audioFadeInSec);
    const fadeOut = Math.max(videoFadeOutSec, audioFadeOutSec);

    if (fadeIn > 0) {
      const fadeW = Math.min(winEndX - winStartX, (fadeIn / safeDuration) * cssW);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(winStartX, cssH - 4);
      ctx.lineTo(winStartX + fadeW, 8);
      ctx.stroke();
    }
    if (fadeOut > 0) {
      const fadeW = Math.min(winEndX - winStartX, (fadeOut / safeDuration) * cssW);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(winEndX - fadeW, 8);
      ctx.lineTo(winEndX, cssH - 4);
      ctx.stroke();
    }

    // Crisp Playhead Needle
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.max(0, Math.min(cssW - 2, playX - 1)), 2, 2, cssH - 4);
    ctx.beginPath();
    ctx.arc(Math.max(4, Math.min(cssW - 4, playX)), 5, 3.2, 0, Math.PI * 2);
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

  const timeFromClientX = (clientX: number): number => {
    const el = containerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Number((ratio * safeDuration).toFixed(2));
  };

  /**
   * Starts a zero-latency window-tracked drag:
   * - 'move': slides the entire selected duration window smoothly across the waveform (Facebook Reels style)
   * - 'start': stretches/shrinks the left Start edge
   * - 'end': stretches/shrinks the right End edge
   * Avoids audio stutter during active playback by jumping cleanly on release, while updating preview frames live when paused.
   */
  const beginRangeDrag = (
    mode: ClipRangeDragMode,
    startClientX: number,
    initialRange: { startSec: number; endSec: number },
    allowClickToSeekInside: boolean
  ) => {
    cleanupDragListenersRef.current?.();
    onClipRangeDragStart?.();
    setActiveRangeDrag(mode);

    let movedEnough = false;
    let latestRange: ClipRangeConfig = {
      enabled: true,
      startSec: initialRange.startSec,
      endSec: initialRange.endSec,
    };

    const onWinMove = (ev: PointerEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const deltaPx = ev.clientX - startClientX;
      if (!movedEnough && Math.abs(deltaPx) >= 3) {
        movedEnough = true;
      }
      if (!movedEnough && allowClickToSeekInside) return;

      const rect = container.getBoundingClientRect();
      const deltaSec = (deltaPx / Math.max(1, rect.width)) * safeDuration;
      latestRange = updateClipRangeByDrag(initialRange, mode, deltaSec, safeDuration, 1.0);
      onChangeClipRange(latestRange);

      // Update preview canvas immediately while paused (avoiding audio stutter when playing)
      if (!isPlayingRef.current) {
        if (mode === 'start' || mode === 'move') {
          onSeek(latestRange.startSec);
        } else {
          onSeek(Math.max(latestRange.startSec, Number((latestRange.endSec - 0.1).toFixed(2))));
        }
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
      cleanupDragListenersRef.current = null;
    };

    const onWinUp = (ev: PointerEvent) => {
      cleanup();
      setActiveRangeDrag(null);
      if (allowClickToSeekInside && !movedEnough) {
        onSeek(timeFromClientX(ev.clientX));
      } else if (movedEnough) {
        // On release, cleanly seek playback to the new start (or end preview)
        if (mode === 'start' || mode === 'move') {
          onSeek(latestRange.startSec);
        } else {
          onSeek(Math.max(latestRange.startSec, Number((latestRange.endSec - 0.1).toFixed(2))));
        }
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    cleanupDragListenersRef.current = cleanup;
  };

  // Dedicated playhead scrubber (used by the top time ruler AND full-track waveform mode)
  const beginPlayheadScrub = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    e.preventDefault();
    cleanupDragListenersRef.current?.();
    onSeek(timeFromClientX(e.clientX));

    const onScrubMove = (ev: PointerEvent) => {
      onSeek(timeFromClientX(ev.clientX));
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onScrubMove);
      window.removeEventListener('pointerup', onScrubUp);
      window.removeEventListener('pointercancel', onScrubUp);
      cleanupDragListenersRef.current = null;
    };
    const onScrubUp = () => cleanup();

    window.addEventListener('pointermove', onScrubMove);
    window.addEventListener('pointerup', onScrubUp);
    window.addEventListener('pointercancel', onScrubUp);
    cleanupDragListenersRef.current = cleanup;
  };

  // Background waveform press:
  // - When clipped: snaps the window straight to the clicked point AND lets you drag immediately!
  // - In Full mode: scrubs playhead cleanly
  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (effectiveWin.isClipped) {
      e.preventDefault();
      const clickedTime = timeFromClientX(e.clientX);
      const snapped = snapClipWindowToPoint(clickedTime, clipRange, safeDuration, effectiveWin.durationSec);
      onChangeClipRange(snapped);
      onSeek(snapped.startSec);
      beginRangeDrag('move', e.clientX, { startSec: snapped.startSec, endSec: snapped.endSec }, false);
      return;
    }
    beginPlayheadScrub(e);
  };

  const handleWindowBodyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    beginRangeDrag(
      'move',
      e.clientX,
      { startSec: effectiveWin.startSec, endSec: effectiveWin.endSec },
      true
    );
  };

  const handleEdgePointerDown = (mode: 'start' | 'end', e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    beginRangeDrag(
      mode,
      e.clientX,
      { startSec: effectiveWin.startSec, endSec: effectiveWin.endSec },
      false
    );
  };

  const handleHandleKeyDown = (mode: ClipRangeDragMode, e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.stopPropagation();
    e.preventDefault();
    const step = e.shiftKey ? 2.0 : 0.5;
    const delta = e.key === 'ArrowRight' ? step : -step;
    onClipRangeDragStart?.();
    const nextRange = updateClipRangeByDrag(
      { startSec: effectiveWin.startSec, endSec: effectiveWin.endSec },
      mode,
      delta,
      safeDuration,
      1.0
    );
    onChangeClipRange(nextRange);
    if (mode === 'start' || mode === 'move') onSeek(nextRange.startSec);
  };

  const handleSnapToMarker = (markerSec: number) => {
    onClipRangeDragStart?.();
    const snapped = snapClipWindowToPoint(markerSec, clipRange, safeDuration, 15);
    onChangeClipRange(snapped);
    onSeek(snapped.startSec);
  };

  const handleMarkStartAtPlayhead = () => {
    onClipRangeDragStart?.();
    const curEnd = effectiveWin.isClipped ? effectiveWin.endSec : safeDuration;
    const nextStart = Math.max(0, Math.min(safeDuration - 1, currentTime));
    const nextEnd =
      nextStart >= curEnd - 1
        ? Math.min(safeDuration, nextStart + Math.min(15, safeDuration - nextStart))
        : curEnd;
    onChangeClipRange({
      enabled: true,
      startSec: Number(nextStart.toFixed(1)),
      endSec: Number(Math.max(nextStart + 1, nextEnd).toFixed(1)),
    });
  };

  const handleMarkEndAtPlayhead = () => {
    onClipRangeDragStart?.();
    const curStart = effectiveWin.isClipped ? effectiveWin.startSec : 0;
    const nextEnd = Math.max(1, Math.min(safeDuration, currentTime));
    const nextStart =
      nextEnd <= curStart + 1 ? Math.max(0, nextEnd - Math.min(15, nextEnd)) : curStart;
    onChangeClipRange({
      enabled: true,
      startSec: Number(nextStart.toFixed(1)),
      endSec: Number(Math.max(nextStart + 1, nextEnd).toFixed(1)),
    });
  };

  const handleToggleMute = () => {
    if (volume > 0) {
      setMutedBackupVol(volume);
      onVolumeChange(0);
    } else {
      onVolumeChange(mutedBackupVol || 0.8);
    }
  };

  const startPct = Math.max(0, Math.min(100, (effectiveWin.startSec / safeDuration) * 100));
  const endPct = Math.max(startPct, Math.min(100, (effectiveWin.endSec / safeDuration) * 100));
  const widthPct = Math.max(2, endPct - startPct);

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
      {/* Row 1: Transport + Ruler + Facebook-style Draggable Waveform Window + Volume */}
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
            title="Restart from start of active range"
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

        {/* Dedicated Scrubbable Time Ruler + Interactive Waveform + Draggable Window */}
        <div className="flex-1 min-w-0 space-y-1">
          {/* Top Time Ruler — always scrubs playhead cleanly without disturbing the clip window */}
          <div
            onPointerDown={beginPlayheadScrub}
            title="Click or drag along the time ruler to scrub playhead"
            className="relative h-3.5 flex items-center justify-between text-[9px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]/80 select-none touch-none cursor-ew-resize px-0.5"
          >
            {rulerTicks.map((tick) => (
              <span key={tick.ratio} className="leading-none">
                {tick.label}
              </span>
            ))}
          </div>

          <div
            ref={containerRef}
            role="slider"
            tabIndex={0}
            aria-label="Audio timeline scrubber"
            aria-valuemin={0}
            aria-valuemax={Math.round(safeDuration)}
            aria-valuenow={Math.round(currentTime)}
            onPointerDown={handleTrackPointerDown}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                onSeek(Math.min(safeDuration, currentTime + 1));
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onSeek(Math.max(0, currentTime - 1));
              }
            }}
            className="relative w-full h-14 rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] overflow-visible cursor-pointer select-none touch-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)] focus-visible:outline-none"
          >
            <div className="w-full h-full rounded-lg overflow-hidden pointer-events-none">
              <canvas ref={canvasRef} className="w-full h-full block" />
            </div>

            {/* Facebook-style Draggable Highlight Window (grab ANYWHERE inside to slide!) */}
            {effectiveWin.isClipped && (
              <>
                {/* Live floating timestamp pill while dragging */}
                {activeRangeDrag && (
                  <div
                    style={{ left: `${Math.max(14, Math.min(86, startPct + widthPct / 2))}%` }}
                    className="pointer-events-none absolute -top-8 -translate-x-1/2 z-40 px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-primary)] text-[10px] font-mono tabular-nums font-semibold text-[var(--md-sys-color-on-surface)] whitespace-nowrap shadow-lg"
                  >
                    {formatPreciseTime(effectiveWin.startSec)} – {formatPreciseTime(effectiveWin.endSec)} ({effectiveWin.durationSec.toFixed(1)}s)
                  </div>
                )}

                {/* Whole-Body Draggable Window Box */}
                <div
                  role="slider"
                  tabIndex={0}
                  data-range-handle="move"
                  aria-label={`Drag ${effectiveWin.durationSec.toFixed(1)} second clip window across track`}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(safeDuration)}
                  aria-valuenow={Math.round(effectiveWin.startSec)}
                  title={`Drag anywhere on this window to slide ${effectiveWin.durationSec.toFixed(1)}s selection • Click to audition`}
                  style={{ left: `${startPct}%`, width: `${widthPct}%` }}
                  onPointerDown={handleWindowBodyPointerDown}
                  onKeyDown={(e) => handleHandleKeyDown('move', e)}
                  className={`absolute inset-y-0 z-20 rounded-md border-y-2 border-[var(--md-sys-color-primary)] touch-none select-none transition-colors ${
                    activeRangeDrag === 'move'
                      ? 'bg-[var(--md-sys-color-primary)]/24 cursor-grabbing shadow-[0_0_0_2px_rgba(52,211,153,0.35)]'
                      : 'bg-[var(--md-sys-color-primary)]/14 hover:bg-[var(--md-sys-color-primary)]/20 cursor-grab'
                  }`}
                >
                  {/* Centered Facebook-style duration pill */}
                  <div className="pointer-events-none absolute top-0.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[9px] font-mono font-bold tracking-tight leading-none whitespace-nowrap shadow-sm">
                    {effectiveWin.durationSec.toFixed(1)}s · drag window
                  </div>

                  {/* Subtle Start & End live corner badges directly inside the window */}
                  {widthPct >= 18 && (
                    <>
                      <span className="pointer-events-none absolute bottom-0.5 left-2.5 px-1 rounded bg-black/75 text-[9px] font-mono tabular-nums text-white/95 leading-tight">
                        {formatPreciseTime(effectiveWin.startSec)}
                      </span>
                      <span className="pointer-events-none absolute bottom-0.5 right-2.5 px-1 rounded bg-black/75 text-[9px] font-mono tabular-nums text-white/95 leading-tight">
                        {formatPreciseTime(effectiveWin.endSec)}
                      </span>
                    </>
                  )}
                </div>

                {/* Left Start Resize Handle */}
                <div
                  role="slider"
                  tabIndex={0}
                  data-range-handle="start"
                  aria-label="Drag to adjust clip start time"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(effectiveWin.endSec)}
                  aria-valuenow={Math.round(effectiveWin.startSec)}
                  title={`Drag left edge to change Start (${formatPreciseTime(effectiveWin.startSec)})`}
                  style={{ left: `${startPct}%` }}
                  onPointerDown={(e) => handleEdgePointerDown('start', e)}
                  onKeyDown={(e) => handleHandleKeyDown('start', e)}
                  className={`absolute inset-y-0 -translate-x-1/2 w-4 z-30 flex items-center justify-center gap-0.5 rounded-l-md cursor-ew-resize touch-none select-none transition-colors ${
                    activeRangeDrag === 'start'
                      ? 'bg-[var(--md-sys-color-primary)] shadow-[0_0_0_2px_rgba(52,211,153,0.5)]'
                      : 'bg-[var(--md-sys-color-primary)]/95 hover:bg-[var(--md-sys-color-primary)]'
                  }`}
                >
                  <span className="w-0.5 h-5 rounded-full bg-[var(--md-sys-color-on-primary)]/85 pointer-events-none" />
                  <span className="w-0.5 h-5 rounded-full bg-[var(--md-sys-color-on-primary)]/85 pointer-events-none" />
                </div>

                {/* Right End Resize Handle */}
                <div
                  role="slider"
                  tabIndex={0}
                  data-range-handle="end"
                  aria-label="Drag to adjust clip end time"
                  aria-valuemin={Math.round(effectiveWin.startSec)}
                  aria-valuemax={Math.round(safeDuration)}
                  aria-valuenow={Math.round(effectiveWin.endSec)}
                  title={`Drag right edge to change End (${formatPreciseTime(effectiveWin.endSec)})`}
                  style={{ left: `${endPct}%` }}
                  onPointerDown={(e) => handleEdgePointerDown('end', e)}
                  onKeyDown={(e) => handleHandleKeyDown('end', e)}
                  className={`absolute inset-y-0 -translate-x-1/2 w-4 z-30 flex items-center justify-center gap-0.5 rounded-r-md cursor-ew-resize touch-none select-none transition-colors ${
                    activeRangeDrag === 'end'
                      ? 'bg-[var(--md-sys-color-primary)] shadow-[0_0_0_2px_rgba(52,211,153,0.5)]'
                      : 'bg-[var(--md-sys-color-primary)]/95 hover:bg-[var(--md-sys-color-primary)]'
                  }`}
                >
                  <span className="w-0.5 h-5 rounded-full bg-[var(--md-sys-color-on-primary)]/85 pointer-events-none" />
                  <span className="w-0.5 h-5 rounded-full bg-[var(--md-sys-color-on-primary)]/85 pointer-events-none" />
                </div>
              </>
            )}

            {/* Facebook-style Mark Point Pins right on the waveform */}
            {markers.map((markerSec) => {
              const pct = Math.max(0, Math.min(100, (markerSec / safeDuration) * 100));
              return (
                <button
                  key={markerSec}
                  type="button"
                  data-audio-marker="true"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSnapToMarker(markerSec);
                  }}
                  title={`Marked point ${formatPreciseTime(markerSec)} — click to snap window here`}
                  aria-label={`Snap clip window to marked point at ${formatPreciseTime(markerSec)}`}
                  style={{ left: `${pct}%` }}
                  className="group/pin absolute -top-2 bottom-0 -translate-x-1/2 w-4 z-30 flex flex-col items-center cursor-pointer"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-black/70 shadow-md group-hover/pin:scale-125 transition-transform" />
                  <span className="w-[1.5px] flex-1 bg-amber-400/75 group-hover/pin:bg-amber-300" />
                </button>
              );
            })}
          </div>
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

      {/* Row 2 (Calm & Spacious): Track + Mark Point + Length Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]/60 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Music className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" aria-hidden="true" />
          <span className="font-medium text-[var(--md-sys-color-on-surface)] truncate max-w-[180px]">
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

        <div className="flex flex-wrap items-center gap-2">
          {onAddMarker && (
            <button
              type="button"
              onClick={() => onAddMarker(currentTime)}
              title="Pin a mark point at the current playhead (Shortcut: M)"
              className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/15 border border-amber-400/40 text-amber-300 hover:bg-amber-500/25 inline-flex items-center gap-1 transition cursor-pointer"
            >
              <Flag className="w-3 h-3" aria-hidden="true" />
              <span>Mark Point</span>
            </button>
          )}

          <div className="flex items-center gap-1" role="group" aria-label="Reel length selector">
            <span className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] hidden md:inline-flex items-center gap-1 mr-0.5">
              <Scissors className="w-3 h-3" aria-hidden="true" />
              <span>Length:</span>
            </span>
            {([
              { id: 'full', label: 'Full', sec: null },
              { id: '15', label: '15s', sec: 15 },
              { id: '30', label: '30s', sec: 30 },
              { id: '60', label: '60s', sec: 60 },
              { id: 'custom', label: 'Trim', sec: 'custom' },
            ] as const).map((opt) => {
              const isDisabled = typeof opt.sec === 'number' && safeDuration < opt.sec + 0.5;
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
                      : opt.sec === 'custom'
                      ? 'Open draggable Start & End window on waveform'
                      : typeof opt.sec === 'number'
                      ? `Open draggable ${opt.label} window on waveform`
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
          </div>
        </div>
      </div>

      {/* Row 3 (Contextual — cleanly separates Active Window Controls & Marked Points from Row 2) */}
      {(effectiveWin.isClipped || markers.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]/40 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {markers.length > 0 ? (
              <>
                <span className="text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  Pins:
                </span>
                {markers.map((mSec) => (
                  <span
                    key={mSec}
                    className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-amber-500/12 border border-amber-400/35 text-amber-200 font-mono tabular-nums text-[10px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleSnapToMarker(mSec)}
                      className="hover:underline cursor-pointer"
                      title={`Jump window to ${formatPreciseTime(mSec)}`}
                    >
                      {formatPreciseTime(mSec)}
                    </button>
                    {onRemoveMarker && (
                      <button
                        type="button"
                        onClick={() => onRemoveMarker(mSec)}
                        aria-label={`Remove mark point at ${formatPreciseTime(mSec)}`}
                        className="p-0.5 rounded-full hover:bg-amber-400/20 text-amber-300/80 hover:text-amber-100 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                ))}
              </>
            ) : (
              <span className="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                Tip: Drag the green window to slide, drag edges to resize, or click the ruler above to scrub.
              </span>
            )}
          </div>

          {effectiveWin.isClipped && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleMarkStartAtPlayhead}
                title="Set window Start to current playhead"
                className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)]/50 cursor-pointer"
              >
                [ Set Start
              </button>
              <button
                type="button"
                onClick={handleMarkEndAtPlayhead}
                title="Set window End to current playhead"
                className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)]/50 cursor-pointer"
              >
                Set End ]
              </button>
              <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--md-sys-color-primary)] pl-1">
                {formatPreciseTime(effectiveWin.startSec)}–{formatPreciseTime(effectiveWin.endSec)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
