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
  PictureInPicture2,
  Upload,
  Palette,
  ArrowLeftRight,
} from 'lucide-react';
import type {
  ColorLookPreset,
  MediaSequenceItem,
  PipBlendMode,
  PipLayoutPreset,
  PipOverlayAnimation,
  PipOverlayConfig,
  StyleConfig,
  TitleCardConfig,
  TitleCardStyle,
} from '../types';
import type { StoryboardSelection } from './HorizontalStoryboard';
import { VideoTrimModal } from './VideoTrimModal';
import { DEFAULT_INTRO_CARD, DEFAULT_OUTRO_CARD, getMediaClipRanges } from '../utils/studioTimeline';
import { autoContiguousSlice, calculateEffectivePlaybackRate } from '../utils/videoSequencerEngine';
import { COLOR_LOOK_PRESETS, PIP_LAYOUT_PRESETS, PIP_STYLE_PRESETS } from '../utils/visualEffects';
import { saveMediaFile } from '../utils/mediaStore';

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
  onPreviewFromTime?: (sec: number) => void;
}

const CARD_STYLES: { id: TitleCardStyle; label: string; desc: string }[] = [
  { id: 'minimal-fade', label: 'Minimal', desc: 'Clean modern title' },
  { id: 'cinema-gold', label: 'Cinema Gold', desc: 'Warm serif & gold rule' },
  { id: 'reels-bold', label: 'Reels Bold', desc: 'Punchy high-contrast' },
  { id: 'subscribe-cta', label: 'Channel CTA', desc: 'Pill badge for handle' },
];

const PipLayoutGlyph: React.FC<{ layout: PipLayoutPreset }> = ({ layout }) => (
  <svg
    viewBox="0 0 28 18"
    className="w-7 h-[18px] shrink-0 rounded-[3px] border border-current/35 bg-black/25"
    aria-hidden="true"
  >
    {layout === 'pip-br' && <rect x="15" y="9" width="10" height="6.5" rx="1.2" fill="currentColor" />}
    {layout === 'pip-tr' && <rect x="15" y="2.5" width="10" height="6.5" rx="1.2" fill="currentColor" />}
    {layout === 'pip-bl' && <rect x="3" y="9" width="10" height="6.5" rx="1.2" fill="currentColor" />}
    {layout === 'pip-tl' && <rect x="3" y="2.5" width="10" height="6.5" rx="1.2" fill="currentColor" />}
    {layout === 'split-tb' && (
      <>
        <rect x="0" y="9" width="28" height="9" fill="currentColor" fillOpacity="0.65" />
        <line x1="0" y1="9" x2="28" y2="9" stroke="currentColor" strokeWidth="1.2" />
      </>
    )}
    {layout === 'split-lr' && (
      <>
        <rect x="14" y="0" width="14" height="18" fill="currentColor" fillOpacity="0.65" />
        <line x1="14" y1="0" x2="14" y2="18" stroke="currentColor" strokeWidth="1.2" />
      </>
    )}
    {layout === 'circle-br' && <circle cx="20.5" cy="12" r="4.3" fill="currentColor" />}
    {layout === 'double-exposure' && (
      <>
        <circle cx="11" cy="9" r="5.5" fill="currentColor" fillOpacity="0.55" />
        <circle cx="17" cy="9" r="5.5" fill="currentColor" fillOpacity="0.55" />
      </>
    )}
  </svg>
);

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
  onPreviewFromTime,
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

  const attachPipFromSource = (source: { id: string; name: string; url: string; type: 'image' | 'video' }, layout: PipLayoutPreset = 'pip-br') => {
    const nextPip: PipOverlayConfig = {
      enabled: true,
      mediaUrl: source.url,
      mediaType: source.type,
      mediaName: source.name,
      sourceClipId: source.id,
      layout,
      scalePercent: layout === 'circle-br' ? 28 : 34,
      opacity: layout === 'double-exposure' ? 0.55 : 1.0,
      animation: 'pop',
      borderRadiusPx: 20,
      borderWidthPx: 4,
      borderColor: '#ffffff',
      offsetXPercent: 0,
      offsetYPercent: 0,
    };
    updateClip({ pipOverlay: nextPip });
  };

  const updatePip = (patch: Partial<PipOverlayConfig>) => {
    if (!clip.pipOverlay) return;
    updateClip({ pipOverlay: { ...clip.pipOverlay, ...patch } });
  };

  const handleUploadPipMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const pipId = `pip_${Date.now()}`;
    const url = URL.createObjectURL(file);
    await saveMediaFile(pipId, file);
    attachPipFromSource({
      id: pipId,
      name: file.name,
      url,
      type: file.type.startsWith('video/') ? 'video' : 'image',
    });
    e.target.value = '';
  };

  const otherClipsForPip = mediaItems.filter((m) => m.id !== clip.id);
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

      {/* PICTURE-IN-PICTURE / DUAL-SCENE OVERLAY CARD */}
      <div id="studio-pip-card" className="md-surface-container p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1.5 m-0">
            <PictureInPicture2 className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Picture-in-Picture / Dual Scene</span>
          </h4>
          {clip.pipOverlay?.enabled && (
            <button
              type="button"
              onClick={() => updateClip({ pipOverlay: undefined })}
              className="text-[11px] font-medium text-rose-300 hover:underline cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>

        {!clip.pipOverlay?.enabled ? (
          <div className="space-y-2.5">
            <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] m-0 leading-relaxed">
              Pair a related second scene with <strong className="text-[var(--md-sys-color-on-surface)]">{clip.name}</strong> for Corner PiP, Split Screen, Circle Reaction, or Double Exposure.
            </p>

            {otherClipsForPip.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  Pick Scene 2 from your storyboard:
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {otherClipsForPip.slice(0, 6).map((other) => (
                    <button
                      key={other.id}
                      type="button"
                      onClick={() =>
                        attachPipFromSource({
                          id: other.sourceVideoId || other.id,
                          name: other.name,
                          url: other.url,
                          type: other.type,
                        })
                      }
                      className="flex items-center gap-2 p-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)] text-left cursor-pointer transition"
                    >
                      <div className="w-9 h-7 rounded bg-black/50 overflow-hidden shrink-0 flex items-center justify-center">
                        {other.type === 'image' || other.thumbnailUrl ? (
                          <img
                            src={other.thumbnailUrl || other.url}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-[var(--md-sys-color-on-surface)] truncate">
                        {other.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="md-button-outlined w-full !py-2 !text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
              <span>Upload Second Video / Photo</span>
              <input type="file" accept="image/*,video/*" onChange={handleUploadPipMedia} className="hidden" />
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Visual Scene 1 <-> Scene 2 Pairing Strip with 1-Click Flip */}
            <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-7 rounded bg-black/50 overflow-hidden shrink-0 border border-white/15 flex items-center justify-center">
                  {clip.pipOverlay.mediaType === 'image' ? (
                    <img src={clip.pipOverlay.mediaUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Film className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-[var(--md-sys-color-on-surface-variant)] leading-none">Scene 2</div>
                  <div className="truncate font-medium text-[var(--md-sys-color-on-surface)] mt-0.5">
                    {clip.pipOverlay.mediaName}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!clip.pipOverlay) return;
                    const oldMainUrl = clip.url;
                    const oldMainType = clip.type;
                    const oldMainName = clip.name;
                    const oldMainSourceId = clip.sourceVideoId || clip.id;
                    updateClip({
                      url: clip.pipOverlay.mediaUrl,
                      type: clip.pipOverlay.mediaType,
                      name: clip.pipOverlay.mediaName,
                      sourceVideoId: clip.pipOverlay.sourceClipId || clip.sourceVideoId,
                      pipOverlay: {
                        ...clip.pipOverlay,
                        mediaUrl: oldMainUrl,
                        mediaType: oldMainType,
                        mediaName: oldMainName,
                        sourceClipId: oldMainSourceId,
                      },
                    });
                  }}
                  title="Flip Main Scene and Scene 2"
                  className="px-2 py-1 rounded-md bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)] text-[10px] font-medium text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                  <span>Flip</span>
                </button>
                <label className="text-[11px] font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer">
                  Replace
                  <input type="file" accept="image/*,video/*" onChange={handleUploadPipMedia} className="hidden" />
                </label>
              </div>
            </div>

            {/* Easy 1-Click Dual-Scene Layout Presets with Visual Mini Diagrams */}
            <div className="grid grid-cols-2 gap-1.5">
              {PIP_LAYOUT_PRESETS.map((preset) => {
                const active = clip.pipOverlay?.layout === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      updatePip({
                        layout: preset.id,
                        opacity: preset.id === 'double-exposure' ? 0.55 : 1.0,
                        offsetXPercent: 0,
                        offsetYPercent: 0,
                      })
                    }
                    aria-pressed={active}
                    className={`p-2 rounded-lg border text-left transition cursor-pointer flex items-center gap-2 ${
                      active
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                    }`}
                  >
                    <PipLayoutGlyph layout={preset.id} />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold leading-tight truncate">{preset.label}</div>
                      <div className="text-[10px] opacity-75 mt-0.5 truncate">{preset.shortDesc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Easy 1-Click Edge & Blend Style Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  Frame & Seamless Blend
                </span>
                {onPreviewFromTime && clipRange && (
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewFromTime(clipRange.startSec + (clip.pipOverlay?.startOffsetSec ?? 0))
                    }
                    className="inline-flex items-center gap-1 text-[var(--md-sys-color-primary)] hover:underline font-medium cursor-pointer"
                    title="Play from the PiP start to preview Fade In & blending"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                    <span>Preview Fade</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PIP_STYLE_PRESETS.map((sp) => {
                  const isSoft = (clip.pipOverlay?.edgeFeatherPx ?? 0) >= 20;
                  const isScreen = clip.pipOverlay?.blendMode === 'screen';
                  const hasBorder = (clip.pipOverlay?.borderWidthPx ?? 4) > 0;
                  const active =
                    (sp.id === 'soft-blend' && isSoft && !isScreen) ||
                    (sp.id === 'dreamy-glow' && isSoft && isScreen) ||
                    (sp.id === 'clean-frame' && !isSoft && hasBorder && !isScreen) ||
                    (sp.id === 'frameless' && !isSoft && !hasBorder && !isScreen);
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        updatePip(sp.patch);
                        // If playhead sits inside the fade-in ramp, gently move past it so the blend is visible immediately
                        if (clipRange && sp.patch.fadeInSec && sp.patch.fadeInSec > 0) {
                          const startOff = clip.pipOverlay?.startOffsetSec ?? 0;
                          const localT = currentTime - clipRange.startSec;
                          if (localT < startOff + sp.patch.fadeInSec) {
                            const visibleT = Math.min(
                              clipRange.endSec - 0.5,
                              clipRange.startSec + startOff + Math.min(sp.patch.fadeInSec + 0.3, clip.durationSec * 0.45)
                            );
                            if (visibleT > clipRange.startSec) onSeek(Number(visibleT.toFixed(2)));
                          }
                        }
                      }}
                      aria-pressed={active}
                      className={`px-2.5 py-1.5 rounded-lg border text-left transition cursor-pointer ${
                        active
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold leading-tight">{sp.label}</div>
                      <div className="text-[9.5px] opacity-75 mt-0.5">{sp.shortDesc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Granular Border, Edge Feather, Blend Mode & Fade In/Out Controls */}
            <details open className="rounded-lg bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden group/pip">
              <summary className="px-3 py-2 flex items-center justify-between text-[11px] font-medium text-[var(--md-sys-color-on-surface)] cursor-pointer">
                <span>Border, Feather & Fade Controls</span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open/pip:rotate-180" />
              </summary>
              <div className="px-3 pb-3 pt-2 space-y-3 border-t border-[var(--md-sys-color-outline-variant)]/60 text-[11px]">
                {/* Seamless Blending: Edge Feather + Blend Mode + Opacity */}
                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between mb-0.5">
                      <span className="text-[var(--md-sys-color-on-surface-variant)]">Edge Feather (Soft Blend)</span>
                      <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                        {(clip.pipOverlay.edgeFeatherPx ?? 0) === 0 ? 'Hard edge' : `${clip.pipOverlay.edgeFeatherPx}px`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={80}
                      step={2}
                      value={clip.pipOverlay.edgeFeatherPx ?? 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updatePip({
                          edgeFeatherPx: val,
                          ...(val > 0 && (clip.pipOverlay?.borderWidthPx ?? 0) > 0 ? { borderWidthPx: 0, shadowEnabled: false } : {}),
                        });
                      }}
                    />
                  </div>

                  <div>
                    <span className="block text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-1">Blend Mode</span>
                    <div className="grid grid-cols-4 gap-1">
                      {([
                        { id: 'normal', label: 'Normal' },
                        { id: 'screen', label: 'Screen' },
                        { id: 'lighten', label: 'Lighten' },
                        { id: 'overlay', label: 'Overlay' },
                      ] as { id: PipBlendMode; label: string }[]).map((bm) => {
                        const activeBlend = (clip.pipOverlay?.blendMode || (clip.pipOverlay?.layout === 'double-exposure' ? 'screen' : 'normal')) === bm.id;
                        return (
                          <button
                            key={bm.id}
                            type="button"
                            onClick={() => updatePip({ blendMode: bm.id })}
                            className={`py-1 rounded text-[10px] border cursor-pointer ${
                              activeBlend
                                ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                                : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                            }`}
                          >
                            {bm.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Smooth Fade In & Fade Out Durations */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                  <div>
                    <div className="flex justify-between text-[10px] mb-0.5">
                      <span className="text-[var(--md-sys-color-on-surface-variant)]">Fade In</span>
                      <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                        {(clip.pipOverlay.fadeInSec ?? 0) === 0 ? 'Off' : `${(clip.pipOverlay.fadeInSec ?? 0).toFixed(1)}s`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={0.2}
                      value={clip.pipOverlay.fadeInSec ?? 0}
                      onChange={(e) => updatePip({ fadeInSec: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] mb-0.5">
                      <span className="text-[var(--md-sys-color-on-surface-variant)]">Fade Out</span>
                      <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                        {(clip.pipOverlay.fadeOutSec ?? 0) === 0 ? 'Off' : `${(clip.pipOverlay.fadeOutSec ?? 0).toFixed(1)}s`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={0.2}
                      value={clip.pipOverlay.fadeOutSec ?? 0}
                      onChange={(e) => updatePip({ fadeOutSec: Number(e.target.value) })}
                    />
                  </div>
                </div>

                {/* Proper Border Controls: Width, Radius, Color Swatches & Shadow Toggle */}
                <div className="space-y-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] mb-0.5">
                        <span className="text-[var(--md-sys-color-on-surface-variant)]">Border Width</span>
                        <span className="font-mono tabular-nums">{clip.pipOverlay.borderWidthPx ?? 4}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        step={1}
                        value={clip.pipOverlay.borderWidthPx ?? 4}
                        onChange={(e) => updatePip({ borderWidthPx: Number(e.target.value) })}
                      />
                    </div>
                    {!clip.pipOverlay.layout.startsWith('split-') &&
                      clip.pipOverlay.layout !== 'double-exposure' &&
                      clip.pipOverlay.layout !== 'circle-br' && (
                        <div>
                          <div className="flex justify-between text-[10px] mb-0.5">
                            <span className="text-[var(--md-sys-color-on-surface-variant)]">Corners</span>
                            <span className="font-mono tabular-nums">{clip.pipOverlay.borderRadiusPx ?? 20}px</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={60}
                            step={2}
                            value={clip.pipOverlay.borderRadiusPx ?? 20}
                            onChange={(e) => updatePip({ borderRadiusPx: Number(e.target.value) })}
                          />
                        </div>
                      )}
                  </div>

                  {/* Border Color Swatches + Shadow Toggle */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">Border:</span>
                      {[
                        { color: '#ffffff', label: 'White' },
                        { color: 'rgba(255, 255, 255, 0.45)', label: 'Soft Glass' },
                        { color: '#fbbf24', label: 'Cinema Gold' },
                        { color: '#34d399', label: 'Emerald' },
                        { color: '#09090b', label: 'Dark Frame' },
                      ].map((sw) => {
                        const selected = (clip.pipOverlay?.borderColor || '#ffffff') === sw.color;
                        return (
                          <button
                            key={sw.label}
                            type="button"
                            title={sw.label}
                            aria-label={`Border color ${sw.label}`}
                            onClick={() =>
                              updatePip({
                                borderColor: sw.color,
                                borderWidthPx: (clip.pipOverlay?.borderWidthPx ?? 0) === 0 ? 3 : clip.pipOverlay?.borderWidthPx,
                              })
                            }
                            style={{ backgroundColor: sw.color }}
                            className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${
                              selected ? 'ring-2 ring-[var(--md-sys-color-primary)] scale-110 border-black' : 'border-white/30 hover:scale-110'
                            }`}
                          />
                        );
                      })}
                      <input
                        type="color"
                        aria-label="Custom border color"
                        title="Custom border color"
                        value={
                          clip.pipOverlay.borderColor?.startsWith('#')
                            ? clip.pipOverlay.borderColor
                            : '#ffffff'
                        }
                        onChange={(e) =>
                          updatePip({
                            borderColor: e.target.value,
                            borderWidthPx: (clip.pipOverlay?.borderWidthPx ?? 0) === 0 ? 3 : clip.pipOverlay?.borderWidthPx,
                          })
                        }
                        className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                      />
                    </div>

                    {!clip.pipOverlay.layout.startsWith('split-') && clip.pipOverlay.layout !== 'double-exposure' && (
                      <button
                        type="button"
                        onClick={() =>
                          updatePip({
                            shadowEnabled: !(clip.pipOverlay?.shadowEnabled ?? ((clip.pipOverlay?.edgeFeatherPx ?? 0) === 0)),
                          })
                        }
                        aria-pressed={clip.pipOverlay.shadowEnabled ?? ((clip.pipOverlay.edgeFeatherPx ?? 0) === 0)}
                        className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                          (clip.pipOverlay.shadowEnabled ?? ((clip.pipOverlay.edgeFeatherPx ?? 0) === 0))
                            ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                        }`}
                      >
                        Shadow
                      </button>
                    )}
                  </div>
                </div>

                {/* Size, Opacity, Entry Motion & Timing */}
                <div className="space-y-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] mb-0.5">
                        <span className="text-[var(--md-sys-color-on-surface-variant)]">Opacity</span>
                        <span className="font-mono tabular-nums">{Math.round((clip.pipOverlay.opacity ?? 1) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={clip.pipOverlay.opacity ?? 1}
                        onChange={(e) => updatePip({ opacity: Number(e.target.value) })}
                      />
                    </div>
                    {!clip.pipOverlay.layout.startsWith('split-') && clip.pipOverlay.layout !== 'double-exposure' ? (
                      <div>
                        <div className="flex justify-between text-[10px] mb-0.5">
                          <span className="text-[var(--md-sys-color-on-surface-variant)]">Inset Size</span>
                          <span className="font-mono tabular-nums">{clip.pipOverlay.scalePercent}%</span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={60}
                          step={1}
                          value={clip.pipOverlay.scalePercent}
                          onChange={(e) => updatePip({ scalePercent: Number(e.target.value) })}
                        />
                      </div>
                    ) : (
                      <div>
                        <div className="flex justify-between text-[10px] mb-0.5">
                          <span className="text-[var(--md-sys-color-on-surface-variant)]">Start In Clip</span>
                          <span className="font-mono tabular-nums">{(clip.pipOverlay.startOffsetSec ?? 0).toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.5, clip.durationSec - 0.5)}
                          step={0.5}
                          value={clip.pipOverlay.startOffsetSec ?? 0}
                          onChange={(e) => updatePip({ startOffsetSec: Number(e.target.value) })}
                        />
                      </div>
                    )}
                  </div>

                  {!clip.pipOverlay.layout.startsWith('split-') && clip.pipOverlay.layout !== 'double-exposure' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[10px] mb-0.5">
                          <span className="text-[var(--md-sys-color-on-surface-variant)]">Start In Clip</span>
                          <span className="font-mono tabular-nums">{(clip.pipOverlay.startOffsetSec ?? 0).toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.5, clip.durationSec - 0.5)}
                          step={0.5}
                          value={clip.pipOverlay.startOffsetSec ?? 0}
                          onChange={(e) => updatePip({ startOffsetSec: Number(e.target.value) })}
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-1">Entry Motion</span>
                        <div className="grid grid-cols-4 gap-0.5">
                          {(['pop', 'fade', 'slide', 'none'] as PipOverlayAnimation[]).map((anim) => (
                            <button
                              key={anim}
                              type="button"
                              onClick={() => updatePip({ animation: anim })}
                              className={`py-0.5 rounded text-[9px] capitalize border cursor-pointer ${
                                clip.pipOverlay?.animation === anim
                                  ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                                  : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                              }`}
                            >
                              {anim}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px]">
                        <span>Position X</span>
                        <span className="font-mono">{clip.pipOverlay.offsetXPercent ?? 0}%</span>
                      </div>
                      <input
                        type="range"
                        min={-90}
                        max={90}
                        step={1}
                        value={clip.pipOverlay.offsetXPercent ?? 0}
                        onChange={(e) => updatePip({ offsetXPercent: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px]">
                        <span>Position Y</span>
                        <span className="font-mono">{clip.pipOverlay.offsetYPercent ?? 0}%</span>
                      </div>
                      <input
                        type="range"
                        min={-90}
                        max={90}
                        step={1}
                        value={clip.pipOverlay.offsetYPercent ?? 0}
                        onChange={(e) => updatePip({ offsetYPercent: Number(e.target.value) })}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-0.5 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                    <span>Drag or resize PiP directly on canvas</span>
                    {((clip.pipOverlay.offsetXPercent ?? 0) !== 0 || (clip.pipOverlay.offsetYPercent ?? 0) !== 0) && (
                      <button
                        type="button"
                        onClick={() => updatePip({ offsetXPercent: 0, offsetYPercent: 0 })}
                        className="text-[var(--md-sys-color-primary)] hover:underline cursor-pointer shrink-0 ml-2 font-medium"
                      >
                        Reset Position
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </details>
          </div>
        )}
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

          {/* Per-Clip Color Look Override */}
          <div>
            <span className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5 inline-flex items-center gap-1">
              <Palette className="w-3 h-3" aria-hidden="true" />
              Clip Color Look
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {COLOR_LOOK_PRESETS.map((look) => {
                const active = (clip.colorLook || 'none') === look.id;
                return (
                  <button
                    key={look.id}
                    type="button"
                    onClick={() => updateClip({ colorLook: look.id as ColorLookPreset })}
                    className={`py-1.5 px-2 rounded-lg text-[11px] text-left border cursor-pointer ${
                      active
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {look.label}
                  </button>
                );
              })}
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
