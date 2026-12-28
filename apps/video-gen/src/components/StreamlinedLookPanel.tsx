import React, { useState } from 'react';
import {
  Sparkles,
  Type,
  SlidersHorizontal,
  ChevronDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Zap,
  Palette,
  Layers,
  Activity,
  VideoOff,
  Radio,
  Image as ImageIcon,
  Wand2,
  Stamp,
} from 'lucide-react';
import type {
  MotionCurve,
  StyleConfig,
  TextStyleAnimation,
  TextVerticalPosition,
  VisualThemePreset,
} from '../types';
import { THEME_PRESETS } from '../data/themePresets';
import { COLOR_LOOK_PRESETS } from '../utils/visualEffects';

interface StreamlinedLookPanelProps {
  style: StyleConfig;
  onChange: (newStyle: StyleConfig) => void;
  onBgUpload?: (file: File) => void;
}

const FONTS = [
  { id: 'Noto Sans Devanagari', name: 'Noto Sans (Devanagari & Modern)' },
  { id: 'Inter', name: 'Inter (Clean Studio Sans)' },
  { id: 'Montserrat', name: 'Montserrat (Bold Reels)' },
  { id: 'Tiro Devanagari Hindi', name: 'Tiro Serif (Poetic & Editorial)' },
  { id: 'Cinzel', name: 'Cinzel (Cinematic Display)' },
  { id: 'Poppins', name: 'Poppins (Geometric)' },
  { id: 'Bangers', name: 'Bangers (Comic Pop)' },
  { id: 'Orbitron', name: 'Orbitron (Futuristic)' },
  { id: 'Playfair Display', name: 'Playfair Display (Serif)' },
];

const ANIMATIONS: { id: TextStyleAnimation; label: string }[] = [
  { id: 'clean-subtitle', label: 'Clean Fade' },
  { id: 'karaoke', label: 'Karaoke Wipe' },
  { id: 'pop', label: 'Pop' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'fade', label: 'Soft Fade' },
  { id: 'wave', label: 'Wave' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'neon-pulse', label: 'Neon Pulse' },
  { id: 'blur-reveal', label: 'Blur Reveal' },
  { id: 'glitch', label: 'Glitch' },
];

const CURVES: { id: MotionCurve; label: string }[] = [
  { id: 'smooth', label: 'Linear' },
  { id: 'ease-in-out', label: 'Smooth Ease' },
  { id: 'cinematic-cubic', label: 'Cinematic' },
  { id: 'elastic-spring', label: 'Spring' },
  { id: 'bounce-pop', label: 'Bounce' },
];

const CURATED_LOOK_IDS: {
  id: VisualThemePreset | 'pure-visual';
  title: string;
  subtitle: string;
  swatch: string;
}[] = [
  {
    id: 'clean-subtitle',
    title: 'Cinema Subtitle',
    subtitle: 'Crisp white lower-third',
    swatch: 'from-zinc-800 to-zinc-950',
  },
  {
    id: 'karaoke-pro',
    title: 'Reels / Karaoke Pop',
    subtitle: 'Active word highlight',
    swatch: 'from-amber-700/70 to-zinc-950',
  },
  {
    id: 'poetic-gold',
    title: 'Poetic Gold',
    subtitle: 'Warm serif ballad look',
    swatch: 'from-amber-900/80 to-stone-950',
  },
  {
    id: 'documentary-cinema',
    title: 'Dual-Line Studio',
    subtitle: '2-line readable captions',
    swatch: 'from-slate-800 to-slate-950',
  },
  {
    id: 'neon-glow',
    title: 'Neon Night',
    subtitle: 'Vibrant music glow',
    swatch: 'from-fuchsia-800/70 to-indigo-950',
  },
  {
    id: 'pure-visual',
    title: 'Pure Visual',
    subtitle: 'No lyrics, clips only',
    swatch: 'from-emerald-900/70 to-zinc-950',
  },
];

function safeHex(val: string | undefined, fallback: string): string {
  return val && /^#[0-9a-f]{6}$/i.test(val) ? val : fallback;
}

export const StreamlinedLookPanel: React.FC<StreamlinedLookPanelProps> = ({
  style,
  onChange,
  onBgUpload,
}) => {
  const [showAllPresets, setShowAllPresets] = useState(false);

  const update = <K extends keyof StyleConfig>(key: K, value: StyleConfig[K]) => {
    onChange({ ...style, [key]: value });
  };

  const updateTextPosition = (patch: Partial<NonNullable<StyleConfig['textPosition']>>) => {
    const cur = style.textPosition || { preset: 'bottom', offsetYPercent: 82, offsetXPercent: 50, scale: 1.0 };
    update('textPosition', { ...cur, ...patch });
  };

  const updateBgTransform = (patch: Partial<NonNullable<StyleConfig['backgroundTransform']>>) => {
    const cur = style.backgroundTransform || { scale: 1.0, offsetXPercent: 0, offsetYPercent: 0, fitMode: 'cover' as const };
    update('backgroundTransform', { ...cur, ...patch });
  };

  const applyThemePreset = (presetId: VisualThemePreset) => {
    const preset = THEME_PRESETS.find((t) => t.id === presetId);
    if (!preset) return;
    onChange({
      ...style,
      ...preset.style,
      themePreset: presetId,
      showLyrics: true,
      textMode: style.textMode === 'off' ? 'lyrics' : style.textMode || 'lyrics',
    });
  };

  const applyCuratedLook = (id: VisualThemePreset | 'pure-visual') => {
    if (id === 'pure-visual') {
      onChange({
        ...style,
        showLyrics: false,
        textMode: 'off',
        enableScrimOverlay: false,
        enableParticles: false,
        enableScanlines: false,
        enableHalftone: false,
        enableAudioSpectrum: false,
        enableKenBurns: true,
      });
      return;
    }
    applyThemePreset(id);
  };

  const setPositionPreset = (pos: TextVerticalPosition) => {
    const offsetY = pos === 'top' ? 18 : pos === 'bottom' ? 82 : pos === 'center' ? 50 : style.textPosition?.offsetYPercent ?? 50;
    updateTextPosition({ preset: pos, offsetYPercent: offsetY });
  };

  const disableAllMotionFx = () => {
    onChange({
      ...style,
      enableParticles: false,
      enableScanlines: false,
      enableHalftone: false,
      enableLetterbox: false,
      enableVignette: false,
      enableAudioSpectrum: false,
      enableKenBurns: false,
      enableActiveLineBackground: false,
      enableProgressBar: false,
      enableBeatSync: false,
      enableBeatBackgroundPulse: false,
      enableBeatShake: false,
      enablePulseGlowRing: false,
    });
  };

  const handleWatermarkFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onChange({ ...style, enableWatermark: true, watermarkUrl: url });
  };

  const activePos = style.textPosition?.preset || 'center';
  const gradientStops = style.backgroundGradientStops || [
    { color: '#051c14', position: 0 },
    { color: '#0f3a2c', position: 1 },
  ];

  return (
    <div className="space-y-4">
      {/* 1. CURATED CREATOR LOOKS (Easy Upfront) */}
      <div className="md-surface-container p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5 m-0">
            <Wand2 className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Creator Looks</span>
          </h3>
          <button
            type="button"
            onClick={() => setShowAllPresets((v) => !v)}
            className="text-[11px] font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer"
          >
            {showAllPresets ? 'Show Fewer' : `All ${THEME_PRESETS.length} Presets`}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {CURATED_LOOK_IDS.map((item) => {
            const isActive =
              item.id === 'pure-visual'
                ? style.showLyrics === false
                : style.showLyrics !== false && style.themePreset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => applyCuratedLook(item.id)}
                aria-pressed={isActive}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  isActive
                    ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                }`}
              >
                <div className={`h-2 w-full rounded-full bg-gradient-to-r ${item.swatch} mb-2 border border-white/10`} />
                <div className="text-xs font-semibold leading-tight">{item.title}</div>
                <div className="text-[10px] opacity-75 mt-0.5 leading-tight">{item.subtitle}</div>
              </button>
            );
          })}
        </div>

        {showAllPresets && (
          <div className="pt-2.5 mt-2 border-t border-[var(--md-sys-color-outline-variant)] grid grid-cols-2 gap-2">
            {THEME_PRESETS.filter(
              (p) => !CURATED_LOOK_IDS.some((c) => c.id === p.id)
            ).map((preset) => {
              const isActive = style.showLyrics !== false && style.themePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyThemePreset(preset.id)}
                  aria-pressed={isActive}
                  className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                    isActive
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                  }`}
                >
                  <div className="text-[11px] font-semibold truncate">{preset.name}</div>
                  <div className="text-[10px] opacity-70 truncate">{preset.badge}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. EVERYDAY ESSENTIALS: Position, Size, Font, Quick Toggles */}
      <div className="md-surface-container p-4 space-y-3.5">
        <h3 className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5 m-0">
          <Type className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
          <span>Quick Adjustments</span>
        </h3>

        {style.showLyrics !== false && (
          <>
            <div>
              <span className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
                Text Placement
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['top', 'center', 'bottom'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setPositionPreset(pos)}
                    aria-pressed={activePos === pos}
                    className={`py-1.5 rounded-lg text-xs font-medium capitalize border transition cursor-pointer ${
                      activePos === pos
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                    }`}
                  >
                    {pos === 'center' ? 'Middle' : pos}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="quick-font-select" className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1">
                  Font
                </label>
                <select
                  id="quick-font-select"
                  value={style.fontFamily}
                  onChange={(e) => update('fontFamily', e.target.value)}
                  className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2.5 py-2 text-xs text-[var(--md-sys-color-on-surface)]"
                >
                  {FONTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <label htmlFor="quick-font-size" className="text-[var(--md-sys-color-on-surface-variant)] font-medium">
                    Text Size
                  </label>
                  <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
                    {style.fontSize}px
                  </span>
                </div>
                <input
                  id="quick-font-size"
                  type="range"
                  min={20}
                  max={140}
                  step={2}
                  value={style.fontSize}
                  onChange={(e) => update('fontSize', Number(e.target.value))}
                />
              </div>
            </div>
          </>
        )}

        {/* 1-Click Film Color Looks */}
        <div className="pt-2 border-t border-[var(--md-sys-color-outline-variant)]/60">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              Color Look
            </span>
            <span className="text-[10px] text-[var(--md-sys-color-primary)]">
              {COLOR_LOOK_PRESETS.find((c) => c.id === (style.colorLook || 'none'))?.label || 'Original'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {COLOR_LOOK_PRESETS.map((look) => {
              const active = (style.colorLook || 'none') === look.id;
              return (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => update('colorLook', look.id)}
                  aria-pressed={active}
                  title={look.description}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${look.swatch} shrink-0`} />
                  <span>{look.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-1 border-t border-[var(--md-sys-color-outline-variant)]/60">
          <span className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-2">
            Quick Polish
          </span>
          <div className="grid grid-cols-2 gap-2">
            {([
              { key: 'enableScrimOverlay', label: 'Dark Scrim', desc: 'Boosts text contrast' },
              { key: 'enableKenBurns', label: 'Photo Motion', desc: 'Gentle Ken Burns zoom' },
              { key: 'enableProgressBar', label: 'Progress Bar', desc: 'Social time bar' },
              { key: 'enableBeatSync', label: 'Beat Pulse', desc: 'Reacts to music' },
            ] as const).map((item) => {
              const on = Boolean(style[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => update(item.key, !on)}
                  aria-pressed={on}
                  className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                    on
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <div className="text-xs font-semibold leading-tight">{item.label}</div>
                  <div className="text-[10px] opacity-75 mt-0.5">{item.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. EXPLORE DEEP: 100% PARITY ADVANCED STYLING & PRO FX (Collapsed by default) */}
      <details className="md-surface-container overflow-hidden group">
        <summary className="px-4 py-3 flex items-center justify-between text-xs font-semibold text-[var(--md-sys-color-on-surface)] cursor-pointer hover:bg-[var(--md-sys-color-surface-container-high)] transition">
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Advanced Styling & Visual FX</span>
          </span>
          <ChevronDown className="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>

        <div className="px-3 pb-3 pt-2 space-y-2.5 border-t border-[var(--md-sys-color-outline-variant)]">
          {/* Sub-group A: Typography, Wrapping & Safe Margins */}
          <details className="rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden group/sub">
            <summary className="px-3 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--md-sys-color-on-surface)] cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>Typography, Layout & Wrapping</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open/sub:rotate-180" aria-hidden="true" />
            </summary>
            <div className="px-3 pb-3 pt-2 space-y-3 border-t border-[var(--md-sys-color-outline-variant)]/60 text-xs">
              {/* Alignment */}
              <div className="grid grid-cols-3 gap-1.5">
                {(['left', 'center', 'right'] as const).map((al) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => update('textAlign', al)}
                    aria-label={`Align ${al}`}
                    aria-pressed={style.textAlign === al}
                    className={`py-1.5 rounded-lg border flex justify-center cursor-pointer ${
                      style.textAlign === al
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {al === 'left' && <AlignLeft className="w-3.5 h-3.5" />}
                    {al === 'center' && <AlignCenter className="w-3.5 h-3.5" />}
                    {al === 'right' && <AlignRight className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Max Lines</span>
                    <span className="font-mono tabular-nums">{style.linesToShow}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    step={1}
                    value={style.linesToShow}
                    onChange={(e) => update('linesToShow', Number(e.target.value))}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Scale Multiplier</span>
                    <span className="font-mono tabular-nums">{(style.textPosition?.scale ?? 1.0).toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={style.textPosition?.scale ?? 1.0}
                    onChange={(e) => updateTextPosition({ scale: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Vertical Y</span>
                    <span className="font-mono tabular-nums">{Math.round(style.textPosition?.offsetYPercent ?? 50)}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={1}
                    value={style.textPosition?.offsetYPercent ?? 50}
                    onChange={(e) => updateTextPosition({ preset: 'custom', offsetYPercent: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Max Width</span>
                    <span className="font-mono tabular-nums">{style.lyricsMaxWidthPercent ?? 90}%</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={100}
                    step={2}
                    value={style.lyricsMaxWidthPercent ?? 90}
                    onChange={(e) => update('lyricsMaxWidthPercent', Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Letter Spacing</span>
                    <span className="font-mono tabular-nums">{style.letterSpacing ?? 0}px</span>
                  </div>
                  <input
                    type="range"
                    min={-10}
                    max={50}
                    step={1}
                    value={style.letterSpacing ?? 0}
                    onChange={(e) => update('letterSpacing', Number(e.target.value))}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Line Height</span>
                    <span className="font-mono tabular-nums">{(style.lineHeightMultiplier ?? 1.45).toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={3.0}
                    step={0.05}
                    value={style.lineHeightMultiplier ?? 1.45}
                    onChange={(e) => update('lineHeightMultiplier', Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Edge Safe Zone</span>
                    <span className="font-mono tabular-nums">{style.lyricsSafeZonePercent ?? 5}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={style.lyricsSafeZonePercent ?? 5}
                    onChange={(e) => update('lyricsSafeZonePercent', Number(e.target.value))}
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-1">Wrap Mode</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['word', 'char', 'none'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => update('lyricsWrapMode', mode)}
                        className={`py-1 rounded text-[10px] font-medium capitalize border cursor-pointer ${
                          (style.lyricsWrapMode ?? 'word') === mode
                            ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Text Transform */}
              <div className="grid grid-cols-4 gap-1.5">
                {([
                  { id: 'none', label: 'Normal' },
                  { id: 'uppercase', label: 'UPPER' },
                  { id: 'lowercase', label: 'lower' },
                  { id: 'capitalize', label: 'Title' },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => update('textTransform', t.id)}
                    className={`py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                      (style.textTransform ?? 'none') === t.id
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Perspective Fade, Active Line Zoom Pop, Hide Inactive */}
              <div className="space-y-2 pt-1 border-t border-[var(--md-sys-color-outline-variant)]/50">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => update('enableLinePerspectiveFade', !style.enableLinePerspectiveFade)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                      style.enableLinePerspectiveFade
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    Perspective Fade: {style.enableLinePerspectiveFade ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => update('enableFontWeightPop', !style.enableFontWeightPop)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                      style.enableFontWeightPop
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    Active Zoom Pop: {style.enableFontWeightPop ? 'On' : 'Off'}
                  </button>
                </div>

                {style.enableLinePerspectiveFade && (
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span>Perspective Fade Strength</span>
                      <span className="font-mono tabular-nums">{(style.perspectiveFadeStrength ?? 0.3).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.9}
                      step={0.05}
                      value={style.perspectiveFadeStrength ?? 0.3}
                      onChange={(e) => update('perspectiveFadeStrength', Number(e.target.value))}
                    />
                  </div>
                )}

                {style.enableFontWeightPop && (
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span>Active Line Scale</span>
                      <span className="font-mono tabular-nums">{(style.activeLineExtraScale ?? 1.1).toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={1.0}
                      max={1.5}
                      step={0.02}
                      value={style.activeLineExtraScale ?? 1.1}
                      onChange={(e) => update('activeLineExtraScale', Number(e.target.value))}
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => update('hideInactiveLyrics', !(style.hideInactiveLyrics ?? false))}
                  className={`w-full py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                    style.hideInactiveLyrics
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                  }`}
                >
                  Hide Text During Instrumental Gaps: {style.hideInactiveLyrics ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </details>

          {/* Sub-group B: Animations, Easing, Karaoke, Wave & Beat-Sync */}
          <details className="rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden group/sub">
            <summary className="px-3 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--md-sys-color-on-surface)] cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>Animations, Karaoke & Beat-Sync</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open/sub:rotate-180" aria-hidden="true" />
            </summary>
            <div className="px-3 pb-3 pt-2 space-y-3 border-t border-[var(--md-sys-color-outline-variant)]/60 text-xs">
              <div className="grid grid-cols-3 gap-1.5">
                {ANIMATIONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => update('animationType', a.id)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border cursor-pointer ${
                      style.animationType === a.id
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>

              {/* Dual-Color Karaoke (when karaoke selected) */}
              {style.animationType === 'karaoke' && (
                <div className="p-2.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium">Dual-Color Karaoke Wipe</span>
                    <button
                      type="button"
                      onClick={() => update('enableDualColorKaraoke', !style.enableDualColorKaraoke)}
                      className={`px-2.5 py-0.5 rounded text-[11px] border cursor-pointer ${
                        style.enableDualColorKaraoke
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                          : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)]'
                      }`}
                    >
                      {style.enableDualColorKaraoke ? 'On' : 'Off'}
                    </button>
                  </div>
                  {style.enableDualColorKaraoke && (
                    <label className="flex items-center justify-between text-[11px]">
                      <span>Secondary Wipe Color</span>
                      <input
                        type="color"
                        value={safeHex(style.karaokeSecondaryColor, '#ff6b6b')}
                        onChange={(e) => update('karaokeSecondaryColor', e.target.value)}
                        className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                      />
                    </label>
                  )}
                </div>
              )}

              {/* Wave controls (when wave selected) */}
              {style.animationType === 'wave' && (
                <div className="grid grid-cols-2 gap-3 p-2.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]">
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span>Wave Amp</span>
                      <span className="font-mono tabular-nums">{(style.waveAmplitude ?? 1.0).toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      value={style.waveAmplitude ?? 1.0}
                      onChange={(e) => update('waveAmplitude', Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px]">
                      <span>Wave Speed</span>
                      <span className="font-mono tabular-nums">{(style.waveSpeed ?? 1.0).toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      value={style.waveSpeed ?? 1.0}
                      onChange={(e) => update('waveSpeed', Number(e.target.value))}
                    />
                  </div>
                </div>
              )}

              <div>
                <span className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-1">Easing Curve</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {CURVES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => update('motionCurve', c.id)}
                      className={`py-1 px-2 rounded-md text-[11px] border cursor-pointer ${
                        (style.motionCurve || 'smooth') === c.id
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-1">Animation Speed</span>
                  <div className="grid grid-cols-2 gap-1">
                    {(['slow', 'normal', 'fast', 'instant'] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => update('animationSpeed', sp)}
                        className={`py-1 rounded text-[10px] capitalize border cursor-pointer ${
                          (style.animationSpeed ?? 'normal') === sp
                            ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                        }`}
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-1">Line Transition</span>
                  <div className="grid grid-cols-2 gap-1">
                    {(['instant', 'dissolve', 'zoom-in', 'wipe-right'] as const).map((tr) => (
                      <button
                        key={tr}
                        type="button"
                        onClick={() => update('lineTransitionStyle', tr)}
                        className={`py-1 rounded text-[10px] capitalize border cursor-pointer ${
                          (style.lineTransitionStyle ?? 'dissolve') === tr
                            ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                        }`}
                      >
                        {tr}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--md-sys-color-outline-variant)]/40">
                <button
                  type="button"
                  onClick={() => update('enableStaggeredEntrance', !style.enableStaggeredEntrance)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                    style.enableStaggeredEntrance
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                  }`}
                >
                  Stagger: {style.enableStaggeredEntrance ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => update('enableTickerMode', !style.enableTickerMode)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                    style.enableTickerMode
                      ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                  }`}
                >
                  Ticker: {style.enableTickerMode ? 'On' : 'Off'}
                </button>
              </div>

              {style.enableStaggeredEntrance && (
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span>Stagger Delay</span>
                    <span className="font-mono tabular-nums">{style.staggerDelayMs ?? 80}ms</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={300}
                    step={10}
                    value={style.staggerDelayMs ?? 80}
                    onChange={(e) => update('staggerDelayMs', Number(e.target.value))}
                  />
                </div>
              )}

              {style.enableTickerMode && (
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span>Ticker Scroll Speed</span>
                    <span className="font-mono tabular-nums">{style.tickerSpeed ?? 80}px/s</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={200}
                    step={5}
                    value={style.tickerSpeed ?? 80}
                    onChange={(e) => update('tickerSpeed', Number(e.target.value))}
                  />
                </div>
              )}

              {/* Full Beat Sync Controls */}
              {style.enableBeatSync && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/50">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-primary)]">
                      <Radio className="w-3 h-3" /> Beat Sync Target & Sensitivity
                    </span>
                    <span className="font-mono tabular-nums">{(style.beatSyncSensitivity ?? 1.0).toFixed(1)}x</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['lyrics', 'background', 'both'] as const).map((target) => (
                      <button
                        key={target}
                        type="button"
                        onClick={() => update('beatSyncTarget', target)}
                        className={`py-1 rounded text-[10px] capitalize border cursor-pointer ${
                          (style.beatSyncTarget ?? 'lyrics') === target
                            ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                        }`}
                      >
                        {target}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={3.0}
                    step={0.1}
                    value={style.beatSyncSensitivity ?? 1.0}
                    onChange={(e) => update('beatSyncSensitivity', Number(e.target.value))}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => update('enableBeatBackgroundPulse', !style.enableBeatBackgroundPulse)}
                      className={`py-1 rounded-md text-[11px] border cursor-pointer ${
                        style.enableBeatBackgroundPulse
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                      }`}
                    >
                      BG Pulse: {style.enableBeatBackgroundPulse ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => update('enableBeatShake', !style.enableBeatShake)}
                      className={`py-1 rounded-md text-[11px] border cursor-pointer ${
                        style.enableBeatShake
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                      }`}
                    >
                      Shake: {style.enableBeatShake ? 'On' : 'Off'}
                    </button>
                  </div>
                  {style.enableBeatBackgroundPulse && (
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span>Pulse Intensity</span>
                        <span className="font-mono tabular-nums">{(style.beatPulseIntensity ?? 0.05).toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.01}
                        max={0.15}
                        step={0.01}
                        value={style.beatPulseIntensity ?? 0.05}
                        onChange={(e) => update('beatPulseIntensity', Number(e.target.value))}
                      />
                    </div>
                  )}
                  {style.enableBeatShake && (
                    <div>
                      <div className="flex justify-between text-[11px]">
                        <span>Shake Intensity</span>
                        <span className="font-mono tabular-nums">{style.beatShakeIntensity ?? 5}px</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={20}
                        step={1}
                        value={style.beatShakeIntensity ?? 5}
                        onChange={(e) => update('beatShakeIntensity', Number(e.target.value))}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </details>

          {/* Sub-group C: Colors, Shadows, Gradient Text, Scrim, Pills & Subtitle Box */}
          <details className="rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden group/sub">
            <summary className="px-3 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--md-sys-color-on-surface)] cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>Colors, Shadows, Pills & Scrim</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open/sub:rotate-180" aria-hidden="true" />
            </summary>
            <div className="px-3 pb-3 pt-2 space-y-3 border-t border-[var(--md-sys-color-outline-variant)]/60 text-xs">
              <div className="grid grid-cols-2 gap-2">
                {([
                  { key: 'textColor', label: 'Base Text', fb: '#ffffff' },
                  { key: 'activeTextColor', label: 'Active Fill', fb: '#fbbf24' },
                  { key: 'strokeColor', label: 'Outline', fb: '#000000' },
                  { key: 'glowColor', label: 'Glow', fb: '#f59e0b' },
                ] as const).map(({ key, label, fb }) => (
                  <label key={key} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] cursor-pointer">
                    <span className="text-[11px]">{label}</span>
                    <input
                      type="color"
                      value={safeHex(style[key], fb)}
                      onChange={(e) => update(key, e.target.value)}
                      className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Outline Width</span>
                    <span className="font-mono tabular-nums">{style.strokeWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    step={0.5}
                    value={style.strokeWidth}
                    onChange={(e) => update('strokeWidth', Number(e.target.value))}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>Glow Strength</span>
                    <span className="font-mono tabular-nums">{style.glowIntensity}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={2}
                    value={style.glowIntensity}
                    onChange={(e) => update('glowIntensity', Number(e.target.value))}
                  />
                </div>
              </div>

              {/* Drop Shadow & Shadow Spread */}
              <div className="space-y-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium">Drop Shadow & Spread</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      title="Drop shadow color"
                      value={safeHex(style.dropShadowColor, '#000000')}
                      onChange={(e) => update('dropShadowColor', e.target.value)}
                      className="w-5 h-5 rounded border border-white/20 bg-transparent cursor-pointer"
                    />
                    <input
                      type="color"
                      title="Shadow spread color"
                      value={safeHex(style.shadowSpreadColor, '#000000')}
                      onChange={(e) => update('shadowSpreadColor', e.target.value)}
                      className="w-5 h-5 rounded border border-white/20 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[10px]">
                      <span>Shadow Blur</span>
                      <span className="font-mono">{style.dropShadowBlur ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={30}
                      step={1}
                      value={style.dropShadowBlur ?? 0}
                      onChange={(e) => update('dropShadowBlur', Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px]">
                      <span>Spread Layers</span>
                      <span className="font-mono">{style.shadowSpreadLayers ?? 1}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      step={1}
                      value={style.shadowSpreadLayers ?? 1}
                      onChange={(e) => update('shadowSpreadLayers', Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px]">
                      <span>Offset X</span>
                      <span className="font-mono">{style.dropShadowOffsetX ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={-20}
                      max={20}
                      step={1}
                      value={style.dropShadowOffsetX ?? 0}
                      onChange={(e) => update('dropShadowOffsetX', Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px]">
                      <span>Offset Y</span>
                      <span className="font-mono">{style.dropShadowOffsetY ?? 2}px</span>
                    </div>
                    <input
                      type="range"
                      min={-20}
                      max={20}
                      step={1}
                      value={style.dropShadowOffsetY ?? 2}
                      onChange={(e) => update('dropShadowOffsetY', Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {/* Gradient Text */}
              <div className="space-y-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium">Gradient Text Fill</span>
                  <button
                    type="button"
                    onClick={() => update('enableGradientText', !style.enableGradientText)}
                    className={`px-2.5 py-0.5 rounded text-[11px] border cursor-pointer ${
                      style.enableGradientText
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                    }`}
                  >
                    {style.enableGradientText ? 'On' : 'Off'}
                  </button>
                </div>
                {style.enableGradientText && (
                  <div className="grid grid-cols-3 gap-2 items-center">
                    <label className="flex items-center gap-1 text-[10px]">
                      <span>From</span>
                      <input
                        type="color"
                        value={safeHex(style.gradientTextFrom, '#fbbf24')}
                        onChange={(e) => update('gradientTextFrom', e.target.value)}
                        className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[10px]">
                      <span>To</span>
                      <input
                        type="color"
                        value={safeHex(style.gradientTextTo, '#f43f5e')}
                        onChange={(e) => update('gradientTextTo', e.target.value)}
                        className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                      />
                    </label>
                    <div>
                      <div className="text-[10px] font-mono text-right">{style.gradientTextAngle ?? 0}°</div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        step={15}
                        value={style.gradientTextAngle ?? 0}
                        onChange={(e) => update('gradientTextAngle', Number(e.target.value))}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Karaoke Pill & Full Subtitle Box */}
              <div className="space-y-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => update('enableActiveLineBackground', !style.enableActiveLineBackground)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                      style.enableActiveLineBackground
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                    }`}
                  >
                    Caption Pill: {style.enableActiveLineBackground ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => update('enableSubtitleBox', !style.enableSubtitleBox)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                      style.enableSubtitleBox
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                    }`}
                  >
                    Subtitle Box: {style.enableSubtitleBox ? 'On' : 'Off'}
                  </button>
                </div>

                {style.enableActiveLineBackground && (
                  <div className="p-2.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span>Pill Color & Opacity</span>
                      <input
                        type="color"
                        value={safeHex(style.activePillColor, '#000000')}
                        onChange={(e) => update('activePillColor', e.target.value)}
                        className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[10px]"><span>Opacity</span><span>{Math.round((style.activePillOpacity ?? 0.5) * 100)}%</span></div>
                        <input type="range" min={0} max={1} step={0.05} value={style.activePillOpacity ?? 0.5} onChange={(e) => update('activePillOpacity', Number(e.target.value))} />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px]"><span>Radius</span><span>{style.activePillBorderRadius ?? 20}px</span></div>
                        <input type="range" min={0} max={50} step={2} value={style.activePillBorderRadius ?? 20} onChange={(e) => update('activePillBorderRadius', Number(e.target.value))} />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px]"><span>Pad X</span><span>{style.activePillPaddingX ?? 24}px</span></div>
                        <input type="range" min={8} max={80} step={2} value={style.activePillPaddingX ?? 24} onChange={(e) => update('activePillPaddingX', Number(e.target.value))} />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px]"><span>Pad Y</span><span>{style.activePillPaddingY ?? 12}px</span></div>
                        <input type="range" min={4} max={40} step={2} value={style.activePillPaddingY ?? 12} onChange={(e) => update('activePillPaddingY', Number(e.target.value))} />
                      </div>
                    </div>
                  </div>
                )}

                {style.enableSubtitleBox && (
                  <div className="p-2.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span>Subtitle Box Color</span>
                      <input
                        type="color"
                        value={safeHex(style.subtitleBoxColor, '#000000')}
                        onChange={(e) => update('subtitleBoxColor', e.target.value)}
                        className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[10px]"><span>Opacity</span><span>{Math.round((style.subtitleBoxOpacity ?? 0.6) * 100)}%</span></div>
                        <input type="range" min={0.1} max={1} step={0.05} value={style.subtitleBoxOpacity ?? 0.6} onChange={(e) => update('subtitleBoxOpacity', Number(e.target.value))} />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px]"><span>Radius</span><span>{style.subtitleBoxBorderRadius ?? 16}px</span></div>
                        <input type="range" min={0} max={40} step={2} value={style.subtitleBoxBorderRadius ?? 16} onChange={(e) => update('subtitleBoxBorderRadius', Number(e.target.value))} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Full Cinema Scrim Controls */}
              {style.enableScrimOverlay && (
                <div className="space-y-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium">Cinema Scrim Shape & Tint</span>
                    <input
                      type="color"
                      value={safeHex(style.scrimColor, '#000000')}
                      onChange={(e) => update('scrimColor', e.target.value)}
                      className="w-5 h-5 rounded border border-white/20 bg-transparent cursor-pointer"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {([
                      { id: 'bottom-fade', label: 'Bottom Fade' },
                      { id: 'top-fade', label: 'Top Fade' },
                      { id: 'center-band', label: 'Center Band' },
                      { id: 'horizontal-split', label: 'Half Split' },
                    ] as const).map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => update('scrimType', sc.id)}
                        className={`py-1 rounded text-[10px] border cursor-pointer ${
                          (style.scrimType || 'bottom-fade') === sc.id
                            ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                        }`}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px]"><span>Opacity</span><span>{Math.round((style.scrimOpacity ?? 0.75) * 100)}%</span></div>
                      <input type="range" min={0.1} max={1} step={0.05} value={style.scrimOpacity ?? 0.75} onChange={(e) => update('scrimOpacity', Number(e.target.value))} />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px]"><span>Height</span><span>{style.scrimHeightPercent ?? 50}%</span></div>
                      <input type="range" min={20} max={100} step={5} value={style.scrimHeightPercent ?? 50} onChange={(e) => update('scrimHeightPercent', Number(e.target.value))} />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px]"><span>Feather</span><span>{style.scrimFeatherPercent ?? 50}%</span></div>
                      <input type="range" min={10} max={100} step={5} value={style.scrimFeatherPercent ?? 50} onChange={(e) => update('scrimFeatherPercent', Number(e.target.value))} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => update('scrimOnlyWhenLyricsActive', !style.scrimOnlyWhenLyricsActive)}
                    className={`w-full py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                      style.scrimOnlyWhenLyricsActive
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                    }`}
                  >
                    Auto-Hide Scrim on Instrumental Breaks: {style.scrimOnlyWhenLyricsActive ? 'On' : 'Off'}
                  </button>
                </div>
              )}
            </div>
          </details>

          {/* Sub-group D: Background Type, Gradients, Tint, Transform & Retro FX */}
          <details className="rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden group/sub">
            <summary className="px-3 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--md-sys-color-on-surface)] cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>Background, Aurora/Gradients & FX</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open/sub:rotate-180" aria-hidden="true" />
            </summary>
            <div className="px-3 pb-3 pt-2 space-y-3 border-t border-[var(--md-sys-color-outline-variant)]/60 text-xs">
              {/* Background Type */}
              <div>
                <span className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-1">Fallback Background Mode</span>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'image', label: 'Media' },
                    { id: 'color', label: 'Solid' },
                    { id: 'gradient', label: 'Gradient' },
                    { id: 'animated-aurora', label: 'Aurora' },
                    { id: 'animated-nebula', label: 'Nebula' },
                    { id: 'video', label: 'Video' },
                  ] as const).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => update('backgroundType', bg.id)}
                      className={`py-1 rounded text-[10px] border cursor-pointer ${
                        style.backgroundType === bg.id
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                      }`}
                    >
                      {bg.label}
                    </button>
                  ))}
                </div>
              </div>

              {style.backgroundType === 'color' && (
                <label className="flex items-center justify-between p-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)]">
                  <span className="text-[11px]">Solid Background Color</span>
                  <input
                    type="color"
                    value={safeHex(style.backgroundColor, '#0c0e12')}
                    onChange={(e) => update('backgroundColor', e.target.value)}
                    className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                  />
                </label>
              )}

              {style.backgroundType === 'gradient' && (
                <div className="p-2.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span>Gradient Angle & Hue Shift</span>
                    <span className="font-mono">{style.backgroundGradientAngle ?? 135}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={15}
                    value={style.backgroundGradientAngle ?? 135}
                    onChange={(e) => update('backgroundGradientAngle', Number(e.target.value))}
                  />
                  <div className="flex items-center gap-2">
                    {gradientStops.map((stop, sIdx) => (
                      <input
                        key={sIdx}
                        type="color"
                        value={safeHex(stop.color, '#0f3a2c')}
                        onChange={(e) => {
                          const next = gradientStops.map((st, i) => (i === sIdx ? { ...st, color: e.target.value } : st));
                          update('backgroundGradientStops', next);
                        }}
                        className="w-7 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => update('enableGradientHueShift', !style.enableGradientHueShift)}
                      className={`ml-auto px-2 py-1 rounded text-[10px] border cursor-pointer ${
                        style.enableGradientHueShift
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                          : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)]'
                      }`}
                    >
                      Hue Cycle: {style.enableGradientHueShift ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
              )}

              {/* Dim, Blur, Color Tint */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>BG Dim</span>
                    <span className="font-mono tabular-nums">{Math.round((style.backgroundDarken ?? 0.3) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.85}
                    step={0.05}
                    value={style.backgroundDarken ?? 0.3}
                    onChange={(e) => update('backgroundDarken', Number(e.target.value))}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span>BG Blur</span>
                    <span className="font-mono tabular-nums">{style.backgroundBlur ?? 0}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={1}
                    value={style.backgroundBlur ?? 0}
                    onChange={(e) => update('backgroundBlur', Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <div className="flex justify-between text-[11px]">
                    <span>Color Tint</span>
                    <span className="font-mono">{Math.round((style.backgroundTintAmount ?? 0) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.8}
                    step={0.05}
                    value={style.backgroundTintAmount ?? 0}
                    onChange={(e) => update('backgroundTintAmount', Number(e.target.value))}
                  />
                </div>
                <input
                  type="color"
                  title="Background tint color"
                  value={safeHex(style.backgroundTintColor, '#0ea5e9')}
                  onChange={(e) => update('backgroundTintColor', e.target.value)}
                  className="w-7 h-7 rounded border border-white/20 bg-transparent cursor-pointer shrink-0"
                />
              </div>

              {/* Global Background Zoom / Pan */}
              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[var(--md-sys-color-outline-variant)]/40">
                <div>
                  <div className="text-[10px]">Zoom {(style.backgroundTransform?.scale ?? 1).toFixed(1)}x</div>
                  <input type="range" min={0.5} max={2.5} step={0.05} value={style.backgroundTransform?.scale ?? 1} onChange={(e) => updateBgTransform({ scale: Number(e.target.value) })} />
                </div>
                <div>
                  <div className="text-[10px]">Pan X {style.backgroundTransform?.offsetXPercent ?? 0}%</div>
                  <input type="range" min={-50} max={50} step={2} value={style.backgroundTransform?.offsetXPercent ?? 0} onChange={(e) => updateBgTransform({ offsetXPercent: Number(e.target.value) })} />
                </div>
                <div>
                  <div className="text-[10px]">Pan Y {style.backgroundTransform?.offsetYPercent ?? 0}%</div>
                  <input type="range" min={-50} max={50} step={2} value={style.backgroundTransform?.offsetYPercent ?? 0} onChange={(e) => updateBgTransform({ offsetYPercent: Number(e.target.value) })} />
                </div>
              </div>

              {/* Cinema & Retro FX Toggles */}
              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { key: 'enableVignette', label: 'Vignette' },
                  { key: 'enableLetterbox', label: 'Cinema Bars' },
                  { key: 'enableAudioSpectrum', label: 'Audio Bars' },
                  { key: 'enableParticles', label: 'Starfield' },
                  { key: 'enableScanlines', label: 'CRT Retro' },
                  { key: 'enableHalftone', label: 'Halftone' },
                ] as const).map(({ key, label }) => {
                  const on = Boolean(style[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => update(key, !on)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] border cursor-pointer ${
                        on
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                      }`}
                    >
                      {label}: {on ? 'On' : 'Off'}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--md-sys-color-outline-variant)]/40">
                {onBgUpload && (
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium cursor-pointer hover:border-[var(--md-sys-color-outline)]">
                    <ImageIcon className="w-3 h-3" aria-hidden="true" />
                    <span>Add BG Media</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onBgUpload(file);
                      }}
                      className="hidden"
                    />
                  </label>
                )}

                <button
                  type="button"
                  onClick={disableAllMotionFx}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-400/40 text-rose-300 hover:bg-rose-500/10 text-[11px] font-medium cursor-pointer ml-auto"
                >
                  <VideoOff className="w-3 h-3" aria-hidden="true" />
                  <span>Stop All Motion</span>
                </button>
              </div>
            </div>
          </details>

          {/* Sub-group E: Watermark / Logo, Pulse Glow Ring & Line Prefix */}
          <details className="rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden group/sub">
            <summary className="px-3 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--md-sys-color-on-surface)] cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Stamp className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>Watermark Logo, Glow Ring & Prefix</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open/sub:rotate-180" aria-hidden="true" />
            </summary>
            <div className="px-3 pb-3 pt-2 space-y-3 border-t border-[var(--md-sys-color-outline-variant)]/60 text-xs">
              {/* Watermark */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium">Logo / Watermark</span>
                  <button
                    type="button"
                    onClick={() => update('enableWatermark', !style.enableWatermark)}
                    className={`px-2.5 py-0.5 rounded text-[11px] border cursor-pointer ${
                      style.enableWatermark
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                    }`}
                  >
                    {style.enableWatermark ? 'On' : 'Off'}
                  </button>
                </div>
                {style.enableWatermark && (
                  <div className="space-y-2 p-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)]">
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={style.watermarkUrl || ''}
                        onChange={(e) => update('watermarkUrl', e.target.value)}
                        placeholder="Logo image URL…"
                        className="flex-1 min-w-0 rounded bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2 py-1 text-[11px]"
                      />
                      <label className="px-2 py-1 rounded bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[11px] cursor-pointer shrink-0">
                        Upload
                        <input type="file" accept="image/*" onChange={handleWatermarkFile} className="hidden" />
                      </label>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => update('watermarkPosition', pos)}
                          className={`py-1 rounded text-[9px] border cursor-pointer ${
                            (style.watermarkPosition ?? 'bottom-right') === pos
                              ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                              : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)]'
                          }`}
                        >
                          {pos.replace('top-', 'T-').replace('bottom-', 'B-')}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px]">Opacity {Math.round((style.watermarkOpacity ?? 0.7) * 100)}%</div>
                        <input type="range" min={0.1} max={1} step={0.05} value={style.watermarkOpacity ?? 0.7} onChange={(e) => update('watermarkOpacity', Number(e.target.value))} />
                      </div>
                      <div>
                        <div className="text-[10px]">Size {style.watermarkSizePercent ?? 12}%</div>
                        <input type="range" min={5} max={30} step={1} value={style.watermarkSizePercent ?? 12} onChange={(e) => update('watermarkSizePercent', Number(e.target.value))} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Pulse Glow Ring */}
              <div className="space-y-1.5 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium">Pulse Glow Ring</span>
                  <button
                    type="button"
                    onClick={() => update('enablePulseGlowRing', !style.enablePulseGlowRing)}
                    className={`px-2.5 py-0.5 rounded text-[11px] border cursor-pointer ${
                      style.enablePulseGlowRing
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                    }`}
                  >
                    {style.enablePulseGlowRing ? 'On' : 'Off'}
                  </button>
                </div>
                {style.enablePulseGlowRing && (
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={safeHex(style.pulseGlowRingColor, '#fbbf24')}
                      onChange={(e) => update('pulseGlowRingColor', e.target.value)}
                      className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="flex justify-between text-[10px]">
                        <span>Ring Speed</span>
                        <span className="font-mono">{(style.pulseGlowRingSpeed ?? 1.5).toFixed(1)}x</span>
                      </div>
                      <input type="range" min={0.5} max={3.0} step={0.1} value={style.pulseGlowRingSpeed ?? 1.5} onChange={(e) => update('pulseGlowRingSpeed', Number(e.target.value))} />
                    </div>
                  </div>
                )}
              </div>

              {/* Lyric Line Prefix Symbol */}
              <div className="space-y-1.5 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium">Lyric Line Prefix Symbol</span>
                  <button
                    type="button"
                    onClick={() => update('enableLinePrefix', !style.enableLinePrefix)}
                    className={`px-2.5 py-0.5 rounded text-[11px] border cursor-pointer ${
                      style.enableLinePrefix
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                    }`}
                  >
                    {style.enableLinePrefix ? 'On' : 'Off'}
                  </button>
                </div>
                {style.enableLinePrefix && (
                  <div className="flex items-center gap-1.5">
                    {['♪', '♫', '★', '✦', '•'].map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => update('linePrefixEmoji', sym)}
                        className={`px-2 py-1 rounded text-xs border cursor-pointer ${
                          (style.linePrefixEmoji || '♪') === sym
                            ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
                        }`}
                      >
                        {sym}
                      </button>
                    ))}
                    <input
                      type="text"
                      maxLength={4}
                      value={style.linePrefixEmoji || '♪'}
                      onChange={(e) => update('linePrefixEmoji', e.target.value)}
                      className="w-12 rounded bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-1.5 py-1 text-center text-xs"
                    />
                  </div>
                )}
              </div>
            </div>
          </details>

          <div className="flex items-center justify-between px-1 pt-1 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
            <span className="inline-flex items-center gap-1">
              <Activity className="w-3 h-3" aria-hidden="true" />
              All pro effects render identically in 4K MP4 export
            </span>
            <Sparkles className="w-3 h-3 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
          </div>
        </div>
      </details>
    </div>
  );
};
