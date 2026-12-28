import type {
  ClipRangeConfig,
  LyricLine,
  MediaSequenceItem,
  TitleCardConfig,
} from '../types/index.ts';

export interface EffectiveTimeWindow {
  startSec: number;
  endSec: number;
  durationSec: number;
  isClipped: boolean;
}

export interface ActiveTitleCardState {
  kind: 'intro' | 'outro';
  card: TitleCardConfig;
  alpha: number; // 0..1 smooth fade alpha
  progress: number; // 0..1 progress through card
}

export const DEFAULT_INTRO_CARD: TitleCardConfig = {
  enabled: false,
  title: 'Your Video Title',
  subtitle: 'Subtitle or Artist Name',
  durationSec: 3.0,
  style: 'minimal-fade',
  backgroundMode: 'over-video',
};

export const DEFAULT_OUTRO_CARD: TitleCardConfig = {
  enabled: false,
  title: 'Thanks for Watching',
  subtitle: '@yourchannel • Subscribe for more',
  durationSec: 3.5,
  style: 'subscribe-cta',
  backgroundMode: 'dark-backdrop',
};

/**
 * Resolves the active timeline window (either full track or custom Reel/Shorts highlight range).
 */
export function getEffectiveTimeWindow(
  totalDurationSec: number,
  clipRange?: ClipRangeConfig | null
): EffectiveTimeWindow {
  const safeTotal = Math.max(1, Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : 30);

  if (!clipRange || !clipRange.enabled) {
    return {
      startSec: 0,
      endSec: safeTotal,
      durationSec: safeTotal,
      isClipped: false,
    };
  }

  const rawStart = Math.max(0, Math.min(safeTotal - 1, clipRange.startSec || 0));
  const rawEnd = Math.max(rawStart + 1, Math.min(safeTotal, clipRange.endSec || safeTotal));

  return {
    startSec: Number(rawStart.toFixed(2)),
    endSec: Number(rawEnd.toFixed(2)),
    durationSec: Number(Math.max(1, rawEnd - rawStart).toFixed(2)),
    isClipped: true,
  };
}

export type ClipRangeDragMode = 'start' | 'end' | 'move';

/**
 * Computes a clamped, rounded ClipRangeConfig when dragging either the Start edge,
 * the End edge, or sliding the entire selected duration window across the waveform.
 */
export function updateClipRangeByDrag(
  initialRange: { startSec: number; endSec: number },
  mode: ClipRangeDragMode,
  deltaSec: number,
  totalDurationSec: number,
  minDurationSec: number = 1.0
): ClipRangeConfig {
  const safeTotal = Math.max(1, Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : 30);
  const minSpan = Math.min(safeTotal, Math.max(0.5, minDurationSec));
  const initStart = Math.max(0, Math.min(safeTotal - minSpan, initialRange.startSec || 0));
  const initEnd = Math.max(initStart + minSpan, Math.min(safeTotal, initialRange.endSec || safeTotal));
  const delta = Number.isFinite(deltaSec) ? deltaSec : 0;

  let nextStart = initStart;
  let nextEnd = initEnd;

  if (mode === 'start') {
    nextStart = Math.max(0, Math.min(initEnd - minSpan, initStart + delta));
  } else if (mode === 'end') {
    nextEnd = Math.max(initStart + minSpan, Math.min(safeTotal, initEnd + delta));
  } else {
    const span = Math.max(minSpan, Math.min(safeTotal, initEnd - initStart));
    nextStart = Math.max(0, Math.min(safeTotal - span, initStart + delta));
    nextEnd = Math.min(safeTotal, nextStart + span);
  }

  return {
    enabled: true,
    startSec: Number(nextStart.toFixed(1)),
    endSec: Number(nextEnd.toFixed(1)),
  };
}

/**
 * Snaps a clip window cleanly to start at a marked timestamp (e.g., Facebook-style waveform pin click),
 * preserving the active window duration when clipped or using a sensible default span when unclipped.
 */
export function snapClipWindowToPoint(
  pointSec: number,
  currentRange: ClipRangeConfig | undefined | null,
  totalDurationSec: number,
  defaultSpanSec: number = 15
): ClipRangeConfig {
  const safeTotal = Math.max(1, Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : 30);
  const currentWin = getEffectiveTimeWindow(safeTotal, currentRange);
  const span = currentWin.isClipped
    ? Math.max(1, Math.min(safeTotal, currentWin.durationSec))
    : Math.max(1, Math.min(safeTotal, Math.min(defaultSpanSec, safeTotal * 0.65)));

  const clampedStart = Math.max(0, Math.min(safeTotal - span, Number.isFinite(pointSec) ? pointSec : 0));
  const clampedEnd = Math.min(safeTotal, clampedStart + span);

  return {
    enabled: true,
    startSec: Number(clampedStart.toFixed(1)),
    endSec: Number(clampedEnd.toFixed(1)),
  };
}

/**
 * Calculates a smooth 0..1 fade multiplier for both video fade-from/to-black and audio gain ramps.
 * Automatically scales overlapping fade-in and fade-out proportionally so they never jump.
 */
export function calculateFadeMultiplier(
  localTimeSec: number,
  windowDurationSec: number,
  fadeInSec: number = 0,
  fadeOutSec: number = 0
): number {
  const dur = Math.max(0.1, windowDurationSec);
  const t = Math.max(0, Math.min(dur, localTimeSec));

  let fIn = Math.max(0, fadeInSec || 0);
  let fOut = Math.max(0, fadeOutSec || 0);

  if (fIn === 0 && fOut === 0) return 1.0;

  if (fIn + fOut > dur) {
    const scale = dur / (fIn + fOut);
    fIn *= scale;
    fOut *= scale;
  }

  let mult = 1.0;

  if (fIn > 0 && t < fIn) {
    const p = t / fIn;
    // Smooth sine ease-in
    mult = Math.min(mult, Math.sin((p * Math.PI) / 2));
  }

  const remaining = dur - t;
  if (fOut > 0 && remaining < fOut) {
    const p = remaining / fOut;
    mult = Math.min(mult, Math.sin((p * Math.PI) / 2));
  }

  return Math.max(0, Math.min(1, Number(mult.toFixed(4))));
}

/**
 * Resolves whether the Intro or Outro title card should render at the given local timeline offset.
 */
export function calculateTitleCardState(
  localTimeSec: number,
  windowDurationSec: number,
  introCard?: TitleCardConfig | null,
  outroCard?: TitleCardConfig | null
): ActiveTitleCardState | null {
  const dur = Math.max(1, windowDurationSec);
  const t = Math.max(0, localTimeSec);

  if (introCard && introCard.enabled && introCard.title.trim().length > 0) {
    const introDur = Math.max(1.0, Math.min(dur * 0.45, introCard.durationSec || 3.0));
    if (t >= 0 && t <= introDur) {
      const fadeSpan = Math.min(0.55, introDur * 0.3);
      let alpha = 1.0;
      if (t < fadeSpan) {
        alpha = t / fadeSpan;
      } else if (t > introDur - fadeSpan) {
        alpha = (introDur - t) / fadeSpan;
      }
      return {
        kind: 'intro',
        card: introCard,
        alpha: Math.max(0, Math.min(1, alpha)),
        progress: Math.max(0, Math.min(1, t / introDur)),
      };
    }
  }

  if (outroCard && outroCard.enabled && outroCard.title.trim().length > 0) {
    const outroDur = Math.max(1.0, Math.min(dur * 0.45, outroCard.durationSec || 3.5));
    const outroStart = Math.max(0, dur - outroDur);
    if (t >= outroStart && t <= dur + 0.05) {
      const elapsed = Math.max(0, t - outroStart);
      const remaining = Math.max(0, dur - t);
      const fadeInSpan = Math.min(0.6, outroDur * 0.3);
      const fadeOutSpan = Math.min(0.4, outroDur * 0.2);
      let alpha = 1.0;
      if (elapsed < fadeInSpan) {
        alpha = elapsed / fadeInSpan;
      } else if (remaining < fadeOutSpan) {
        alpha = remaining / fadeOutSpan;
      }
      return {
        kind: 'outro',
        card: outroCard,
        alpha: Math.max(0, Math.min(1, alpha)),
        progress: Math.max(0, Math.min(1, elapsed / outroDur)),
      };
    }
  }

  return null;
}

/**
 * Evenly fits all storyboard clip durations to match the target audio/clip duration cleanly.
 */
export function autoFitMediaToDuration(
  items: MediaSequenceItem[],
  targetDurationSec: number
): MediaSequenceItem[] {
  if (!items || items.length === 0) return [];
  const safeTarget = Math.max(items.length * 0.5, targetDurationSec || 24);
  const baseDur = Math.max(0.5, Number((safeTarget / items.length).toFixed(2)));

  let accumulated = 0;
  return items.map((item, idx) => {
    if (idx === items.length - 1) {
      const remaining = Math.max(0.5, Number((safeTarget - accumulated).toFixed(2)));
      return { ...item, durationSec: remaining };
    }
    accumulated += baseDur;
    return { ...item, durationSec: baseDur };
  });
}

/**
 * Returns the cumulative start and end time of each clip in the storyboard.
 */
export function getMediaClipRanges(
  items: MediaSequenceItem[]
): { id: string; index: number; startSec: number; endSec: number; durationSec: number }[] {
  let acc = 0;
  return items.map((item, index) => {
    const dur = Math.max(0.5, item.durationSec || 5);
    const startSec = Number(acc.toFixed(2));
    const endSec = Number((acc + dur).toFixed(2));
    acc += dur;
    return { id: item.id, index, startSec, endSec, durationSec: dur };
  });
}

/**
 * Splits whichever clip contains `playheadSec` cleanly into two consecutive clips.
 * For video clips, preserves continuous source playback by calculating the exact split trim point.
 */
export function splitMediaItemAtTime(
  items: MediaSequenceItem[],
  playheadSec: number
): { items: MediaSequenceItem[]; splitIndex: number } | null {
  if (!items || items.length === 0) return null;

  const ranges = getMediaClipRanges(items);
  const hit = ranges.find((r) => playheadSec > r.startSec + 0.35 && playheadSec < r.endSec - 0.35);
  if (!hit) return null;

  const original = items[hit.index];
  const firstDur = Number((playheadSec - hit.startSec).toFixed(2));
  const secondDur = Number((hit.endSec - playheadSec).toFixed(2));

  const baseName = original.name.replace(/ \(Part \d+\)$/i, '');

  let firstClip: MediaSequenceItem = {
    ...original,
    name: `${baseName} (Part 1)`,
    durationSec: firstDur,
  };

  let secondClip: MediaSequenceItem = {
    ...original,
    id: `split_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    sourceVideoId: original.sourceVideoId || original.id,
    name: `${baseName} (Part 2)`,
    durationSec: secondDur,
  };

  if (original.type === 'video') {
    const trimStart = Math.max(0, original.trimStartSec ?? 0);
    const sourceDur = original.sourceDurationSec ?? (trimStart + original.durationSec);
    const trimEnd =
      original.trimEndSec && original.trimEndSec > trimStart
        ? Math.min(sourceDur, original.trimEndSec)
        : sourceDur;
    const ratio = firstDur / Math.max(0.1, original.durationSec);
    const splitSourceSec = Number((trimStart + (trimEnd - trimStart) * ratio).toFixed(2));

    firstClip = { ...firstClip, trimStartSec: trimStart, trimEndSec: splitSourceSec };
    secondClip = { ...secondClip, trimStartSec: splitSourceSec, trimEndSec: trimEnd };
  }

  const nextItems = [...items];
  nextItems.splice(hit.index, 1, firstClip, secondClip);
  return { items: nextItems, splitIndex: hit.index + 1 };
}

const SENTENCE_END = /[.!?।॥。！？…]["')\]]*$/;
const CLAUSE_END = /[,;:、，；：]["')\]]*$/;

/**
 * Punctuation-aware caption splitting adapted from OpenReel Video (MIT).
 * Splits long subtitle/lyric lines cleanly at sentence/clause boundaries when possible.
 */
export function splitCaptionSmartly(text: string, parts: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (parts <= 1 || !clean) return clean ? [clean] : [];
  const tokens = clean.split(' ');
  if (tokens.length <= parts) return tokens;

  const total = clean.length;
  const cuts: number[] = [];
  let consumed = 0;
  const prefix = tokens.map((t) => (consumed += t.length + 1));

  for (let k = 1; k < parts; k++) {
    const target = (total * k) / parts;
    let best = -1;
    let bestScore = Infinity;
    const lo = (cuts[cuts.length - 1] ?? 0) + 1;
    for (let i = lo; i <= tokens.length - (parts - k); i++) {
      const dist = Math.abs(prefix[i - 1] - target);
      const prev = tokens[i - 1];
      const bonus = SENTENCE_END.test(prev) ? 0.5 : CLAUSE_END.test(prev) ? 0.25 : 0;
      const score = dist - bonus * (total / parts);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) break;
    cuts.push(best);
  }

  const out: string[] = [];
  let from = 0;
  for (const cut of [...cuts, tokens.length]) {
    out.push(tokens.slice(from, cut).join(' '));
    from = cut;
  }
  return out.filter(Boolean);
}

/**
 * Estimates output MP4 bytes from video + audio bitrates over a given duration.
 * Adapted from OpenReel Video's export-preset-estimate (MIT).
 */
export function estimateExportBytes(
  videoBitrateBps: number,
  durationSeconds: number,
  audioBitrateBps: number = 192_000
): number {
  if (!(durationSeconds > 0) || !(videoBitrateBps > 0)) return 0;
  return Math.ceil(((videoBitrateBps + audioBitrateBps) * durationSeconds) / 8);
}

/**
 * Formats estimated byte counts cleanly for export cards (e.g. "~18 MB", "~640 KB").
 */
export function formatEstimatedSize(bytes: number): string {
  if (!(bytes > 0)) return '';
  if (bytes < 1024 * 1024) return `~${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `~${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  }
  return `~${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Chunks longer subtitle/lyric lines into punchy 2-4 word Reels/Shorts caption pages
 * while interpolating accurate start and end times across each chunk.
 */
export function groupLyricsIntoReelCaptions(
  lyrics: LyricLine[],
  maxWordsPerLine: number = 4
): LyricLine[] {
  const limit = Math.max(1, Math.min(8, Math.round(maxWordsPerLine)));
  const result: LyricLine[] = [];

  for (const line of lyrics) {
    if (line.role === 'title' || line.role === 'dedication') {
      result.push(line);
      continue;
    }

    const words = line.text.trim().split(/\s+/).filter(Boolean);
    if (words.length <= limit) {
      result.push(line);
      continue;
    }

    const partCount = Math.ceil(words.length / limit);
    const smartPieces = splitCaptionSmartly(line.text, partCount);
    const chunks = smartPieces.map((piece) => piece.split(/\s+/).filter(Boolean)).filter((c) => c.length > 0);

    const lineSpan = Math.max(0.4, line.endTime - line.startTime);
    const totalWords = chunks.reduce((acc, c) => acc + c.length, 0) || words.length;
    let wordsConsumed = 0;

    chunks.forEach((chunkWords, cIdx) => {
      const startRatio = wordsConsumed / totalWords;
      wordsConsumed += chunkWords.length;
      const endRatio = wordsConsumed / totalWords;

      const chunkStart = Number((line.startTime + lineSpan * startRatio).toFixed(2));
      const chunkEnd = Number((line.startTime + lineSpan * endRatio).toFixed(2));
      const chunkSpan = Math.max(0.2, chunkEnd - chunkStart);

      result.push({
        ...line,
        id: `${line.id}_r${cIdx}`,
        text: chunkWords.join(' '),
        startTime: chunkStart,
        endTime: Math.max(chunkStart + 0.2, chunkEnd),
        words: chunkWords.map((w, wIdx) => ({
          text: w,
          startTime: Number((chunkStart + (chunkSpan * wIdx) / chunkWords.length).toFixed(2)),
          endTime: Number((chunkStart + (chunkSpan * (wIdx + 1)) / chunkWords.length).toFixed(2)),
        })),
      });
    });
  }

  return result;
}
