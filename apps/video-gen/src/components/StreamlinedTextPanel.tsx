import React, { useState } from 'react';
import {
  Type,
  Upload,
  Sparkles,
  Plus,
  Play,
  Trash2,
  SlidersHorizontal,
  ChevronDown,
  Download,
  RotateCcw,
  Clock,
  Wand2,
  Mic,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ClipboardPaste,
  Crosshair,
  Heart,
} from 'lucide-react';
import type { LyricLine, LyricLineRole, StyleConfig, TextMode } from '../types';
import {
  autoSpreadLyricTimings,
  formatLyricCuesToLrc,
  formatLyricCuesToSrt,
  formatLyricCuesToVtt,
  parseLyricCues,
} from '../utils/lrcParser';
import { SAMPLE_PRESETS } from '../data/samplePresets';
import { groupLyricsIntoReelCaptions } from '../utils/studioTimeline';
import { autoGenerateCaptionsInBrowser, type AutoCaptionProgress } from '../utils/browserAutoCaption';

interface StreamlinedTextPanelProps {
  lyrics: LyricLine[];
  rawLrcText: string;
  style: StyleConfig;
  audioUrl: string;
  currentTime: number;
  audioDuration: number;
  onUpdateLyrics: (newLyrics: LyricLine[]) => void;
  onRawTextChange: (text: string) => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSeek: (sec: number) => void;
  onUpdateStyle: (updater: (prev: StyleConfig) => StyleConfig) => void;
}

function fmtSec(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const StreamlinedTextPanel: React.FC<StreamlinedTextPanelProps> = ({
  lyrics,
  rawLrcText,
  style,
  audioUrl,
  currentTime,
  audioDuration,
  onUpdateLyrics,
  onRawTextChange,
  onFileUpload,
  onSeek,
  onUpdateStyle,
}) => {
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [syncCursorIdx, setSyncCursorIdx] = useState<number>(0);
  const [expandedLineId, setExpandedLineId] = useState<string | null>(null);
  const [autoCaptionProgress, setAutoCaptionProgress] = useState<AutoCaptionProgress | null>(null);
  const [autoCaptionError, setAutoCaptionError] = useState<string | null>(null);

  const textMode: TextMode =
    style.showLyrics === false ? 'off' : style.textMode || 'lyrics';

  const setTextMode = (mode: TextMode) => {
    onUpdateStyle((prev) => {
      if (mode === 'off') {
        return { ...prev, showLyrics: false, textMode: 'off' };
      }
      if (mode === 'subtitles') {
        return {
          ...prev,
          showLyrics: true,
          textMode: 'subtitles',
          linesToShow: 1,
          hideInactiveLyrics: true,
          textPosition: { preset: 'bottom', offsetYPercent: 80, offsetXPercent: 50, scale: 1.0 },
          enableScrimOverlay: true,
        };
      }
      return {
        ...prev,
        showLyrics: true,
        textMode: 'lyrics',
      };
    });
  };

  const handleApplyPastedText = () => {
    const clean = pasteDraft.trim();
    if (!clean) return;
    let parsed = parseLyricCues(clean);
    const hasTimestamps = /\[\d{2}:\d{2}/.test(clean) || /-->/.test(clean);
    if (!hasTimestamps && parsed.length > 0) {
      const introOffset = style.introCard?.enabled ? style.introCard.durationSec : 0.5;
      const outroReserve = style.outroCard?.enabled ? style.outroCard.durationSec : 0.5;
      const usableDuration = Math.max(4, (audioDuration || 24) - outroReserve);
      parsed = autoSpreadLyricTimings(parsed, usableDuration, introOffset);
    }
    if (textMode === 'subtitles') {
      parsed = groupLyricsIntoReelCaptions(parsed, 4);
    }
    onUpdateLyrics(parsed);
    setPasteDraft('');
    setShowPasteBox(false);
  };

  const handleAutoCaption = async () => {
    setAutoCaptionError(null);
    try {
      const generated = await autoGenerateCaptionsInBrowser(audioUrl, {
        reelsChunkMode: textMode === 'subtitles',
        onProgress: (p) => setAutoCaptionProgress(p),
      });
      if (generated.length > 0) {
        onUpdateLyrics(generated);
        if (style.showLyrics === false) {
          setTextMode('subtitles');
        }
      } else {
        setAutoCaptionError('No speech was detected in this audio track. Try pasting or typing captions.');
      }
    } catch (err: any) {
      setAutoCaptionError(err?.message || 'Could not auto-generate captions.');
    } finally {
      setTimeout(() => setAutoCaptionProgress(null), 1800);
    }
  };

  const handleTapSync = () => {
    if (lyrics.length === 0) return;
    const idx = Math.min(syncCursorIdx, lyrics.length - 1);
    const now = Number(currentTime.toFixed(2));
    const nextLyrics = lyrics.map((line, i) => {
      if (i === idx) {
        const nextEnd = Math.max(now + 2.5, line.endTime);
        return { ...line, startTime: now, endTime: nextEnd };
      }
      if (i === idx - 1) {
        return { ...line, endTime: Math.max(line.startTime + 0.4, now) };
      }
      return line;
    });
    onUpdateLyrics(nextLyrics);
    setSyncCursorIdx(idx + 1 < lyrics.length ? idx + 1 : 0);
  };

  const handleAutoSpread = () => {
    if (lyrics.length === 0) return;
    const introOffset = style.introCard?.enabled ? style.introCard.durationSec : 0.5;
    const outroReserve = style.outroCard?.enabled ? style.outroCard.durationSec : 0.5;
    const usableEnd = Math.max(introOffset + 3, (audioDuration || 24) - outroReserve);
    const spread = autoSpreadLyricTimings(lyrics, usableEnd, introOffset);
    onUpdateLyrics(spread);
  };

  const handleShortenForReels = () => {
    if (lyrics.length === 0) return;
    onUpdateLyrics(groupLyricsIntoReelCaptions(lyrics, 4));
  };

  const addLine = () => {
    const lastEnd = lyrics.length > 0 ? lyrics[lyrics.length - 1].endTime : 0;
    const newLine: LyricLine = {
      id: `line_${Date.now()}`,
      startTime: Number((lastEnd + 0.3).toFixed(2)),
      endTime: Number((lastEnd + 3.5).toFixed(2)),
      text: 'New caption line',
    };
    onUpdateLyrics([...lyrics, newLine]);
  };

  const insertLineRelative = (index: number, position: 'before' | 'after') => {
    const curr = lyrics[index];
    if (!curr) return;
    const prev = index > 0 ? lyrics[index - 1] : null;
    const next = index < lyrics.length - 1 ? lyrics[index + 1] : null;
    const rawStart =
      position === 'before'
        ? ((prev ? prev.endTime : Math.max(0, curr.startTime - 2)) + curr.startTime) / 2
        : curr.endTime;
    const rawEnd =
      position === 'before'
        ? curr.startTime
        : next
        ? Math.max(curr.endTime + 0.5, next.startTime)
        : curr.endTime + 3.0;
    const startTime = Number(Math.max(0, rawStart).toFixed(2));
    const endTime = Number(Math.max(startTime + 0.5, rawEnd).toFixed(2));
    const inserted: LyricLine = {
      id: `line_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      startTime,
      endTime,
      text: 'New caption line',
    };
    const updated = [...lyrics];
    updated.splice(position === 'before' ? index : index + 1, 0, inserted);
    onUpdateLyrics(updated);
  };

  const addDedicationCue = () => {
    const lastEnd = lyrics.length > 0 ? lyrics[lyrics.length - 1].endTime : 0;
    const songEnd = audioDuration > 0 ? audioDuration : lastEnd + 6.0;
    const start = Math.max(lastEnd + 0.2, Number((songEnd - 5.5).toFixed(2)));
    const end = Number(Math.max(start + 2.0, songEnd).toFixed(2));
    onUpdateLyrics([
      ...lyrics,
      {
        id: `dedication_${Date.now()}`,
        startTime: start,
        endTime: end,
        text: 'Dedicated to You',
        role: 'dedication',
        customPosition: 'center',
        customColor: '#fef08a',
        customAnimation: 'cinematic-dissolve',
      },
    ]);
  };

  const updateLine = (id: string, patch: Partial<LyricLine>) => {
    onUpdateLyrics(lyrics.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const shiftAllTimings = (delta: number) => {
    onUpdateLyrics(
      lyrics.map((l) => ({
        ...l,
        startTime: Math.max(0, Number((l.startTime + delta).toFixed(2))),
        endTime: Math.max(0.4, Number((l.endTime + delta).toFixed(2))),
      }))
    );
  };

  const downloadSubs = (format: 'lrc' | 'srt' | 'vtt') => {
    const content =
      format === 'lrc'
        ? formatLyricCuesToLrc(lyrics)
        : format === 'srt'
        ? formatLyricCuesToSrt(lyrics)
        : formatLyricCuesToVtt(lyrics);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `omlila_captions.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* 1. TEXT MODE SELECTOR */}
      <div className="md-surface-container p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5 m-0">
            <Type className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Captions & Lyrics</span>
          </h3>
          {textMode !== 'off' && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              {lyrics.length} {lyrics.length === 1 ? 'line' : 'lines'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Text overlay mode">
          {([
            { id: 'off', label: 'No Text' },
            { id: 'subtitles', label: 'Subtitles' },
            { id: 'lyrics', label: 'Lyrics' },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTextMode(m.id)}
              aria-pressed={textMode === m.id}
              className={`py-2 px-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
                textMode === m.id
                  ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {textMode === 'off' ? (
          <div className="rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] p-4 text-center space-y-2">
            <p className="text-xs text-[var(--md-sys-color-on-surface)] font-medium m-0">
              Pure video mode — no lyrics or subtitles over your clips.
            </p>
            <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] m-0">
              Your Intro and Outro cards still render cleanly. Switch to Subtitles or Lyrics anytime.
            </p>
          </div>
        ) : (
          <>
            {/* Quick Starter Actions */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="py-2 px-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>Paste Text</span>
              </button>

              <label className="py-2 px-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] inline-flex items-center justify-center gap-1 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>Import</span>
                <input
                  type="file"
                  accept=".lrc,.srt,.vtt,.txt,.rtf"
                  onChange={onFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                disabled={Boolean(autoCaptionProgress)}
                onClick={handleAutoCaption}
                title="Transcribe the loaded audio locally in your browser using Whisper AI"
                className="py-2 px-2 rounded-lg bg-[var(--md-sys-color-primary-container)] border border-[var(--md-sys-color-primary)]/60 text-[11px] font-semibold text-[var(--md-sys-color-on-primary-container)] hover:brightness-110 inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {autoCaptionProgress ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Auto AI</span>
              </button>
            </div>

            {/* Auto-Caption Live Progress / Status */}
            {autoCaptionProgress && (
              <div className="rounded-lg bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-primary)]/40 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1.5">
                    {autoCaptionProgress.stage === 'done' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                    ) : (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--md-sys-color-primary)]" />
                    )}
                    {autoCaptionProgress.message}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                    {autoCaptionProgress.percent}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--md-sys-color-surface-container-highest)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--md-sys-color-primary)] transition-all duration-300"
                    style={{ width: `${autoCaptionProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {autoCaptionError && (
              <div className="rounded-lg bg-rose-950/40 border border-rose-400/40 px-3 py-2 text-[11px] text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                <span>{autoCaptionError}</span>
              </div>
            )}

            {/* Quick Inline Paste Box */}
            {showPasteBox && (
              <div className="space-y-2 pt-1">
                <textarea
                  rows={4}
                  value={pasteDraft}
                  onChange={(e) => setPasteDraft(e.target.value)}
                  placeholder="Paste plain lyrics, captions, .LRC, or .SRT text here — one line per cue…"
                  className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] p-2.5 text-xs text-[var(--md-sys-color-on-surface)] focus-visible:outline-none focus-visible:border-[var(--md-sys-color-primary)] resize-y"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPasteBox(false)}
                    className="md-button-outlined !py-1 !px-3 !text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyPastedText}
                    disabled={!pasteDraft.trim()}
                    className="md-button-filled !py-1 !px-3 !text-xs disabled:opacity-40"
                  >
                    Add & Auto-Time
                  </button>
                </div>
              </div>
            )}

            {/* Easy Sync & Formatting Strip */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/60">
              <button
                type="button"
                onClick={handleTapSync}
                disabled={lyrics.length === 0}
                title="Play your audio and click this as each line starts to sync effortlessly"
                className="md-button-filled !py-1.5 !px-2.5 !text-xs inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tap Sync (#{Math.min(syncCursorIdx + 1, Math.max(1, lyrics.length))})</span>
              </button>

              <button
                type="button"
                onClick={handleShortenForReels}
                disabled={lyrics.length === 0}
                title="Split long sentences into short 3-4 word Reels/Shorts captions"
                className="md-button-outlined !py-1.5 !px-2.5 !text-xs inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reels Short</span>
              </button>

              <button
                type="button"
                onClick={handleAutoSpread}
                disabled={lyrics.length === 0}
                className="md-button-outlined !py-1.5 !px-2.5 !text-xs inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Auto-Time</span>
              </button>

              <button
                type="button"
                onClick={addLine}
                aria-label="Add caption line"
                className="md-button-outlined !py-1.5 !px-2 !text-xs inline-flex items-center gap-1 ml-auto"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Line</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* 2. CLEAN EDITABLE LINE LIST */}
      {textMode !== 'off' && (
        <div className="md-surface-container p-3 space-y-2 max-h-[300px] overflow-y-auto">
          {lyrics.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
              No captions yet. Paste text, import a file, or click Auto AI above.
            </div>
          ) : (
            lyrics.map((line, idx) => {
              const isPlayingLine = currentTime >= line.startTime && currentTime <= line.endTime;
              const isSyncTarget = idx === syncCursorIdx;
              const isExpanded = expandedLineId === line.id;

              return (
                <div
                  key={line.id}
                  className={`rounded-xl border p-2 transition-colors ${
                    isPlayingLine
                      ? 'bg-[var(--md-sys-color-primary-container)]/40 border-[var(--md-sys-color-primary)]/70'
                      : isSyncTarget
                      ? 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline)]'
                      : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSyncCursorIdx(idx);
                        onSeek(line.startTime);
                      }}
                      title={`Jump to ${fmtSec(line.startTime)}`}
                      aria-label={`Jump to line ${idx + 1} at ${fmtSec(line.startTime)}`}
                      className="w-6 h-6 rounded-md bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                    </button>

                    <input
                      type="text"
                      value={line.text}
                      onFocus={() => setSyncCursorIdx(idx)}
                      onChange={(e) => updateLine(line.id, { text: e.target.value })}
                      aria-label={`Caption line ${idx + 1}`}
                      className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[var(--md-sys-color-on-surface)] focus-visible:outline-none"
                    />

                    <span className="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] shrink-0">
                      {fmtSec(line.startTime)}
                    </span>

                    <button
                      type="button"
                      onClick={() => setExpandedLineId(isExpanded ? null : line.id)}
                      title="Fine-tune timing & style for this line"
                      aria-label={`Fine-tune line ${idx + 1}`}
                      className={`p-1 rounded-md cursor-pointer transition ${
                        isExpanded
                          ? 'text-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container-highest)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateLyrics(lyrics.filter((l) => l.id !== line.id))}
                      aria-label={`Delete line ${idx + 1}`}
                      className="p-1 rounded-md text-[var(--md-sys-color-on-surface-variant)] hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Per-Line Deep Fine-Tuning Drawer (100% parity with original editor) */}
                  {isExpanded && (
                    <div className="mt-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]/60 space-y-2 text-[11px]">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-0.5">
                            Start (s)
                          </label>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateLine(line.id, { startTime: Number(currentTime.toFixed(2)) })}
                              title="Set Start to current playhead time"
                              className="p-1 rounded bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-primary)] cursor-pointer shrink-0"
                            >
                              <Crosshair className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              step={0.1}
                              min={0}
                              value={line.startTime}
                              onChange={(e) => updateLine(line.id, { startTime: Math.max(0, Number(e.target.value)) })}
                              className="w-full min-w-0 rounded-md bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2 py-1 font-mono tabular-nums text-[var(--md-sys-color-on-surface)]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-0.5">
                            End (s)
                          </label>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateLine(line.id, { endTime: Math.max(line.startTime + 0.2, Number(currentTime.toFixed(2))) })}
                              title="Set End to current playhead time"
                              className="p-1 rounded bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-primary)] cursor-pointer shrink-0"
                            >
                              <Crosshair className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              step={0.1}
                              min={0.2}
                              value={line.endTime}
                              onChange={(e) =>
                                updateLine(line.id, { endTime: Math.max(line.startTime + 0.2, Number(e.target.value)) })
                              }
                              className="w-full min-w-0 rounded-md bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2 py-1 font-mono tabular-nums text-[var(--md-sys-color-on-surface)]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-0.5">
                            Line Role
                          </label>
                          <select
                            value={line.role || 'normal'}
                            onChange={(e) => updateLine(line.id, { role: e.target.value as LyricLineRole })}
                            className="w-full rounded-md bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2 py-1 text-[var(--md-sys-color-on-surface)]"
                          >
                            <option value="normal">Normal</option>
                            <option value="chorus-highlight">Chorus Highlight</option>
                            <option value="poetic">Poetic Italic</option>
                            <option value="title">Title Card</option>
                            <option value="dedication">Dedication</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-0.5">
                            Position
                          </label>
                          <select
                            value={line.customPosition || (line.role === 'dedication' || line.role === 'title' ? 'center' : 'bottom')}
                            onChange={(e) => updateLine(line.id, { customPosition: e.target.value as 'top' | 'center' | 'bottom' })}
                            className="w-full rounded-md bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2 py-1 text-[var(--md-sys-color-on-surface)]"
                          >
                            <option value="bottom">Bottom</option>
                            <option value="center">Center</option>
                            <option value="top">Top</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-0.5">
                            Font Size (px)
                          </label>
                          <input
                            type="number"
                            min={20}
                            max={120}
                            placeholder="Default"
                            value={line.customFontSize ?? ''}
                            onChange={(e) =>
                              updateLine(line.id, { customFontSize: e.target.value ? Number(e.target.value) : undefined })
                            }
                            className="w-full rounded-md bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2 py-1 font-mono tabular-nums text-[var(--md-sys-color-on-surface)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--md-sys-color-on-surface-variant)] mb-0.5">
                            Custom Color
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={line.customColor || '#ffffff'}
                              onChange={(e) => updateLine(line.id, { customColor: e.target.value })}
                              className="w-7 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                            />
                            {line.customColor && (
                              <button
                                type="button"
                                onClick={() => updateLine(line.id, { customColor: undefined })}
                                className="text-[10px] text-[var(--md-sys-color-on-surface-variant)] hover:underline cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => insertLineRelative(idx, 'before')}
                          className="md-button-outlined !py-1 !px-2 !text-[10px]"
                        >
                          + Insert Before
                        </button>
                        <button
                          type="button"
                          onClick={() => insertLineRelative(idx, 'after')}
                          className="md-button-outlined !py-1 !px-2 !text-[10px]"
                        >
                          + Insert After
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 3. EXPLORE DEEP: ADVANCED TIMING, RAW MARKUP & SUBTITLE EXPORT */}
      {textMode !== 'off' && (
        <details className="md-surface-container overflow-hidden group">
          <summary className="px-4 py-3 flex items-center justify-between text-xs font-semibold text-[var(--md-sys-color-on-surface)] cursor-pointer hover:bg-[var(--md-sys-color-surface-container-high)] transition">
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
              <span>Timing Tools, Raw LRC & Export</span>
            </span>
            <ChevronDown className="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>

          <div className="px-4 pb-4 pt-2 space-y-3 border-t border-[var(--md-sys-color-outline-variant)] text-xs">
            {/* Global Shift */}
            <div className="flex items-center justify-between">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">Shift All Timings</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftAllTimings(-0.5)}
                  className="md-button-outlined !py-1 !px-2 !text-[11px] font-mono"
                >
                  -0.5s
                </button>
                <button
                  type="button"
                  onClick={() => shiftAllTimings(0.5)}
                  className="md-button-outlined !py-1 !px-2 !text-[11px] font-mono"
                >
                  +0.5s
                </button>
              </div>
            </div>

            {/* Export Subtitles */}
            <div className="flex items-center justify-between">
              <span className="text-[var(--md-sys-color-on-surface-variant)] inline-flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export Subtitles</span>
              </span>
              <div className="flex items-center gap-1.5">
                {(['lrc', 'srt', 'vtt'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => downloadSubs(fmt)}
                    className="md-button-outlined !py-1 !px-2 !text-[11px] font-mono uppercase"
                  >
                    .{fmt}
                  </button>
                ))}
              </div>
            </div>

            {/* Raw LRC Markup Editor */}
            <div>
              <label htmlFor="raw-lrc-textarea" className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)] mb-1">
                Raw .LRC / Timestamped Markup
              </label>
              <textarea
                id="raw-lrc-textarea"
                rows={4}
                spellCheck={false}
                value={rawLrcText}
                onChange={(e) => onRawTextChange(e.target.value)}
                className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] p-2 font-mono text-[11px] text-[var(--md-sys-color-on-surface)] focus-visible:outline-none focus-visible:border-[var(--md-sys-color-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addDedicationCue}
                className="md-button-outlined !py-1.5 !px-3 !text-[11px] inline-flex items-center gap-1.5"
              >
                <Heart className="w-3 h-3 text-[var(--md-sys-color-secondary)]" aria-hidden="true" />
                <span>+ Dedication Cue</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('omlila_saved_lyrics');
                  onUpdateLyrics(parseLyricCues(SAMPLE_PRESETS[0].lrcContent));
                }}
                className="md-button-outlined !py-1.5 !px-3 !text-[11px] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset to Sample Lyrics</span>
              </button>
            </div>
          </div>
        </details>
      )}
    </div>
  );
};
