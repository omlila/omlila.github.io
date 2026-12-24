import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Scissors,
  Copy,
  Trash2,
  ChevronDown,
  Sparkles,
  Flag,
  Film,
  Image as ImageIcon,
  SlidersHorizontal,
  Play,
  RotateCcw,
  Repeat,
  FastForward,
} from 'lucide-react';
import type { MediaSequenceItem, StyleConfig, TitleCardConfig, TitleCardStyle } from '../types';
import type { StoryboardSelection } from './HorizontalStoryboard';
import { VideoTrimModal } from './VideoTrimModal';
import { DEFAULT_INTRO_CARD, DEFAULT_OUTRO_CARD, getMediaClipRanges } from '../utils/studioTimeline';
import { autoContiguousSlice, calculateEffectivePlaybackRate } from '../utils/videoSequencerEngine';

interface ContextualInspectorProps {
  selection: StoryboardSelection;
  mediaItems: MediaSequenceItem[];
  style: StyleConfig;
  currentTime: number;
  audioDuration: number;
  onClose: () => void;
  onUpdateStyle: (updater: (prev: StyleConfig) => StyleConfig) => void;
  onUpdateMediaItems: (items: MediaSequenceItem[]) => void;
  onSplitAtPlayhead: () => void;
  onSeek: (sec: number) => void;
}

const CARD_STYLES: { id: TitleCardStyle; label: string; desc: string }[] = [
  { id: 'minimal-fade', label: 'Minimal', desc: 'Clean modern title' },
  { id: 'cinema-gold', label: 'Cinema Gold', desc: 'Warm serif & gold rule' },
  { id: 'reels-bold', label: 'Reels Bold', desc: 'Punchy high-contrast' },
  { id: 'subscribe-cta', label: 'Channel CTA', desc: 'Pill badge for handle' },
];

export const ContextualInspector: React.FC<ContextualInspectorProps> = ({
  selection,
  mediaItems,
  style,
  currentTime,
  audioDuration,
  onClose,
  onUpdateStyle,
  onUpdateMediaItems,
  onSplitAtPlayhead,
  onSeek,
}) => {
  const [trimModalOpen, setTrimModalOpen] = useState(false);

  const clipIndex = useMemo(() => {
    if (selection.kind !== 'clip') return -1;
    return mediaItems.findIndex((m) => m.id === selection.clipId);
  }, [selection, mediaItems]);

  const clip = clipIndex >= 0 ? mediaItems[clipIndex] : null;
  const clipRanges = useMemo(() => getMediaClipRanges(mediaItems), [mediaItems]);

  const uniqueSources = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; name: string; url: string; type: 'image' | 'video' }[] = [];
    for (const item of mediaItems) {
      const key = item.sourceVideoId || item.url;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ id: item.sourceVideoId || item.id, name: item.name, url: item.url, type: item.type });
      }
    }
    return out;
  }, [mediaItems]);

  if (selection.kind === 'none') return null;

  // --- INTRO OR OUTRO CARD EDITOR ---
  if (selection.kind === 'intro' || selection.kind === 'outro') {
    const isIntro = selection.kind === 'intro';
    const currentCard: TitleCardConfig = isIntro
      ? { ...DEFAULT_INTRO_CARD, ...(style.introCard || {}) }
      : { ...DEFAULT_OUTRO_CARD, ...(style.outroCard || {}) };

    const updateCard = (patch: Partial<TitleCardConfig>) => {
      onUpdateStyle((prev) => {
        const base = isIntro
          ? { ...DEFAULT_INTRO_CARD, ...(prev.introCard || {}) }
          : { ...DEFAULT_OUTRO_CARD, ...(prev.outroCard || {}) };
        const updated = { ...base, ...patch };
        return isIntro ? { ...prev, introCard: updated } : { ...prev, outroCard: updated };
      });
    };

    const previewCard = () => {
      if (!currentCard.enabled) {
        updateCard({ enabled: true });
      }
      if (isIntro) {
        onSeek(Math.min(1.0, currentCard.durationSec / 2));
      } else {
        const total = Math.max(5, audioDuration || 24);
        onSeek(Math.max(0, total - currentCard.durationSec / 2));
      }
    };

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Studio</span>
          </button>

          <button
            type="button"
            onClick={previewCard}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer"
          >
            <Play className="w-3 h-3" aria-hidden="true" />
            <span>Preview on Canvas</span>
          </button>
        </div>

        <div className="md-surface-container p-4 space-y-4">
          {/* Header + Master Toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isIntro ? (
                <Sparkles className="w-4 h-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
              ) : (
                <Flag className="w-4 h-4 text-[var(--md-sys-color-secondary)]" aria-hidden="true" />
              )}
              <h3 className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] m-0">
                {isIntro ? 'Intro Title Card' : 'Outro / End Card'}
              </h3>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={currentCard.enabled}
              onClick={() => {
                const nextEnabled = !currentCard.enabled;
                updateCard({ enabled: nextEnabled });
                if (nextEnabled) {
                  if (isIntro) onSeek(0.8);
                  else onSeek(Math.max(0, (audioDuration || 24) - currentCard.durationSec / 2));
                }
              }}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                currentCard.enabled
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                  : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              {currentCard.enabled ? 'Enabled' : 'Off'}
            </button>
          </div>

          <div className={`space-y-3.5 ${currentCard.enabled ? '' : 'opacity-65'}`}>
            <div>
              <label htmlFor="card-title-input" className="block text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
                {isIntro ? 'Main Title' : 'Closing Heading / Dedication'}
              </label>
              <input
                id="card-title-input"
                type="text"
                value={currentCard.title}
                onChange={(e) => updateCard({ title: e.target.value, enabled: true })}
                placeholder={isIntro ? 'My Summer Vlog' : 'Thanks for Watching'}
                className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-3 py-2 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-none focus-visible:border-[var(--md-sys-color-primary)]"
              />
            </div>

            <div>
              <label htmlFor="card-subtitle-input" className="block text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
                {isIntro ? 'Subtitle or Artist (Optional)' : 'Channel Handle / Call to Action (Optional)'}
              </label>
              <input
                id="card-subtitle-input"
                type="text"
                value={currentCard.subtitle || ''}
                onChange={(e) => updateCard({ subtitle: e.target.value, enabled: true })}
                placeholder={isIntro ? 'Directed by You' : '@yourchannel • Subscribe'}
                className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-3 py-2 text-sm text-[var(--md-sys-color-on-surface)] focus-visible:outline-none focus-visible:border-[var(--md-sys-color-primary)]"
              />
            </div>

            {/* Card Style Presets */}
            <div>
              <span className="block text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
                Card Style
              </span>
              <div className="grid grid-cols-2 gap-2">
                {CARD_STYLES.map((st) => {
                  const active = currentCard.style === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => updateCard({ style: st.id, enabled: true })}
                      aria-pressed={active}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{st.label}</div>
                      <div className="text-[10px] opacity-75 mt-0.5">{st.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Duration Pills */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[var(--md-sys-color-on-surface-variant)] font-medium">Duration</span>
                <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
                  {currentCard.durationSec.toFixed(1)}s
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[2, 3, 4, 5, 6].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => updateCard({ durationSec: sec, enabled: true })}
                    aria-pressed={Math.abs(currentCard.durationSec - sec) < 0.2}
                    className={`py-1.5 rounded-lg text-xs font-mono tabular-nums font-medium border transition cursor-pointer ${
                      Math.abs(currentCard.durationSec - sec) < 0.2
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Backdrop Mode */}
            <div>
              <span className="block text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
                Background Behind Text
              </span>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'over-video', label: 'Fade Over Video' },
                  { id: 'dark-backdrop', label: 'Dark Cinema Card' },
                ] as const).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => updateCard({ backgroundMode: mode.id, enabled: true })}
                    aria-pressed={currentCard.backgroundMode === mode.id}
                    className={`py-2 px-3 rounded-lg text-xs font-medium border transition cursor-pointer ${
                      currentCard.backgroundMode === mode.id
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- CLIP INSPECTOR (Easy Upfront + Deep Advanced Clip Controls) ---
  if (!clip) {
    return (
      <div className="md-surface-container p-4 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        Clip was removed.{' '}
        <button type="button" onClick={onClose} className="text-[var(--md-sys-color-primary)] underline cursor-pointer">
          Return to studio
        </button>
      </div>
    );
  }

  const clipRange = clipRanges[clipIndex];
  const updateClip = (patch: Partial<MediaSequenceItem>) => {
    const updated = [...mediaItems];
    updated[clipIndex] = { ...clip, ...patch };
    onUpdateMediaItems(updated);
  };

  const updateClipTransform = (patch: Partial<NonNullable<MediaSequenceItem['transform']>>) => {
    const current = clip.transform || { scale: 1.0, offsetXPercent: 0, offsetYPercent: 0, fitMode: 'cover' as const };
    updateClip({ transform: { ...current, ...patch } });
  };

  const handleDuplicate = () => {
    const copy: MediaSequenceItem = {
      ...clip,
      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sourceVideoId: clip.sourceVideoId || clip.id,
      name: `${clip.name} (Copy)`,
    };
    const next = [...mediaItems];
    next.splice(clipIndex + 1, 0, copy);
    onUpdateMediaItems(next);
  };

  const handleExpandVideo = (direction: 'forward' | 'reverse' | 'ping-pong') => {
    const nextScene = autoContiguousSlice(clip, clip.durationSec || 5.0, direction);
    const next = [...mediaItems];
    next.splice(clipIndex + 1, 0, nextScene);
    onUpdateMediaItems(next);
  };

  const handleEndClipHere = () => {
    if (!clipRange) return;
    const newDur = Math.max(0.5, Number((currentTime - clipRange.startSec).toFixed(1)));
    updateClip({ durationSec: newDur });
  };

  const effectiveSpeed = calculateEffectivePlaybackRate(clip, style.videoPlaybackRate ?? 1.0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Studio</span>
        </button>

        <span className="text-xs font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
          Clip {clipIndex + 1} of {mediaItems.length}
        </span>
      </div>

      {/* Primary Everyday Clip Controls */}
      <div className="md-surface-container p-4 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] flex items-center justify-center shrink-0">
            {clip.type === 'video' ? (
              <Film className="w-4 h-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            ) : (
              <ImageIcon className="w-4 h-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] truncate m-0">
              {clip.name}
            </h3>
            <p className="text-[11px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] m-0">
              {clipRange ? `${clipRange.startSec.toFixed(1)}s – ${clipRange.endSec.toFixed(1)}s` : `${clip.durationSec.toFixed(1)}s`}
              {clip.type === 'video' ? ` • ${effectiveSpeed.toFixed(2)}x` : ' • Photo'}
            </p>
          </div>
        </div>

        {/* Duration Slider */}
        <div>
          <div className="flex justify-between text-xs mb-1">
            <label htmlFor="clip-duration-slider" className="text-[var(--md-sys-color-on-surface-variant)] font-medium">
              Clip Duration
            </label>
            <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
              {clip.durationSec.toFixed(1)}s
            </span>
          </div>
          <input
            id="clip-duration-slider"
            type="range"
            min={0.5}
            max={Math.max(30, Math.ceil(clip.durationSec + 5))}
            step={0.5}
            value={clip.durationSec}
            onChange={(e) => updateClip({ durationSec: Number(e.target.value) })}
          />
        </div>

        {/* Fit Frame Mode */}
        <div>
          <span className="block text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
            Framing
          </span>
          <div className="grid grid-cols-2 gap-2">
            {([
              { id: 'cover', label: 'Fill Frame (Crop)' },
              { id: 'contain', label: 'Fit Whole Clip' },
            ] as const).map((fit) => {
              const active = (clip.transform?.fitMode || 'cover') === fit.id;
              return (
                <button
                  key={fit.id}
                  type="button"
                  onClick={() => updateClipTransform({ fitMode: fit.id })}
                  aria-pressed={active}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                  }`}
                >
                  {fit.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Everyday Quick Actions */}
        <div className="grid grid-cols-2 gap-2">
          {clip.type === 'video' && (
            <button
              type="button"
              onClick={() => setTrimModalOpen(true)}
              className="md-button-filled !py-2 !px-3 !text-xs inline-flex items-center justify-center gap-1.5 col-span-2"
            >
              <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trim Video Visually…</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSplitAtPlayhead}
            className="md-button-outlined !py-2 !px-3 !text-xs inline-flex items-center justify-center gap-1.5"
          >
            <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Split Here</span>
          </button>

          <button
            type="button"
            onClick={handleEndClipHere}
            disabled={!clipRange || currentTime <= clipRange.startSec + 0.4}
            className="md-button-outlined !py-2 !px-3 !text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <span>End at Playhead</span>
          </button>

          <button
            type="button"
            onClick={handleDuplicate}
            className="md-button-outlined !py-2 !px-3 !text-xs inline-flex items-center justify-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Duplicate</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onUpdateMediaItems(mediaItems.filter((m) => m.id !== clip.id));
              onClose();
            }}
            className="md-button-outlined !py-2 !px-3 !text-xs !text-rose-300 hover:!border-rose-400/60 inline-flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Remove</span>
          </button>
        </div>
      </div>

      {/* DEEP EXPLORATION: Advanced Clip Controls */}
      <details className="md-surface-container overflow-hidden group">
        <summary className="px-4 py-3 flex items-center justify-between text-xs font-semibold text-[var(--md-sys-color-on-surface)] cursor-pointer hover:bg-[var(--md-sys-color-surface-container-high)] transition">
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Advanced Clip Controls</span>
          </span>
          <ChevronDown className="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>

        <div className="px-4 pb-4 pt-2 space-y-4 border-t border-[var(--md-sys-color-outline-variant)]">
          {/* Video Direction & Speed */}
          {clip.type === 'video' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="clip-dir-select" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                    Motion Direction
                  </label>
                  <select
                    id="clip-dir-select"
                    value={clip.playbackDirection || 'forward'}
                    onChange={(e) => updateClip({ playbackDirection: e.target.value as MediaSequenceItem['playbackDirection'] })}
                    className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
                  >
                    <option value="forward">Forward</option>
                    <option value="reverse">Reverse</option>
                    <option value="ping-pong">Boomerang Loop</option>
                    <option value="freeze-frame">Freeze Frame</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="clip-speed-select" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                    Playback Speed
                  </label>
                  <select
                    id="clip-speed-select"
                    value={clip.videoTimeStretchMode === 'auto-fit-duration' ? 'auto' : String(clip.playbackRate ?? 1.0)}
                    onChange={(e) => {
                      if (e.target.value === 'auto') {
                        updateClip({ videoTimeStretchMode: 'auto-fit-duration' });
                      } else {
                        updateClip({ videoTimeStretchMode: 'slow-motion', playbackRate: Number(e.target.value) });
                      }
                    }}
                    className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
                  >
                    <option value="auto">Auto-Fit Speed</option>
                    <option value="0.25">0.25x Slow</option>
                    <option value="0.5">0.5x Smooth</option>
                    <option value="0.75">0.75x Gentle</option>
                    <option value="1">1.0x Normal</option>
                    <option value="1.5">1.5x Fast</option>
                    <option value="2">2.0x Double</option>
                  </select>
                </div>
              </div>

              {/* Freeze Frame Timestamp when Freeze Frame is active */}
              {clip.playbackDirection === 'freeze-frame' && (
                <div>
                  <label htmlFor="clip-freeze-sec" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                    Freeze Frame At (sec)
                  </label>
                  <input
                    id="clip-freeze-sec"
                    type="number"
                    min={0}
                    step={0.1}
                    value={clip.freezeFrameTimeSec ?? clip.trimStartSec ?? 0}
                    onChange={(e) => updateClip({ freezeFrameTimeSec: Math.max(0, Number(e.target.value)) })}
                    className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--md-sys-color-on-surface)]"
                  />
                </div>
              )}

              {/* In / Out Exact Seconds */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="clip-in-sec" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                    Trim In (sec)
                  </label>
                  <input
                    id="clip-in-sec"
                    type="number"
                    min={0}
                    step={0.5}
                    value={clip.trimStartSec ?? 0}
                    onChange={(e) => updateClip({ trimStartSec: Math.max(0, Number(e.target.value)) })}
                    className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--md-sys-color-on-surface)]"
                  />
                </div>
                <div>
                  <label htmlFor="clip-out-sec" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                    Trim Out (sec)
                  </label>
                  <input
                    id="clip-out-sec"
                    type="number"
                    min={0.5}
                    step={0.5}
                    placeholder="End"
                    value={clip.trimEndSec ?? ''}
                    onChange={(e) =>
                      updateClip({ trimEndSec: e.target.value ? Math.max(0.5, Number(e.target.value)) : undefined })
                    }
                    className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--md-sys-color-on-surface)]"
                  />
                </div>
              </div>

              {/* Quick Contiguous Video Extensions */}
              <div>
                <span className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
                  Continue From This Video
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExpandVideo('forward')}
                    className="py-1.5 px-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium hover:border-[var(--md-sys-color-outline)] cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                    <FastForward className="w-3 h-3" aria-hidden="true" />
                    <span>Next</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExpandVideo('reverse')}
                    className="py-1.5 px-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium hover:border-[var(--md-sys-color-outline)] cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Reverse</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExpandVideo('ping-pong')}
                    className="py-1.5 px-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium hover:border-[var(--md-sys-color-outline)] cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                    <Repeat className="w-3 h-3" aria-hidden="true" />
                    <span>Loop</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Per-Clip Zoom & Pan */}
          <div className="space-y-2.5">
            <div>
              <div className="flex justify-between text-[11px] mb-0.5">
                <label htmlFor="clip-zoom-slider" className="text-[var(--md-sys-color-on-surface-variant)]">Zoom</label>
                <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                  {(clip.transform?.scale ?? 1.0).toFixed(2)}x
                </span>
              </div>
              <input
                id="clip-zoom-slider"
                type="range"
                min={0.6}
                max={2.5}
                step={0.05}
                value={clip.transform?.scale ?? 1.0}
                onChange={(e) => updateClipTransform({ scale: Number(e.target.value) })}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <label htmlFor="clip-pan-x" className="text-[var(--md-sys-color-on-surface-variant)]">Pan X</label>
                  <span className="font-mono tabular-nums">{clip.transform?.offsetXPercent ?? 0}%</span>
                </div>
                <input
                  id="clip-pan-x"
                  type="range"
                  min={-40}
                  max={40}
                  step={1}
                  value={clip.transform?.offsetXPercent ?? 0}
                  onChange={(e) => updateClipTransform({ offsetXPercent: Number(e.target.value) })}
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <label htmlFor="clip-pan-y" className="text-[var(--md-sys-color-on-surface-variant)]">Pan Y</label>
                  <span className="font-mono tabular-nums">{clip.transform?.offsetYPercent ?? 0}%</span>
                </div>
                <input
                  id="clip-pan-y"
                  type="range"
                  min={-40}
                  max={40}
                  step={1}
                  value={clip.transform?.offsetYPercent ?? 0}
                  onChange={(e) => updateClipTransform({ offsetYPercent: Number(e.target.value) })}
                />
              </div>
            </div>
          </div>

          {/* Swap Media Source if multiple clips exist */}
          {uniqueSources.length > 1 && (
            <div>
              <label htmlFor="clip-source-swap" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Swap Source Media
              </label>
              <select
                id="clip-source-swap"
                value={clip.sourceVideoId || clip.id}
                onChange={(e) => {
                  const found = uniqueSources.find((s) => s.id === e.target.value);
                  if (found) {
                    updateClip({
                      name: found.name,
                      url: found.url,
                      type: found.type,
                      sourceVideoId: found.id,
                      trimStartSec: 0,
                      trimEndSec: undefined,
                    });
                  }
                }}
                className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
              >
                {uniqueSources.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </details>

      {/* Visual Video Scrubber Modal */}
      {trimModalOpen && clip.type === 'video' && (
        <VideoTrimModal
          item={clip}
          isOpen={trimModalOpen}
          onClose={() => setTrimModalOpen(false)}
          onSave={(updatedFields) => {
            updateClip(updatedFields);
            setTrimModalOpen(false);
          }}
        />
      )}
    </div>
  );
};
