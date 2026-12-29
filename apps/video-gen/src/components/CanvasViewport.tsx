import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AspectRatio, LyricLine, MediaSequenceItem, StyleConfig } from '../types';
import { ASPECT_RATIOS } from '../types';
import { LyricCanvasRenderer, type CanvasDragMode } from './LyricCanvasRenderer';
import {
  Maximize,
  Minimize,
  Play,
  Pause,
  Smartphone,
  ShieldCheck,
  Sparkles,
  SunMoon,
  PictureInPicture2,
  Type,
  Move,
} from 'lucide-react';
import { calculateFadeMultiplier, getEffectiveTimeWindow } from '../utils/studioTimeline';
import { calculateSceneTransition } from '../utils/videoSequencerEngine';

interface CanvasViewportProps {
  lyrics: LyricLine[];
  currentTime: number;
  style: StyleConfig;
  aspectRatio: AspectRatio;
  bgMediaUrl?: string;
  mediaItems?: MediaSequenceItem[];
  selectedClipId?: string | null;
  onUpdateMediaItems?: (items: MediaSequenceItem[]) => void;
  onRecordHistory?: () => void;
  onStyleChange?: (newStyle: StyleConfig) => void;
  isPlaying?: boolean;
  togglePlay?: () => void;
  duration?: number;
  seek?: (time: number) => void;
  beatStrength?: number;
  bpm?: number;
  isBeatSyncConnected?: boolean;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  lyrics,
  currentTime,
  style,
  aspectRatio,
  bgMediaUrl,
  mediaItems = [],
  selectedClipId = null,
  onUpdateMediaItems,
  onRecordHistory,
  onStyleChange,
  isPlaying,
  togglePlay,
  duration = 0,
  seek,
  beatStrength = 0,
  bpm = 0,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [dragMode, setDragMode] = useState<CanvasDragMode>('text');

  // Detect whether the currently playing clip has a draggable PiP / Split overlay
  const activeScene =
    mediaItems.length > 0
      ? calculateSceneTransition(
          currentTime,
          mediaItems,
          style.sequenceTransitionDuration ?? style.sequenceCrossfadeDuration ?? 0.8,
          style.sequenceTransitionType ?? 'crossfade'
        )
      : null;
  const activePip = activeScene?.activeItem?.pipOverlay?.enabled ? activeScene.activeItem.pipOverlay : null;
  const hasDraggablePip = Boolean(activePip && activePip.layout !== 'double-exposure');
  const isSplitPip = Boolean(activePip && (activePip.layout === 'split-lr' || activePip.layout === 'split-tb'));
  // Only enable PiP canvas drag mode when the clip inspector sidebar is open for this clip
  const isClipPipSidebarOpen = Boolean(
    hasDraggablePip && selectedClipId && activeScene?.activeItem?.id === selectedClipId
  );

  const prevPipSidebarOpenRef = useRef(false);
  useEffect(() => {
    if (isClipPipSidebarOpen && !prevPipSidebarOpenRef.current) {
      setDragMode('pip');
    } else if (!isClipPipSidebarOpen && prevPipSidebarOpenRef.current) {
      setDragMode((prev) => (prev === 'pip' ? 'text' : prev));
    }
    prevPipSidebarOpenRef.current = isClipPipSidebarOpen;
  }, [isClipPipSidebarOpen]);

  const effectiveDragMode: CanvasDragMode =
    dragMode === 'pip' && !isClipPipSidebarOpen ? 'text' : dragMode;

  const ratioConfig = ASPECT_RATIOS[aspectRatio] || ASPECT_RATIOS['16:9'];
  const effectiveWin = getEffectiveTimeWindow(duration || 24, style.clipRange);
  const localT = Math.max(0, currentTime - effectiveWin.startSec);
  const fadeMult = calculateFadeMultiplier(
    localT,
    effectiveWin.durationSec,
    style.videoFadeInSec ?? 0,
    style.videoFadeOutSec ?? 0
  );
  const isPausedInDarkFade = !isPlaying && fadeMult < 0.25;

  const frameBoxClass =
    aspectRatio === '9:16'
      ? 'h-[350px] sm:h-[385px] aspect-[9/16]'
      : aspectRatio === '1:1'
      ? 'h-[330px] sm:h-[380px] aspect-square'
      : 'w-full max-w-[685px] aspect-video';

  const formatTime = (sec: number) => {
    const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
    const m = Math.floor(safe / 60);
    const s = Math.floor(safe % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col w-full">
      {/* Top Stage Bar: Format Label + Always-Visible Canvas Drag Mode Switcher + Safe Zones / Fullscreen */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-1">
        <div className="flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span className="font-medium text-[var(--md-sys-color-on-surface)]">{ratioConfig.label}</span>
          <span className="hidden md:inline opacity-50">•</span>
          <span className="hidden md:inline">{ratioConfig.description}</span>
        </div>

        {/* Always-Visible Canvas Interaction Mode Switcher (Zero hidden hover menus) */}
        <div className="flex items-center gap-1.5">
          {onStyleChange && (
            <div
              role="group"
              aria-label="Canvas drag mode"
              className="inline-flex items-center p-0.5 rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)]"
            >
              {isClipPipSidebarOpen && (
                <button
                  type="button"
                  onClick={() => setDragMode('pip')}
                  aria-pressed={effectiveDragMode === 'pip'}
                  title="Drag or resize PiP on canvas (lyrics locked)"
                  className={`px-2 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition cursor-pointer ${
                    effectiveDragMode === 'pip'
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <PictureInPicture2 className="w-3 h-3" aria-hidden="true" />
                  <span>{isSplitPip ? 'Split Seam' : 'Move PiP'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDragMode('text')}
                aria-pressed={effectiveDragMode === 'text'}
                disabled={style.showLyrics === false}
                title="Drag lyrics/captions anywhere on canvas"
                className={`px-2 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  effectiveDragMode === 'text'
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                <Type className="w-3 h-3" aria-hidden="true" />
                <span>Move Text</span>
              </button>
              <button
                type="button"
                onClick={() => setDragMode('background')}
                aria-pressed={effectiveDragMode === 'background'}
                title="Drag to pan and scroll to zoom main photo/video"
                className={`px-2 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition cursor-pointer ${
                  effectiveDragMode === 'background'
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                <Move className="w-3 h-3" aria-hidden="true" />
                <span>Pan Image</span>
              </button>
            </div>
          )}

          {aspectRatio === '9:16' && (
            <button
              type="button"
              onClick={() => setShowSafeZones((prev) => !prev)}
              aria-pressed={showSafeZones}
              title="Preview YouTube Shorts / Reels / TikTok UI safe area (preview only, not exported)"
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition cursor-pointer ${
                showSafeZones
                  ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Safe Zones</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            title="Fullscreen preview"
            aria-label="Enter fullscreen preview"
            className="p-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition cursor-pointer"
          >
            <Maximize className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Interactive Stage */}
      <div className="relative w-full rounded-xl bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] flex items-center justify-center p-2.5 sm:p-3 min-h-[280px] lg:min-h-[340px]">
        {isFullscreen ? (
          <div className="py-16 flex flex-col items-center justify-center text-[var(--md-sys-color-on-surface-variant)] text-xs gap-2">
            <Maximize className="w-6 h-6 opacity-50" aria-hidden="true" />
            <span>Preview running in fullscreen</span>
          </div>
        ) : (
          <div className={`relative inline-flex items-center justify-center max-w-full ${frameBoxClass}`}>
            <LyricCanvasRenderer
              beatStrength={beatStrength}
              bpm={bpm}
              lyrics={lyrics}
              currentTime={currentTime}
              duration={duration}
              isPlaying={isPlaying}
              style={style}
              aspectRatio={aspectRatio}
              bgMediaUrl={bgMediaUrl}
              mediaItems={mediaItems}
              onUpdateMediaItems={onUpdateMediaItems}
              onRecordHistory={onRecordHistory}
              onStyleChange={onStyleChange}
              dragMode={effectiveDragMode}
              onDragModeChange={setDragMode}
              className="w-full h-full object-contain rounded-lg bg-black shadow-[var(--md-sys-elevation-3)]"
            />

            {/* Helpful cue when paused directly on a black Fade-In/Out frame */}
            {isPausedInDarkFade && (
              <div className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 flex justify-center">
                <div className="px-3 py-1.5 rounded-full bg-black/80 border border-white/15 text-[11px] font-medium text-white/90 inline-flex items-center gap-1.5 shadow-lg">
                  <SunMoon className="w-3.5 h-3.5 text-[var(--md-sys-color-secondary)]" aria-hidden="true" />
                  <span>{localT < effectiveWin.durationSec / 2 ? 'Fade In at start — press Play' : 'Fade Out at end'}</span>
                </div>
              </div>
            )}

            {/* 9:16 Reels / Shorts / TikTok Safe-Zone Preview Guide (NEVER exported) */}
            {aspectRatio === '9:16' && showSafeZones && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-lg overflow-hidden"
              >
                {/* Top Status / Search Safe Margin */}
                <div className="absolute inset-x-0 top-0 h-[12%] bg-amber-500/12 border-b border-dashed border-amber-400/70 flex items-end justify-center pb-1">
                  <span className="text-[9px] font-medium text-amber-200 bg-black/70 px-1.5 py-0.5 rounded">
                    Top UI Zone
                  </span>
                </div>

                {/* Right-Side Like / Comment / Share Buttons Zone */}
                <div className="absolute right-0 top-[42%] bottom-[22%] w-[18%] bg-amber-500/12 border-l border-dashed border-amber-400/70 flex flex-col items-center justify-center gap-2">
                  <span className="w-4 h-4 rounded-full border border-amber-300/60" />
                  <span className="w-4 h-4 rounded-full border border-amber-300/60" />
                  <span className="w-4 h-4 rounded-full border border-amber-300/60" />
                </div>

                {/* Bottom Caption / Audio / Channel Overlay Zone */}
                <div className="absolute inset-x-0 bottom-0 h-[22%] bg-amber-500/14 border-t border-dashed border-amber-400/70 flex items-start justify-between px-2.5 pt-1.5">
                  <span className="text-[9px] font-medium text-amber-200 bg-black/70 px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                    <Smartphone className="w-2.5 h-2.5" />
                    Reels / Shorts Caption Area
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Fullscreen Portal Overlay */}
        {isFullscreen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div className="fixed inset-0 z-[9999] bg-black/95 flex flex-col items-center justify-center p-4 sm:p-8">
              <div className="absolute top-5 left-6 text-xs font-semibold text-[var(--md-sys-color-primary)] inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Studio Preview • {ratioConfig.label}</span>
              </div>

              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="absolute top-5 right-6 z-10 p-2.5 bg-zinc-900 hover:bg-zinc-800 border border-white/15 rounded-xl text-white transition cursor-pointer"
                title="Exit Fullscreen"
                aria-label="Exit Fullscreen"
              >
                <Minimize className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="w-full h-full flex items-center justify-center p-2 pb-16">
                <LyricCanvasRenderer
                  beatStrength={beatStrength}
                  bpm={bpm}
                  lyrics={lyrics}
                  currentTime={currentTime}
                  duration={duration}
                  isPlaying={isPlaying}
                  style={style}
                  aspectRatio={aspectRatio}
                  bgMediaUrl={bgMediaUrl}
                  mediaItems={mediaItems}
                  onUpdateMediaItems={onUpdateMediaItems}
                  onStyleChange={onStyleChange}
                  className="object-contain rounded-xl bg-black max-w-[94vw] max-h-[82vh] shadow-2xl"
                />
              </div>

              {togglePlay && seek && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[92%] max-w-xl bg-zinc-900/95 border border-white/15 rounded-2xl px-4 py-2.5 flex items-center gap-3.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-9 h-9 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                    )}
                  </button>

                  <span className="text-xs font-mono tabular-nums text-white shrink-0">
                    {formatTime(currentTime)}
                  </span>

                  <input
                    type="range"
                    aria-label="Fullscreen timeline scrub"
                    min={0}
                    max={duration || 100}
                    step={0.1}
                    value={currentTime}
                    onChange={(e) => seek(Number(e.target.value))}
                    className="flex-1"
                  />

                  <span className="text-xs font-mono tabular-nums text-zinc-400 shrink-0">
                    {formatTime(duration)}
                  </span>
                </div>
              )}
            </div>,
            document.body
          )}
      </div>
    </div>
  );
};
