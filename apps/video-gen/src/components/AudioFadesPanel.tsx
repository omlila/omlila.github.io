import React from 'react';
import {
  Music,
  Upload,
  SlidersHorizontal,
  ChevronDown,
  Scissors,
  Sparkles,
  SunMoon,
  Volume2,
  Layers,
} from 'lucide-react';
import type { MediaSequenceItem, SceneTransitionType, StyleConfig } from '../types';
import { SAMPLE_PRESETS } from '../data/samplePresets';
import { getEffectiveTimeWindow } from '../utils/studioTimeline';

interface AudioFadesPanelProps {
  audioName: string;
  duration: number;
  style: StyleConfig;
  mediaItems: MediaSequenceItem[];
  onUploadAudio: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectDemoPreset: (presetId: string) => void;
  onUpdateStyle: (updater: (prev: StyleConfig) => StyleConfig) => void;
  onUpdateMediaItems: (items: MediaSequenceItem[]) => void;
}

const FADE_OPTIONS = [0, 1, 2, 3];

function fmtSec(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const AudioFadesPanel: React.FC<AudioFadesPanelProps> = ({
  audioName,
  duration,
  style,
  mediaItems,
  onUploadAudio,
  onSelectDemoPreset,
  onUpdateStyle,
  onUpdateMediaItems,
}) => {
  const safeDuration = Math.max(2, duration || 24);
  const win = getEffectiveTimeWindow(safeDuration, style.clipRange);

  const setFade = (
    field: 'videoFadeInSec' | 'videoFadeOutSec' | 'audioFadeInSec' | 'audioFadeOutSec',
    sec: number
  ) => {
    onUpdateStyle((prev) => ({ ...prev, [field]: sec }));
  };

  const applyCinemaFades = () => {
    onUpdateStyle((prev) => ({
      ...prev,
      videoFadeInSec: 1,
      videoFadeOutSec: 2,
      audioFadeInSec: 1,
      audioFadeOutSec: 2,
    }));
  };

  const applyReelRangePreset = (lenSec: number | 'custom' | null) => {
    if (lenSec === null) {
      onUpdateStyle((prev) => ({
        ...prev,
        clipRange: { enabled: false, startSec: 0, endSec: safeDuration },
      }));
      return;
    }
    if (lenSec === 'custom') {
      const start = win.isClipped ? win.startSec : Number((safeDuration * 0.1).toFixed(1));
      const end = win.isClipped ? win.endSec : Number(Math.max(start + 2, safeDuration * 0.8).toFixed(1));
      onUpdateStyle((prev) => ({
        ...prev,
        clipRange: { enabled: true, startSec: start, endSec: Math.min(safeDuration, end) },
      }));
      return;
    }
    const start = win.isClipped ? Math.min(win.startSec, Math.max(0, safeDuration - lenSec)) : 0;
    const end = Math.min(safeDuration, start + lenSec);
    onUpdateStyle((prev) => ({
      ...prev,
      clipRange: { enabled: true, startSec: Number(start.toFixed(1)), endSec: Number(end.toFixed(1)) },
    }));
  };

  const slideRangeStart = (newStart: number) => {
    const span = Math.max(1, win.durationSec);
    const clampedStart = Math.max(0, Math.min(Math.max(0, safeDuration - span), newStart));
    const clampedEnd = Math.min(safeDuration, clampedStart + span);
    onUpdateStyle((prev) => ({
      ...prev,
      clipRange: {
        enabled: true,
        startSec: Number(clampedStart.toFixed(1)),
        endSec: Number(clampedEnd.toFixed(1)),
      },
    }));
  };

  const updateRangeEdge = (edge: 'startSec' | 'endSec', val: number) => {
    const curStart = win.isClipped ? win.startSec : 0;
    const curEnd = win.isClipped ? win.endSec : safeDuration;
    if (edge === 'startSec') {
      const clampedStart = Math.max(0, Math.min(curEnd - 2, val));
      onUpdateStyle((prev) => ({
        ...prev,
        clipRange: { enabled: true, startSec: Number(clampedStart.toFixed(1)), endSec: curEnd },
      }));
    } else {
      const clampedEnd = Math.min(safeDuration, Math.max(curStart + 2, val));
      onUpdateStyle((prev) => ({
        ...prev,
        clipRange: { enabled: true, startSec: curStart, endSec: Number(clampedEnd.toFixed(1)) },
      }));
    }
  };

  const applyTransitionAll = (type: SceneTransitionType) => {
    onUpdateStyle((prev) => ({ ...prev, sequenceTransitionType: type }));
    onUpdateMediaItems(mediaItems.map((m) => ({ ...m, transitionType: type })));
  };

  const applyMotionAll = (direction: 'forward' | 'reverse' | 'ping-pong') => {
    onUpdateMediaItems(
      mediaItems.map((m) => (m.type === 'video' ? { ...m, playbackDirection: direction } : m))
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. FADE IN / FADE OUT (Video & Audio Together) */}
      <div className="md-surface-container p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5 m-0">
            <SunMoon className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Fade In & Fade Out</span>
          </h3>
          <button
            type="button"
            onClick={applyCinemaFades}
            className="text-[11px] font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer inline-flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>Smooth Preset</span>
          </button>
        </div>

        {/* Video Fades */}
        <div className="space-y-2.5">
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">Video Fade In (from black)</span>
              <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                {(style.videoFadeInSec ?? 0) === 0 ? 'Off' : `${style.videoFadeInSec}s`}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {FADE_OPTIONS.map((sec) => {
                const active = Math.abs((style.videoFadeInSec ?? 0) - sec) < 0.3;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setFade('videoFadeInSec', sec)}
                    className={`py-1.5 rounded-lg text-xs font-mono tabular-nums border cursor-pointer ${
                      active
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">Video Fade Out (to black)</span>
              <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                {(style.videoFadeOutSec ?? 0) === 0 ? 'Off' : `${style.videoFadeOutSec}s`}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {FADE_OPTIONS.map((sec) => {
                const active = Math.abs((style.videoFadeOutSec ?? 0) - sec) < 0.3;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setFade('videoFadeOutSec', sec)}
                    className={`py-1.5 rounded-lg text-xs font-mono tabular-nums border cursor-pointer ${
                      active
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Audio Fades */}
        <div className="space-y-2.5 pt-2.5 border-t border-[var(--md-sys-color-outline-variant)]/60">
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[var(--md-sys-color-on-surface-variant)] inline-flex items-center gap-1">
                <Volume2 className="w-3 h-3" aria-hidden="true" />
                Audio Fade In
              </span>
              <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                {(style.audioFadeInSec ?? 0) === 0 ? 'Off' : `${style.audioFadeInSec}s`}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {FADE_OPTIONS.map((sec) => {
                const active = Math.abs((style.audioFadeInSec ?? 0) - sec) < 0.3;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setFade('audioFadeInSec', sec)}
                    className={`py-1.5 rounded-lg text-xs font-mono tabular-nums border cursor-pointer ${
                      active
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[var(--md-sys-color-on-surface-variant)] inline-flex items-center gap-1">
                <Volume2 className="w-3 h-3" aria-hidden="true" />
                Audio Fade Out
              </span>
              <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                {(style.audioFadeOutSec ?? 0) === 0 ? 'Off' : `${style.audioFadeOutSec}s`}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {FADE_OPTIONS.map((sec) => {
                const active = Math.abs((style.audioFadeOutSec ?? 0) - sec) < 0.3;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setFade('audioFadeOutSec', sec)}
                    className={`py-1.5 rounded-lg text-xs font-mono tabular-nums border cursor-pointer ${
                      active
                        ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 2. REEL / SHORTS HIGHLIGHT WINDOW */}
      <div className="md-surface-container p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5 m-0">
            <Scissors className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Reel / Highlight Range</span>
          </h3>
          <span className="text-[11px] font-mono tabular-nums text-[var(--md-sys-color-primary)]">
            {win.durationSec.toFixed(1)}s
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {([
            { label: 'Full', sec: null },
            { label: '15s', sec: 15 },
            { label: '30s', sec: 30 },
            { label: '60s', sec: 60 },
            { label: 'Trim', sec: 'custom' },
          ] as const).map((opt) => {
            const disabled = typeof opt.sec === 'number' && safeDuration < opt.sec + 0.5;
            const active =
              opt.sec === null
                ? !win.isClipped
                : opt.sec === 'custom'
                ? win.isClipped &&
                  Math.abs(win.durationSec - 15) >= 0.8 &&
                  Math.abs(win.durationSec - 30) >= 0.8 &&
                  Math.abs(win.durationSec - 60) >= 0.8
                : win.isClipped && Math.abs(win.durationSec - opt.sec) < 0.8;
            return (
              <button
                key={opt.label}
                type="button"
                disabled={disabled}
                onClick={() => applyReelRangePreset(opt.sec)}
                className={`py-1.5 rounded-lg text-xs font-medium border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {win.isClipped && (
          <div className="space-y-2.5 pt-1">
            {safeDuration - win.durationSec > 0.4 && (
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-[var(--md-sys-color-on-surface-variant)]">
                    Slide {win.durationSec.toFixed(1)}s Window
                  </span>
                  <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                    {fmtSec(win.startSec)} – {fmtSec(win.endSec)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, Number((safeDuration - win.durationSec).toFixed(1)))}
                  step={0.1}
                  value={win.startSec}
                  onChange={(e) => slideRangeStart(Number(e.target.value))}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-[var(--md-sys-color-on-surface-variant)]">Start</span>
                  <span className="font-mono tabular-nums">{fmtSec(win.startSec)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, safeDuration - 1)}
                  step={0.1}
                  value={win.startSec}
                  onChange={(e) => updateRangeEdge('startSec', Number(e.target.value))}
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-[var(--md-sys-color-on-surface-variant)]">End</span>
                  <span className="font-mono tabular-nums">{fmtSec(win.endSec)}</span>
                </div>
                <input
                  type="range"
                  min={Math.min(safeDuration, win.startSec + 1)}
                  max={safeDuration}
                  step={0.1}
                  value={win.endSec}
                  onChange={(e) => updateRangeEdge('endSec', Number(e.target.value))}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. AUDIO TRACK & DEMO SAMPLES */}
      <div className="md-surface-container p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Music className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] truncate">
              {audioName}
            </span>
          </div>
          <label className="md-button-outlined !py-1 !px-2.5 !text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer">
            <Upload className="w-3 h-3" aria-hidden="true" />
            <span>Upload</span>
            <input
              type="file"
              accept="audio/*,.wav,.mp3,.aac,.flac,.m4a,.ogg"
              onChange={onUploadAudio}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectDemoPreset(preset.id)}
              className="px-2.5 py-1 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] text-[11px] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer transition"
            >
              Demo: {preset.title}
            </button>
          ))}
        </div>
      </div>

      {/* 4. EXPLORE DEEP: GLOBAL SEQUENCE & TRANSITION DEFAULTS */}
      <details className="md-surface-container overflow-hidden group">
        <summary className="px-4 py-3 flex items-center justify-between text-xs font-semibold text-[var(--md-sys-color-on-surface)] cursor-pointer hover:bg-[var(--md-sys-color-surface-container-high)] transition">
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Sequence & Transition Defaults</span>
          </span>
          <ChevronDown className="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>

        <div className="px-4 pb-4 pt-2 space-y-3 border-t border-[var(--md-sys-color-outline-variant)] text-xs">
          <div>
            <label htmlFor="global-trans-select" className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-1 inline-flex items-center gap-1">
              <Layers className="w-3 h-3" aria-hidden="true" />
              Default Cut Transition
            </label>
            <select
              id="global-trans-select"
              value={style.sequenceTransitionType || 'crossfade'}
              onChange={(e) => applyTransitionAll(e.target.value as SceneTransitionType)}
              className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
            >
              <option value="crossfade">Crossfade Dissolve</option>
              <option value="blur-dissolve">Blur Dissolve</option>
              <option value="slide-left">Slide Left</option>
              <option value="zoom-blur">Zoom Blur</option>
              <option value="wipe-right">Wipe Reveal</option>
              <option value="flash-cut">Flash Cut</option>
              <option value="fade-black">Dip to Black</option>
              <option value="instant-cut">Instant Hard Cut</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">Transition Length</span>
              <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                {(style.sequenceTransitionDuration ?? style.sequenceCrossfadeDuration ?? 0.8).toFixed(2)}s
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={3}
              step={0.25}
              value={style.sequenceTransitionDuration ?? style.sequenceCrossfadeDuration ?? 0.8}
              onChange={(e) =>
                onUpdateStyle((prev) => ({
                  ...prev,
                  sequenceTransitionDuration: Number(e.target.value),
                  sequenceCrossfadeDuration: Number(e.target.value),
                }))
              }
            />
          </div>

          <div>
            <span className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
              Batch Video Clip Direction
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'forward', label: 'All Forward' },
                { id: 'ping-pong', label: 'Boomerang' },
                { id: 'reverse', label: 'All Reverse' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => applyMotionAll(m.id)}
                  className="py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] text-[11px] font-medium cursor-pointer"
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-0.5">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">Global Video Speed</span>
              <span className="font-mono tabular-nums">{(style.videoPlaybackRate ?? 1.0).toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.25}
              max={2.0}
              step={0.05}
              value={style.videoPlaybackRate ?? 1.0}
              onChange={(e) => onUpdateStyle((prev) => ({ ...prev, videoPlaybackRate: Number(e.target.value) }))}
            />
          </div>
        </div>
      </details>
    </div>
  );
};
