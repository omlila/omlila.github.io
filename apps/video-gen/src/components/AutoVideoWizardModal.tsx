import React, { useEffect, useState } from 'react';
import type {
  AspectRatio,
  LyricLine,
  MediaSequenceItem,
  ResolutionQuality,
  StyleConfig,
  VisualThemePreset,
} from '../types';
import { THEME_PRESETS } from '../data/themePresets';
import { parseLyricCues, autoSpreadLyricTimings, unescapeRtf } from '../utils/lrcParser';
import { autoFitMediaToDuration, groupLyricsIntoReelCaptions } from '../utils/studioTimeline';
import {
  Wand2,
  Upload,
  Music,
  FileText,
  Image as ImageIcon,
  Sparkles,
  X,
  Play,
  Monitor,
  Smartphone,
  Film,
} from 'lucide-react';

interface AutoVideoWizardModalProps {
  onClose: () => void;
  onApplyAutoVideo: (config: {
    audioUrl: string;
    audioName?: string;
    lyrics: LyricLine[];
    lrcRawText: string;
    mediaItems: MediaSequenceItem[];
    styleConfig: StyleConfig;
    aspectRatio: AspectRatio;
    quality: ResolutionQuality;
    autoTriggerExport?: boolean;
  }) => void;
  currentAudioDuration: number;
}

type CreatorRecipe = 'youtube-lyric' | 'reels-hook' | 'pure-montage';

const RECIPES: {
  id: CreatorRecipe;
  title: string;
  desc: string;
  ratio: AspectRatio;
  theme: VisualThemePreset;
  quality: ResolutionQuality;
  showLyrics: boolean;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'reels-hook',
    title: 'Reels / Shorts Hook',
    desc: '9:16 vertical • punchy captions • smooth fades',
    ratio: '9:16',
    theme: 'karaoke-pro',
    quality: '1080p',
    showLyrics: true,
    icon: Smartphone,
  },
  {
    id: 'youtube-lyric',
    title: 'YouTube Music Video',
    desc: '16:9 widescreen • cinema subtitles • 4K ready',
    ratio: '16:9',
    theme: 'clean-subtitle',
    quality: '2160p',
    showLyrics: true,
    icon: Monitor,
  },
  {
    id: 'pure-montage',
    title: 'Clean Clip Montage',
    desc: 'No lyrics • music + clips + intro/outro fades',
    ratio: '16:9',
    theme: 'clean-subtitle',
    quality: '1080p',
    showLyrics: false,
    icon: Film,
  },
];

export const AutoVideoWizardModal: React.FC<AutoVideoWizardModalProps> = ({
  onClose,
  onApplyAutoVideo,
  currentAudioDuration,
}) => {
  const [recipe, setRecipe] = useState<CreatorRecipe>('reels-hook');
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [audioFileName, setAudioFileName] = useState<string>('Keep current studio audio');
  const [introTitle, setIntroTitle] = useState<string>('');
  const [outroHandle, setOutroHandle] = useState<string>('');
  const [rawLyricsText, setRawLyricsText] = useState<string>('');
  const [enableCinemaFades, setEnableCinemaFades] = useState<boolean>(true);
  const [uploadedMedia, setUploadedMedia] = useState<MediaSequenceItem[]>([]);

  const selectedRecipeDef = RECIPES.find((r) => r.id === recipe) || RECIPES[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAudioUrl(URL.createObjectURL(file));
      setAudioFileName(file.name);
    }
  };

  const handleLyricsFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        if (text) setRawLyricsText(unescapeRtf(text));
      };
      reader.readAsText(file);
    }
  };

  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newItems: MediaSequenceItem[] = Array.from(files).map((file, idx) => ({
        id: `wizard_media_${Date.now()}_${idx}`,
        name: file.name,
        type: file.type.startsWith('video/') ? 'video' : 'image',
        url: URL.createObjectURL(file),
        durationSec: 6.0,
      }));
      setUploadedMedia((prev) => [...prev, ...newItems]);
    }
  };

  const handleLoadSample = () => {
    const baseUrl = (import.meta.env.BASE_URL || './').endsWith('/')
      ? import.meta.env.BASE_URL || './'
      : `${import.meta.env.BASE_URL}/`;
    setIntroTitle('Golden Horizon');
    setOutroHandle('@omlila • Subscribe');
    setRawLyricsText(`[00:03.00] The journey begins right here
[00:07.00] Colors painting across the sky
[00:11.00] Shadows slowly fade away
[00:15.00] Embrace the morning light`);
    setUploadedMedia([
      {
        id: 'demo_wiz_1',
        name: 'Golden Horizon',
        type: 'image',
        url: `${baseUrl}mother_golden.jpg`,
        durationSec: 8,
      },
      {
        id: 'demo_wiz_2',
        name: 'Mystic Night',
        type: 'image',
        url: `${baseUrl}mother_night.jpg`,
        durationSec: 8,
      },
      {
        id: 'demo_wiz_3',
        name: 'Blossom Light',
        type: 'image',
        url: `${baseUrl}mother_flowers.jpg`,
        durationSec: 8,
      },
    ]);
  };

  const handleBuildProject = (autoExport: boolean = false) => {
    const themeDef = THEME_PRESETS.find((t) => t.id === selectedRecipeDef.theme) || THEME_PRESETS[0];
    const targetDuration = currentAudioDuration > 0 ? currentAudioDuration : 24;

    let parsedLyrics = parseLyricCues(rawLyricsText);
    const hasTimestamps = /\[\d{2}:\d{2}/.test(rawLyricsText) || /-->/.test(rawLyricsText);
    if (!hasTimestamps && parsedLyrics.length > 0) {
      const startPad = introTitle.trim() ? 3.2 : 0.5;
      const endPad = outroHandle.trim() ? 3.5 : 0.5;
      parsedLyrics = autoSpreadLyricTimings(parsedLyrics, Math.max(startPad + 3, targetDuration - endPad), startPad);
    }
    if (recipe === 'reels-hook' && parsedLyrics.length > 0) {
      parsedLyrics = groupLyricsIntoReelCaptions(parsedLyrics, 4);
    }

    const fittedMedia =
      uploadedMedia.length > 0 ? autoFitMediaToDuration(uploadedMedia, targetDuration) : [];

    const mergedStyle: StyleConfig = {
      fontFamily: themeDef.style.fontFamily || 'Noto Sans Devanagari',
      fontSize: recipe === 'reels-hook' ? 48 : themeDef.style.fontSize || 42,
      fontWeight: themeDef.style.fontWeight || 'bold',
      fontStyle: themeDef.style.fontStyle || 'normal',
      textColor: themeDef.style.textColor || '#ffffff',
      activeTextColor: themeDef.style.activeTextColor || '#fbbf24',
      glowColor: themeDef.style.glowColor || 'transparent',
      glowIntensity: themeDef.style.glowIntensity ?? 0,
      strokeColor: themeDef.style.strokeColor || 'rgba(0,0,0,0.9)',
      strokeWidth: themeDef.style.strokeWidth ?? 4,
      textAlign: 'center',
      animationType: themeDef.style.animationType || 'clean-subtitle',
      backgroundType: 'image',
      backgroundColor: '#0c0e12',
      backgroundGradient: 'linear-gradient(135deg, #0c0e12, #151921)',
      backgroundBlur: 0,
      backgroundDarken: 0.2,
      linesToShow: recipe === 'reels-hook' ? 1 : themeDef.style.linesToShow || 2,
      highlightActiveWord: themeDef.style.highlightActiveWord ?? false,
      enableParticles: false,
      enableScanlines: false,
      enableHalftone: false,
      enableLetterbox: false,
      enableVignette: false,
      enableKenBurns: true,
      enableScrimOverlay: selectedRecipeDef.showLyrics,
      enableProgressBar: recipe === 'reels-hook',
      ...themeDef.style,
      showLyrics: selectedRecipeDef.showLyrics,
      textMode: selectedRecipeDef.showLyrics
        ? recipe === 'reels-hook'
          ? 'subtitles'
          : 'lyrics'
        : 'off',
      textPosition:
        recipe === 'reels-hook'
          ? { preset: 'center', offsetYPercent: 58, offsetXPercent: 50, scale: 1.0 }
          : themeDef.style.textPosition || { preset: 'bottom', offsetYPercent: 82, offsetXPercent: 50, scale: 1.0 },
      videoFadeInSec: enableCinemaFades ? 1 : 0,
      videoFadeOutSec: enableCinemaFades ? 1.5 : 0,
      audioFadeInSec: enableCinemaFades ? 1 : 0,
      audioFadeOutSec: enableCinemaFades ? 1.5 : 0,
      introCard: introTitle.trim()
        ? {
            enabled: true,
            title: introTitle.trim(),
            subtitle: '',
            durationSec: 3.0,
            style: recipe === 'reels-hook' ? 'reels-bold' : 'cinema-gold',
            backgroundMode: 'over-video',
          }
        : undefined,
      outroCard: outroHandle.trim()
        ? {
            enabled: true,
            title: 'Thanks for Watching',
            subtitle: outroHandle.trim(),
            durationSec: 3.5,
            style: 'subscribe-cta',
            backgroundMode: 'dark-backdrop',
          }
        : undefined,
    };

    onApplyAutoVideo({
      audioUrl,
      audioName: audioUrl ? audioFileName : undefined,
      lyrics: parsedLyrics,
      lrcRawText: rawLyricsText,
      mediaItems: fittedMedia,
      styleConfig: mergedStyle,
      aspectRatio: selectedRecipeDef.ratio,
      quality: selectedRecipeDef.quality,
      autoTriggerExport: autoExport,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quickstart-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="md-surface-container-high max-w-2xl w-full p-5 sm:p-6 space-y-5 relative my-2 sm:my-6 max-h-[94vh] overflow-y-auto shadow-[var(--md-sys-elevation-5)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Quick Start"
          className="absolute top-4 right-4 p-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Header */}
        <div className="flex items-start gap-3 pr-8">
          <div className="w-10 h-10 rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-primary)] flex items-center justify-center shrink-0">
            <Wand2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="quickstart-title" className="text-base font-bold text-[var(--md-sys-color-on-surface)] m-0">
              Quick Start Builder
            </h2>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5 m-0">
              Pick a video goal, drop your clips and audio, and start editing with ready-made pacing and fades.
            </p>
          </div>
        </div>

        {/* Step 1: Creator Recipe Cards */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
              What are you creating?
            </span>
            <button
              type="button"
              onClick={handleLoadSample}
              className="text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fill Sample Project</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {RECIPES.map((r) => {
              const Icon = r.icon;
              const active = recipe === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRecipe(r.id)}
                  aria-pressed={active}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-1.5" />
                  <div className="text-xs font-semibold">{r.title}</div>
                  <div className="text-[11px] opacity-75 mt-0.5 leading-snug">{r.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Optional Intro, Outro, Audio, Clips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="qs-intro" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
              Intro Title (Optional)
            </label>
            <input
              id="qs-intro"
              type="text"
              value={introTitle}
              onChange={(e) => setIntroTitle(e.target.value)}
              placeholder="e.g. Summer in Nepal"
              className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)]"
            />
          </div>
          <div>
            <label htmlFor="qs-outro" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
              Outro Channel / Dedication (Optional)
            </label>
            <input
              id="qs-outro"
              type="text"
              value={outroHandle}
              onChange={(e) => setOutroHandle(e.target.value)}
              placeholder="e.g. @yourchannel • Subscribe"
              className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)]"
            />
          </div>

          <label className="rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] p-3 flex items-center gap-2.5 cursor-pointer">
            <Music className="w-4 h-4 text-[var(--md-sys-color-primary)] shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">Audio Track</div>
              <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">{audioFileName}</div>
            </div>
            <Upload className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] shrink-0" aria-hidden="true" />
            <input type="file" accept="audio/*" onChange={handleAudioUpload} className="hidden" />
          </label>

          <label className="rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] p-3 flex items-center gap-2.5 cursor-pointer">
            <ImageIcon className="w-4 h-4 text-[var(--md-sys-color-primary)] shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">Video Clips & Photos</div>
              <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                {uploadedMedia.length > 0 ? `${uploadedMedia.length} files ready` : 'Keep existing or upload new'}
              </div>
            </div>
            <Upload className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] shrink-0" aria-hidden="true" />
            <input type="file" multiple accept="image/*,video/*" onChange={handleMediaUpload} className="hidden" />
          </label>
        </div>

        {/* Optional Lyrics/Captions Paste */}
        {selectedRecipeDef.showLyrics && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="qs-lyrics" className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] inline-flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lyrics or Captions (Optional — plain text auto-times)</span>
              </label>
              <label className="text-[11px] text-[var(--md-sys-color-primary)] hover:underline cursor-pointer">
                Upload .LRC/.SRT
                <input type="file" accept=".lrc,.srt,.vtt,.txt,.rtf" onChange={handleLyricsFileUpload} className="hidden" />
              </label>
            </div>
            <textarea
              id="qs-lyrics"
              rows={3}
              value={rawLyricsText}
              onChange={(e) => setRawLyricsText(e.target.value)}
              placeholder="Leave blank to keep existing captions, or paste your lines here…"
              className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] p-2.5 text-xs text-[var(--md-sys-color-on-surface)] resize-none"
            />
          </div>
        )}

        {/* Smooth Fades Checkbox + Build Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--md-sys-color-outline-variant)]">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enableCinemaFades}
              onChange={(e) => setEnableCinemaFades(e.target.checked)}
              className="accent-[var(--md-sys-color-primary)] rounded"
            />
            <span>Add smooth Video & Audio Fade In / Fade Out</span>
          </label>

          <div className="flex items-center gap-2 ml-auto">
            <button type="button" onClick={onClose} className="md-button-outlined !py-2 !px-3.5 !text-xs">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleBuildProject(false)}
              className="md-button-filled !py-2 !px-4 !text-xs inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Create in Studio</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
