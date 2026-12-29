import type {
  AspectRatio,
  ClipRangeConfig,
  ColorLookPreset,
  LyricLine,
  MediaSequenceItem,
  PipBlendMode,
  PipLayoutPreset,
  PipOverlayAnimation,
  PipOverlayConfig,
  ResolutionQuality,
  SceneTransitionType,
  StyleConfig,
  TextMode,
  TitleCardConfig,
  TitleCardStyle,
  VisualThemePreset,
} from '../types/index.ts';
import { THEME_PRESETS } from '../data/themePresets.ts';
import { SAMPLE_PRESETS } from '../data/samplePresets.ts';
import {
  autoFitMediaToDuration,
  DEFAULT_INTRO_CARD,
  DEFAULT_OUTRO_CARD,
  getEffectiveTimeWindow,
  getMediaClipRanges,
  groupLyricsIntoReelCaptions,
  splitMediaItemAtTime,
} from '../utils/studioTimeline.ts';
import { COLOR_LOOK_PRESETS, PIP_LAYOUT_PRESETS } from '../utils/visualEffects.ts';
import { autoSpreadLyricTimings, parseLyricCues } from '../utils/lrcParser.ts';

export interface WebMcpToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
}

export interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
  annotations?: WebMcpToolAnnotations;
}

export interface WebMcpToolResult {
  content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }>;
  structuredContent?: Record<string, any>;
  isError?: boolean;
}

export interface WebMcpJsonRpcRequest {
  jsonrpc?: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, any>;
}

export interface WebMcpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: any;
  error?: { code: number; message: string; data?: any };
}

export interface StudioWebMcpHost {
  getState: () => {
    aspectRatio: AspectRatio;
    styleConfig: StyleConfig;
    mediaItems: MediaSequenceItem[];
    lyrics: LyricLine[];
    lrcText: string;
    currentTime: number;
    duration: number;
    isPlaying: boolean;
    audioName: string;
    canUndo: boolean;
    canRedo: boolean;
  };
  recordHistory: () => void;
  setAspectRatio: (ratio: AspectRatio) => void;
  setStyleConfig: (updater: (prev: StyleConfig) => StyleConfig) => void;
  setMediaItems: (items: MediaSequenceItem[]) => void;
  setLyrics: (lines: LyricLine[]) => void;
  play: () => void;
  pause: () => void;
  seek: (sec: number) => void;
  undo: () => void;
  redo: () => void;
  loadDemoPreset: (presetId: string) => boolean;
  captureCanvasFrame: (format?: 'png' | 'jpeg') => string;
  exportMP4: (options: {
    aspectRatio?: AspectRatio;
    quality?: ResolutionQuality;
    fps?: 24 | 30 | 60;
    triggerDownload?: boolean;
  }) => Promise<{ filename: string; sizeBytes: number; durationSec: number; resolution: string; downloadUrl: string }>;
  onAgentActivity?: (toolName: string, summary: string) => void;
}

export interface WebMcpRegistrationHandle {
  transport: 'document.modelContext' | 'navigator.modelContext' | 'window-fallback';
  toolCount: number;
  listTools: () => WebMcpToolDefinition[];
  callTool: (name: string, args?: Record<string, any>) => Promise<WebMcpToolResult>;
  handleJsonRpc: (req: WebMcpJsonRpcRequest) => Promise<WebMcpJsonRpcResponse>;
  dispose: () => void;
}

const VALID_ASPECT_RATIOS: AspectRatio[] = ['9:16', '16:9', '1:1'];
const VALID_TRANSITIONS: SceneTransitionType[] = [
  'crossfade',
  'fade-black',
  'blur-dissolve',
  'instant-cut',
  'slide-left',
  'zoom-blur',
  'wipe-right',
  'flash-cut',
];
const VALID_COLOR_LOOKS: ColorLookPreset[] = COLOR_LOOK_PRESETS.map((c) => c.id);
const VALID_PIP_LAYOUTS: PipLayoutPreset[] = PIP_LAYOUT_PRESETS.map((p) => p.id);
const VALID_PIP_ANIMS: PipOverlayAnimation[] = ['fade', 'pop', 'slide', 'none'];
const VALID_PIP_BLENDS: PipBlendMode[] = ['normal', 'screen', 'lighten', 'overlay'];
const VALID_CARD_STYLES: TitleCardStyle[] = ['minimal-fade', 'cinema-gold', 'reels-bold', 'subscribe-cta'];
const VALID_QUALITIES: ResolutionQuality[] = ['720p', '1080p', '1440p', '2160p'];

/**
 * Strictly validates media URLs passed by external browser agents to block XSS/unsafe protocols.
 */
export function isSafeMediaUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 4096) return false;
  if (trimmed.startsWith('./') || trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  if (trimmed.startsWith('blob:')) return true;
  if (/^data:(image|video|audio)\//i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function okResult(summary: string, data: Record<string, any>): WebMcpToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify({ ok: true, summary, ...data }) }],
    structuredContent: { ok: true, summary, ...data },
  };
}

function errResult(message: string): WebMcpToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ ok: false, error: message }) }],
    structuredContent: { ok: false, error: message },
  };
}

export const STUDIO_WEBMCP_TOOLS: WebMcpToolDefinition[] = [
  {
    name: 'studio_get_state',
    description:
      'Inspect the complete current Omlila Video Studio state: aspect ratio, audio duration, active Reel clip range, Intro/Outro cards, Video/Audio fades, Color Look, Storyboard clips (with PiP overlays & transitions), Captions/Lyrics, and Undo/Redo availability.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, idempotentHint: true },
  },
  {
    name: 'studio_list_presets',
    description:
      'List all built-in visual theme presets, color looks, Picture-in-Picture layouts, scene transitions, and demo projects available in the studio.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, idempotentHint: true },
  },
  {
    name: 'studio_preview_frame',
    description:
      'Seek to an optional timestamp (seconds) and capture the live rendered video canvas as a PNG/JPEG data URL so an agent can visually verify layout, PiP, cards, or captions.',
    inputSchema: {
      type: 'object',
      properties: {
        timeSec: { type: 'number', description: 'Optional timeline timestamp in seconds to seek to before capturing.' },
        format: { type: 'string', enum: ['png', 'jpeg'], description: 'Image format (default png).' },
      },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'studio_set_format',
    description: 'Set the video canvas aspect ratio: 9:16 (Reels/Shorts/TikTok), 16:9 (YouTube/Desktop), or 1:1 (Square).',
    inputSchema: {
      type: 'object',
      properties: {
        aspectRatio: { type: 'string', enum: VALID_ASPECT_RATIOS },
      },
      required: ['aspectRatio'],
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_set_look',
    description:
      'Apply a visual theme preset (e.g. clean-subtitle, karaoke-pro, poetic-gold, neon-glow) and/or update typography, text placement, scrim, Ken Burns, progress bar, beat-sync, or demo preset.',
    inputSchema: {
      type: 'object',
      properties: {
        themePreset: { type: 'string', description: 'Visual theme preset ID from studio_list_presets.' },
        demoPresetId: { type: 'string', description: 'Optional sample demo project ID to load.' },
        fontFamily: { type: 'string' },
        fontSize: { type: 'number', description: 'Font size in px (20-140).' },
        textPlacement: { type: 'string', enum: ['top', 'center', 'bottom'] },
        enableScrimOverlay: { type: 'boolean' },
        enableKenBurns: { type: 'boolean' },
        enableProgressBar: { type: 'boolean' },
        enableBeatSync: { type: 'boolean' },
        styleOverrides: { type: 'object', description: 'Optional advanced StyleConfig overrides.' },
      },
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_set_color_look',
    description: 'Apply a 1-click cinematic color filter look globally or to a specific storyboard clip.',
    inputSchema: {
      type: 'object',
      properties: {
        colorLook: { type: 'string', enum: VALID_COLOR_LOOKS },
        clipId: { type: 'string', description: 'Optional clip ID; omit to set global color look.' },
      },
      required: ['colorLook'],
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_add_clip',
    description: 'Add a video or image clip to the horizontal storyboard (validates safe http/https/blob/data/relative URLs).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Display name for the clip.' },
        type: { type: 'string', enum: ['image', 'video'] },
        url: { type: 'string', description: 'Safe media URL (https/http/blob/data/relative).' },
        durationSec: { type: 'number', description: 'Clip duration in seconds (0.5-180, default 6).' },
        insertAtIndex: { type: 'number', description: 'Optional zero-based insertion position.' },
      },
      required: ['name', 'type', 'url'],
    },
  },
  {
    name: 'studio_update_clip',
    description: 'Update an existing storyboard clip duration, video trim in/out, playback speed, direction, framing, or color look.',
    inputSchema: {
      type: 'object',
      properties: {
        clipId: { type: 'string' },
        durationSec: { type: 'number' },
        trimStartSec: { type: 'number' },
        trimEndSec: { type: 'number' },
        playbackRate: { type: 'number', description: 'Speed multiplier (0.25-2.0).' },
        playbackDirection: { type: 'string', enum: ['forward', 'reverse', 'ping-pong', 'freeze-frame'] },
        fitMode: { type: 'string', enum: ['cover', 'contain'] },
        zoomScale: { type: 'number', description: 'Zoom scale (0.5-2.5).' },
        colorLook: { type: 'string', enum: VALID_COLOR_LOOKS },
      },
      required: ['clipId'],
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_remove_clip',
    description: 'Remove a clip from the storyboard by its clipId.',
    inputSchema: {
      type: 'object',
      properties: { clipId: { type: 'string' } },
      required: ['clipId'],
    },
    annotations: { destructiveHint: true },
  },
  {
    name: 'studio_reorder_clips',
    description: 'Reorder storyboard clips by supplying either a full ordered clipIds array or fromIndex and toIndex.',
    inputSchema: {
      type: 'object',
      properties: {
        clipIds: { type: 'array', items: { type: 'string' } },
        fromIndex: { type: 'number' },
        toIndex: { type: 'number' },
      },
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_split_clip',
    description: 'Split whichever storyboard clip spans the given timeSec (or current playhead) cleanly into two clips.',
    inputSchema: {
      type: 'object',
      properties: {
        timeSec: { type: 'number', description: 'Timeline timestamp in seconds where the split should occur.' },
      },
    },
  },
  {
    name: 'studio_autofit_clips',
    description: 'Evenly distribute all storyboard clip durations to match the active audio or Reel clip window length.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_set_transition',
    description: 'Set the cut transition style (crossfade, blur-dissolve, slide-left, zoom-blur, wipe-right, flash-cut, fade-black, instant-cut) for a specific clip cut or all cuts.',
    inputSchema: {
      type: 'object',
      properties: {
        transitionType: { type: 'string', enum: VALID_TRANSITIONS },
        clipIndex: { type: 'number', description: 'Optional zero-based clip index.' },
        applyAll: { type: 'boolean', description: 'If true (or clipIndex omitted), applies to all cuts.' },
        durationSec: { type: 'number', description: 'Optional transition duration in seconds (0-3).' },
      },
      required: ['transitionType'],
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_set_clip_pip',
    description:
      'Attach, configure, or remove a Picture-in-Picture / Split-Screen / Circle Reaction / Double Exposure second scene overlay on a clip. Link another existing storyboard clip via sourceClipId OR provide a safe mediaUrl.',
    inputSchema: {
      type: 'object',
      properties: {
        clipId: { type: 'string', description: 'Target primary clip ID.' },
        enabled: { type: 'boolean', description: 'Set false to remove/disable the PiP overlay.' },
        sourceClipId: { type: 'string', description: 'Optional ID of another storyboard clip to use as Scene 2.' },
        mediaUrl: { type: 'string', description: 'Optional safe URL for Scene 2 media if not using sourceClipId.' },
        mediaType: { type: 'string', enum: ['image', 'video'] },
        mediaName: { type: 'string' },
        layout: { type: 'string', enum: VALID_PIP_LAYOUTS },
        scalePercent: { type: 'number', description: 'Inset size % of canvas width (15-60).' },
        opacity: { type: 'number', description: 'Opacity (0.15-1.0).' },
        animation: { type: 'string', enum: VALID_PIP_ANIMS },
        borderWidthPx: { type: 'number', description: 'Frame border width (0-12).' },
        borderRadiusPx: { type: 'number', description: 'Corner radius (0-60).' },
        borderColor: { type: 'string' },
        shadowEnabled: { type: 'boolean', description: 'Toggle soft drop shadow behind inset.' },
        edgeFeatherPx: { type: 'number', description: 'Soft feathered edge / split-seam blend width (0-80px).' },
        blendMode: { type: 'string', enum: VALID_PIP_BLENDS, description: 'Blend mode: normal, screen, lighten, or overlay.' },
        fadeInSec: { type: 'number', description: 'Smooth fade-in duration in seconds (0-4).' },
        fadeOutSec: { type: 'number', description: 'Smooth fade-out duration in seconds (0-4).' },
        offsetXPercent: { type: 'number', description: 'Horizontal position offset (-95 to 95).' },
        offsetYPercent: { type: 'number', description: 'Vertical position offset (-95 to 95).' },
        startOffsetSec: { type: 'number', description: 'Delay inside clip before overlay appears.' },
        endOffsetSec: { type: 'number', description: 'Optional end time inside clip.' },
      },
      required: ['clipId'],
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_set_intro_outro',
    description: 'Configure or toggle the Intro Title Card or Outro / Channel CTA Card bookends.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['intro', 'outro'] },
        enabled: { type: 'boolean' },
        title: { type: 'string' },
        subtitle: { type: 'string' },
        style: { type: 'string', enum: VALID_CARD_STYLES },
        durationSec: { type: 'number', description: 'Card duration (1.5-10s).' },
        backgroundMode: { type: 'string', enum: ['over-video', 'dark-backdrop'] },
      },
      required: ['kind'],
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_set_fades_and_range',
    description: 'Set Video/Audio Fade In & Fade Out durations (0-5s) and/or configure a Reel/Shorts highlight clip window (startSec to endSec).',
    inputSchema: {
      type: 'object',
      properties: {
        videoFadeInSec: { type: 'number' },
        videoFadeOutSec: { type: 'number' },
        audioFadeInSec: { type: 'number' },
        audioFadeOutSec: { type: 'number' },
        clipRangeEnabled: { type: 'boolean' },
        clipStartSec: { type: 'number' },
        clipEndSec: { type: 'number' },
      },
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_set_captions',
    description: 'Configure captions/lyrics mode (off, subtitles, lyrics), set plain/LRC/SRT text with automatic timing, or shorten existing lines for Reels/Shorts.',
    inputSchema: {
      type: 'object',
      properties: {
        textMode: { type: 'string', enum: ['off', 'subtitles', 'lyrics'] },
        text: { type: 'string', description: 'Plain text lines, .LRC, or .SRT content.' },
        shortenForReels: { type: 'boolean', description: 'Chunk longer lines into punchy 3-4 word Reels captions.' },
        shiftSeconds: { type: 'number', description: 'Optional global timing shift in seconds (-10 to 10).' },
      },
    },
    annotations: { idempotentHint: true },
  },
  {
    name: 'studio_playback_and_history',
    description: 'Control preview playback (play, pause, seek) or undo/redo recent edits.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['play', 'pause', 'seek', 'undo', 'redo'] },
        timeSec: { type: 'number', description: 'Target timestamp in seconds when action is seek.' },
      },
      required: ['action'],
    },
  },
  {
    name: 'studio_export_mp4',
    description: 'Render and encode the current project locally into an MP4 video via hardware-accelerated WebCodecs.',
    inputSchema: {
      type: 'object',
      properties: {
        aspectRatio: { type: 'string', enum: VALID_ASPECT_RATIOS },
        quality: { type: 'string', enum: VALID_QUALITIES, description: '720p, 1080p, 1440p, or 2160p (4K).' },
        fps: { type: 'number', enum: [24, 30, 60] },
        triggerDownload: { type: 'boolean', description: 'If true, automatically triggers a browser file download.' },
      },
    },
  },
];

export function createStudioWebMcpDispatcher(host: StudioWebMcpHost) {
  let exportInFlight = false;

  const callTool = async (name: string, rawArgs: Record<string, any> = {}): Promise<WebMcpToolResult> => {
    const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
    const state = host.getState();

    try {
      switch (name) {
        case 'studio_get_state': {
          const ranges = getMediaClipRanges(state.mediaItems);
          const effectiveWin = getEffectiveTimeWindow(state.duration, state.styleConfig.clipRange);
          return okResult('Retrieved studio state', {
            aspectRatio: state.aspectRatio,
            audioName: state.audioName,
            durationSec: Number(state.duration.toFixed(2)),
            currentTimeSec: Number(state.currentTime.toFixed(2)),
            isPlaying: state.isPlaying,
            effectiveWindow: effectiveWin,
            colorLook: state.styleConfig.colorLook || 'none',
            themePreset: state.styleConfig.themePreset || 'clean-subtitle',
            textMode: state.styleConfig.showLyrics === false ? 'off' : state.styleConfig.textMode || 'lyrics',
            introCard: state.styleConfig.introCard || DEFAULT_INTRO_CARD,
            outroCard: state.styleConfig.outroCard || DEFAULT_OUTRO_CARD,
            fades: {
              videoFadeInSec: state.styleConfig.videoFadeInSec ?? 0,
              videoFadeOutSec: state.styleConfig.videoFadeOutSec ?? 0,
              audioFadeInSec: state.styleConfig.audioFadeInSec ?? 0,
              audioFadeOutSec: state.styleConfig.audioFadeOutSec ?? 0,
            },
            clips: state.mediaItems.map((c, idx) => ({
              id: c.id,
              index: idx,
              name: c.name,
              type: c.type,
              durationSec: c.durationSec,
              startSec: ranges[idx]?.startSec ?? 0,
              endSec: ranges[idx]?.endSec ?? c.durationSec,
              transitionType: c.transitionType || state.styleConfig.sequenceTransitionType || 'crossfade',
              colorLook: c.colorLook || 'none',
              pipOverlay: c.pipOverlay?.enabled
                ? {
                    mediaName: c.pipOverlay.mediaName,
                    layout: c.pipOverlay.layout,
                    scalePercent: c.pipOverlay.scalePercent,
                    opacity: c.pipOverlay.opacity,
                    animation: c.pipOverlay.animation,
                  }
                : null,
            })),
            captionCount: state.lyrics.length,
            captionsSample: state.lyrics.slice(0, 8).map((l) => ({
              id: l.id,
              startTime: l.startTime,
              endTime: l.endTime,
              text: l.text,
              role: l.role || 'normal',
            })),
            canUndo: state.canUndo,
            canRedo: state.canRedo,
          });
        }

        case 'studio_list_presets':
          return okResult('Listed available studio presets', {
            aspectRatios: VALID_ASPECT_RATIOS,
            themes: THEME_PRESETS.map((t) => ({ id: t.id, name: t.name, badge: t.badge })),
            colorLooks: COLOR_LOOK_PRESETS.map((c) => ({ id: c.id, label: c.label, description: c.description })),
            pipLayouts: PIP_LAYOUT_PRESETS,
            transitions: VALID_TRANSITIONS,
            demoPresets: SAMPLE_PRESETS.map((p) => ({ id: p.id, title: p.title, theme: p.theme })),
          });

        case 'studio_preview_frame': {
          if (typeof args.timeSec === 'number' && Number.isFinite(args.timeSec)) {
            host.seek(clampNum(args.timeSec, 0, Math.max(1, state.duration), 0));
            // Give React + Canvas2D two animation frames to paint the seeked timestamp
            if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
              await new Promise<void>((r) =>
                window.requestAnimationFrame(() => window.requestAnimationFrame(() => r()))
              );
            }
          }
          const fmt = args.format === 'jpeg' ? 'jpeg' : 'png';
          const dataUrl = host.captureCanvasFrame(fmt);
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          const mimeType = fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  ok: true,
                  timeSec: Number(host.getState().currentTime.toFixed(2)),
                  mimeType,
                  dataUrlLength: dataUrl.length,
                }),
              },
              { type: 'image', data: base64, mimeType },
            ],
            structuredContent: {
              ok: true,
              timeSec: Number(host.getState().currentTime.toFixed(2)),
              mimeType,
              dataUrl,
            },
          };
        }

        case 'studio_set_format': {
          if (!VALID_ASPECT_RATIOS.includes(args.aspectRatio)) {
            return errResult(`Invalid aspectRatio. Must be one of: ${VALID_ASPECT_RATIOS.join(', ')}`);
          }
          host.recordHistory();
          host.setAspectRatio(args.aspectRatio);
          host.onAgentActivity?.(name, `Switched format to ${args.aspectRatio}`);
          return okResult(`Format set to ${args.aspectRatio}`, { aspectRatio: args.aspectRatio });
        }

        case 'studio_set_look': {
          if (typeof args.demoPresetId === 'string' && args.demoPresetId) {
            const loaded = host.loadDemoPreset(args.demoPresetId);
            if (!loaded) return errResult(`Unknown demoPresetId: ${args.demoPresetId}`);
          }
          host.recordHistory();
          host.setStyleConfig((prev) => {
            let next: StyleConfig = { ...prev };
            if (typeof args.themePreset === 'string') {
              const found = THEME_PRESETS.find((t) => t.id === (args.themePreset as VisualThemePreset));
              if (found) {
                next = { ...next, ...found.style, themePreset: found.id, showLyrics: true };
              }
            }
            if (typeof args.fontFamily === 'string' && args.fontFamily.trim()) {
              next.fontFamily = args.fontFamily.trim().slice(0, 80);
            }
            if (args.fontSize !== undefined) {
              next.fontSize = clampNum(args.fontSize, 20, 140, next.fontSize);
            }
            if (args.textPlacement === 'top' || args.textPlacement === 'center' || args.textPlacement === 'bottom') {
              const offsetY = args.textPlacement === 'top' ? 18 : args.textPlacement === 'bottom' ? 82 : 50;
              next.textPosition = {
                preset: args.textPlacement,
                offsetYPercent: offsetY,
                offsetXPercent: next.textPosition?.offsetXPercent ?? 50,
                scale: next.textPosition?.scale ?? 1.0,
              };
            }
            if (typeof args.enableScrimOverlay === 'boolean') next.enableScrimOverlay = args.enableScrimOverlay;
            if (typeof args.enableKenBurns === 'boolean') next.enableKenBurns = args.enableKenBurns;
            if (typeof args.enableProgressBar === 'boolean') next.enableProgressBar = args.enableProgressBar;
            if (typeof args.enableBeatSync === 'boolean') next.enableBeatSync = args.enableBeatSync;
            if (args.styleOverrides && typeof args.styleOverrides === 'object') {
              const safeOverrides = { ...args.styleOverrides };
              delete (safeOverrides as any).watermarkUrl;
              if (
                typeof args.styleOverrides.watermarkUrl === 'string' &&
                isSafeMediaUrl(args.styleOverrides.watermarkUrl)
              ) {
                safeOverrides.watermarkUrl = args.styleOverrides.watermarkUrl;
              }
              next = { ...next, ...safeOverrides };
            }
            return next;
          });
          host.onAgentActivity?.(name, 'Updated studio look & typography');
          return okResult('Updated studio look', { themePreset: args.themePreset || state.styleConfig.themePreset });
        }

        case 'studio_set_color_look': {
          if (!VALID_COLOR_LOOKS.includes(args.colorLook)) {
            return errResult(`Invalid colorLook. Allowed: ${VALID_COLOR_LOOKS.join(', ')}`);
          }
          host.recordHistory();
          if (typeof args.clipId === 'string' && args.clipId) {
            const exists = state.mediaItems.some((m) => m.id === args.clipId);
            if (!exists) return errResult(`Clip not found: ${args.clipId}`);
            host.setMediaItems(
              state.mediaItems.map((m) => (m.id === args.clipId ? { ...m, colorLook: args.colorLook } : m))
            );
            host.onAgentActivity?.(name, `Applied ${args.colorLook} look to clip`);
            return okResult(`Applied ${args.colorLook} to clip ${args.clipId}`, { clipId: args.clipId, colorLook: args.colorLook });
          }
          host.setStyleConfig((prev) => ({ ...prev, colorLook: args.colorLook }));
          host.onAgentActivity?.(name, `Applied global ${args.colorLook} color look`);
          return okResult(`Applied global color look ${args.colorLook}`, { colorLook: args.colorLook });
        }

        case 'studio_add_clip': {
          if (!isSafeMediaUrl(args.url)) {
            return errResult('Blocked unsafe or invalid media URL. Only http(s), blob, data:image/video, or relative paths are allowed.');
          }
          const clipType = args.type === 'video' ? 'video' : 'image';
          const clipName = typeof args.name === 'string' && args.name.trim() ? args.name.trim().slice(0, 80) : 'New Clip';
          const durationSec = clampNum(args.durationSec, 0.5, 180, 6);
          const newItem: MediaSequenceItem = {
            id: `clip_mcp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: clipName,
            type: clipType,
            url: args.url.trim(),
            durationSec,
            playbackDirection: 'forward',
            videoTimeStretchMode: 'auto-fit-duration',
          };
          host.recordHistory();
          const next = [...state.mediaItems];
          if (typeof args.insertAtIndex === 'number' && Number.isInteger(args.insertAtIndex)) {
            const idx = Math.max(0, Math.min(next.length, args.insertAtIndex));
            next.splice(idx, 0, newItem);
          } else {
            next.push(newItem);
          }
          host.setMediaItems(next);
          host.onAgentActivity?.(name, `Added clip "${clipName}"`);
          return okResult(`Added clip ${clipName}`, { clipId: newItem.id, totalClips: next.length });
        }

        case 'studio_update_clip': {
          const idx = state.mediaItems.findIndex((m) => m.id === args.clipId);
          if (idx === -1) return errResult(`Clip not found: ${args.clipId}`);
          const curr = state.mediaItems[idx];
          const patch: Partial<MediaSequenceItem> = {};
          if (args.durationSec !== undefined) patch.durationSec = clampNum(args.durationSec, 0.5, 180, curr.durationSec);
          if (args.trimStartSec !== undefined) patch.trimStartSec = clampNum(args.trimStartSec, 0, 3600, 0);
          if (args.trimEndSec !== undefined) patch.trimEndSec = clampNum(args.trimEndSec, 0.5, 3600, curr.durationSec);
          if (args.playbackRate !== undefined) {
            patch.playbackRate = clampNum(args.playbackRate, 0.25, 2.0, 1.0);
            patch.videoTimeStretchMode = 'slow-motion';
          }
          if (['forward', 'reverse', 'ping-pong', 'freeze-frame'].includes(args.playbackDirection)) {
            patch.playbackDirection = args.playbackDirection;
          }
          if (args.fitMode === 'cover' || args.fitMode === 'contain' || args.zoomScale !== undefined) {
            const baseT = curr.transform || { scale: 1, offsetXPercent: 0, offsetYPercent: 0, fitMode: 'cover' as const };
            patch.transform = {
              ...baseT,
              fitMode: args.fitMode === 'contain' || args.fitMode === 'cover' ? args.fitMode : baseT.fitMode,
              scale: args.zoomScale !== undefined ? clampNum(args.zoomScale, 0.5, 2.5, baseT.scale) : baseT.scale,
            };
          }
          if (VALID_COLOR_LOOKS.includes(args.colorLook)) {
            patch.colorLook = args.colorLook;
          }
          host.recordHistory();
          const next = [...state.mediaItems];
          next[idx] = { ...curr, ...patch };
          host.setMediaItems(next);
          host.onAgentActivity?.(name, `Updated clip "${curr.name}"`);
          return okResult(`Updated clip ${curr.name}`, { clipId: curr.id });
        }

        case 'studio_remove_clip': {
          if (!state.mediaItems.some((m) => m.id === args.clipId)) {
            return errResult(`Clip not found: ${args.clipId}`);
          }
          host.recordHistory();
          const next = state.mediaItems.filter((m) => m.id !== args.clipId);
          host.setMediaItems(next);
          host.onAgentActivity?.(name, 'Removed clip from storyboard');
          return okResult(`Removed clip ${args.clipId}`, { remainingClips: next.length });
        }

        case 'studio_reorder_clips': {
          if (Array.isArray(args.clipIds) && args.clipIds.length === state.mediaItems.length) {
            const map = new Map(state.mediaItems.map((m) => [m.id, m]));
            const reordered = args.clipIds
              .map((id: string) => map.get(id))
              .filter((m): m is MediaSequenceItem => Boolean(m));
            if (reordered.length !== state.mediaItems.length) {
              return errResult('clipIds must contain every current clip ID exactly once.');
            }
            host.recordHistory();
            host.setMediaItems(reordered);
            host.onAgentActivity?.(name, 'Reordered storyboard clips');
            return okResult('Reordered clips', { order: reordered.map((c) => c.id) });
          }
          if (Number.isInteger(args.fromIndex) && Number.isInteger(args.toIndex)) {
            const len = state.mediaItems.length;
            if (args.fromIndex < 0 || args.fromIndex >= len || args.toIndex < 0 || args.toIndex >= len) {
              return errResult(`Indices out of bounds (0..${len - 1}).`);
            }
            host.recordHistory();
            const next = [...state.mediaItems];
            const [moved] = next.splice(args.fromIndex, 1);
            next.splice(args.toIndex, 0, moved);
            host.setMediaItems(next);
            host.onAgentActivity?.(name, 'Reordered storyboard clips');
            return okResult('Reordered clips', { order: next.map((c) => c.id) });
          }
          return errResult('Provide either clipIds[] or integer fromIndex and toIndex.');
        }

        case 'studio_split_clip': {
          const targetT =
            typeof args.timeSec === 'number' && Number.isFinite(args.timeSec)
              ? args.timeSec
              : state.currentTime;
          const res = splitMediaItemAtTime(state.mediaItems, targetT);
          if (!res) {
            return errResult(`Cannot split at ${targetT.toFixed(2)}s — ensure timeSec is at least 0.35s inside a clip.`);
          }
          host.recordHistory();
          host.setMediaItems(res.items);
          host.onAgentActivity?.(name, `Split clip at ${targetT.toFixed(1)}s`);
          return okResult(`Split clip at ${targetT.toFixed(2)}s`, {
            newClipId: res.items[res.splitIndex]?.id,
            totalClips: res.items.length,
          });
        }

        case 'studio_autofit_clips': {
          if (state.mediaItems.length === 0) return errResult('No clips on storyboard to auto-fit.');
          const win = getEffectiveTimeWindow(state.duration, state.styleConfig.clipRange);
          host.recordHistory();
          const fitted = autoFitMediaToDuration(state.mediaItems, win.durationSec);
          host.setMediaItems(fitted);
          host.onAgentActivity?.(name, `Auto-fitted ${fitted.length} clips to ${win.durationSec.toFixed(1)}s`);
          return okResult(`Auto-fitted clips to ${win.durationSec.toFixed(1)}s`, {
            totalDurationSec: win.durationSec,
            clipCount: fitted.length,
          });
        }

        case 'studio_set_transition': {
          if (!VALID_TRANSITIONS.includes(args.transitionType)) {
            return errResult(`Invalid transitionType. Allowed: ${VALID_TRANSITIONS.join(', ')}`);
          }
          const applyAll = args.applyAll === true || args.clipIndex === undefined;
          host.recordHistory();
          if (args.durationSec !== undefined) {
            const dur = clampNum(args.durationSec, 0, 3, 0.8);
            host.setStyleConfig((prev) => ({
              ...prev,
              sequenceTransitionDuration: dur,
              sequenceCrossfadeDuration: dur,
              ...(applyAll ? { sequenceTransitionType: args.transitionType } : {}),
            }));
          } else if (applyAll) {
            host.setStyleConfig((prev) => ({ ...prev, sequenceTransitionType: args.transitionType }));
          }
          if (applyAll) {
            host.setMediaItems(state.mediaItems.map((m) => ({ ...m, transitionType: args.transitionType })));
          } else {
            const idx = Number(args.clipIndex);
            if (!Number.isInteger(idx) || idx < 0 || idx >= state.mediaItems.length) {
              return errResult(`Invalid clipIndex: ${args.clipIndex}`);
            }
            host.setMediaItems(
              state.mediaItems.map((m, i) => (i === idx ? { ...m, transitionType: args.transitionType } : m))
            );
          }
          host.onAgentActivity?.(name, `Set transition to ${args.transitionType}`);
          return okResult(`Transition set to ${args.transitionType}`, { transitionType: args.transitionType, applyAll });
        }

        case 'studio_set_clip_pip': {
          const idx = state.mediaItems.findIndex((m) => m.id === args.clipId);
          if (idx === -1) return errResult(`Clip not found: ${args.clipId}`);
          const targetClip = state.mediaItems[idx];

          if (args.enabled === false) {
            host.recordHistory();
            const next = [...state.mediaItems];
            next[idx] = { ...targetClip, pipOverlay: undefined };
            host.setMediaItems(next);
            host.onAgentActivity?.(name, `Removed PiP overlay from "${targetClip.name}"`);
            return okResult(`Removed PiP overlay from ${targetClip.name}`, { clipId: targetClip.id, enabled: false });
          }

          let mediaUrl = targetClip.pipOverlay?.mediaUrl || '';
          let mediaType: 'image' | 'video' = targetClip.pipOverlay?.mediaType || 'image';
          let mediaName = targetClip.pipOverlay?.mediaName || 'Overlay Scene';
          let sourceClipId = targetClip.pipOverlay?.sourceClipId;

          if (typeof args.sourceClipId === 'string' && args.sourceClipId) {
            const src = state.mediaItems.find((m) => m.id === args.sourceClipId);
            if (!src) return errResult(`sourceClipId not found: ${args.sourceClipId}`);
            mediaUrl = src.url;
            mediaType = src.type;
            mediaName = src.name;
            sourceClipId = src.sourceVideoId || src.id;
          } else if (typeof args.mediaUrl === 'string' && args.mediaUrl) {
            if (!isSafeMediaUrl(args.mediaUrl)) {
              return errResult('Blocked unsafe or invalid PiP mediaUrl.');
            }
            mediaUrl = args.mediaUrl.trim();
            mediaType = args.mediaType === 'video' ? 'video' : 'image';
            mediaName = typeof args.mediaName === 'string' && args.mediaName.trim() ? args.mediaName.trim().slice(0, 80) : 'Second Scene';
          }

          if (!mediaUrl) {
            return errResult('Provide sourceClipId or a safe mediaUrl to attach a Picture-in-Picture scene.');
          }

          const layout: PipLayoutPreset = VALID_PIP_LAYOUTS.includes(args.layout)
            ? args.layout
            : targetClip.pipOverlay?.layout || 'pip-br';
          const animation: PipOverlayAnimation = VALID_PIP_ANIMS.includes(args.animation)
            ? args.animation
            : targetClip.pipOverlay?.animation || 'pop';

          const nextPip: PipOverlayConfig = {
            enabled: true,
            mediaUrl,
            mediaType,
            mediaName,
            sourceClipId,
            layout,
            scalePercent: clampNum(
              args.scalePercent ?? targetClip.pipOverlay?.scalePercent,
              15,
              60,
              layout === 'circle-br' ? 28 : 34
            ),
            opacity: clampNum(
              args.opacity !== undefined
                ? args.opacity
                : args.layout && args.layout !== targetClip.pipOverlay?.layout
                ? layout === 'double-exposure'
                  ? 0.55
                  : 1.0
                : targetClip.pipOverlay?.opacity,
              0.15,
              1.0,
              layout === 'double-exposure' ? 0.55 : 1.0
            ),
            animation,
            borderRadiusPx: clampNum(args.borderRadiusPx ?? targetClip.pipOverlay?.borderRadiusPx, 0, 60, 20),
            borderWidthPx: clampNum(args.borderWidthPx ?? targetClip.pipOverlay?.borderWidthPx, 0, 12, 4),
            borderColor: typeof args.borderColor === 'string' ? args.borderColor : targetClip.pipOverlay?.borderColor || '#ffffff',
            shadowEnabled:
              typeof args.shadowEnabled === 'boolean' ? args.shadowEnabled : targetClip.pipOverlay?.shadowEnabled,
            edgeFeatherPx:
              args.edgeFeatherPx !== undefined
                ? clampNum(args.edgeFeatherPx, 0, 80, 0)
                : targetClip.pipOverlay?.edgeFeatherPx,
            blendMode: VALID_PIP_BLENDS.includes(args.blendMode)
              ? args.blendMode
              : targetClip.pipOverlay?.blendMode,
            fadeInSec:
              args.fadeInSec !== undefined ? clampNum(args.fadeInSec, 0, 4, 0) : targetClip.pipOverlay?.fadeInSec,
            fadeOutSec:
              args.fadeOutSec !== undefined ? clampNum(args.fadeOutSec, 0, 4, 0) : targetClip.pipOverlay?.fadeOutSec,
            offsetXPercent: clampNum(args.offsetXPercent ?? targetClip.pipOverlay?.offsetXPercent, -95, 95, 0),
            offsetYPercent: clampNum(args.offsetYPercent ?? targetClip.pipOverlay?.offsetYPercent, -95, 95, 0),
            startOffsetSec:
              args.startOffsetSec !== undefined
                ? clampNum(args.startOffsetSec, 0, Math.max(0, targetClip.durationSec - 0.5), 0)
                : targetClip.pipOverlay?.startOffsetSec,
            endOffsetSec:
              args.endOffsetSec !== undefined
                ? clampNum(args.endOffsetSec, 0.5, targetClip.durationSec, targetClip.durationSec)
                : targetClip.pipOverlay?.endOffsetSec,
          };

          host.recordHistory();
          const next = [...state.mediaItems];
          next[idx] = { ...targetClip, pipOverlay: nextPip };
          host.setMediaItems(next);
          host.onAgentActivity?.(name, `Applied ${layout} PiP overlay to "${targetClip.name}"`);
          return okResult(`Configured ${layout} overlay on ${targetClip.name}`, {
            clipId: targetClip.id,
            pipOverlay: { mediaName, layout, scalePercent: nextPip.scalePercent, opacity: nextPip.opacity },
          });
        }

        case 'studio_set_intro_outro': {
          if (args.kind !== 'intro' && args.kind !== 'outro') {
            return errResult('kind must be "intro" or "outro".');
          }
          const isIntro = args.kind === 'intro';
          host.recordHistory();
          host.setStyleConfig((prev) => {
            const base: TitleCardConfig = isIntro
              ? { ...DEFAULT_INTRO_CARD, ...(prev.introCard || {}) }
              : { ...DEFAULT_OUTRO_CARD, ...(prev.outroCard || {}) };
            const updated: TitleCardConfig = {
              ...base,
              enabled: typeof args.enabled === 'boolean' ? args.enabled : true,
              title: typeof args.title === 'string' ? args.title.slice(0, 120) : base.title,
              subtitle: typeof args.subtitle === 'string' ? args.subtitle.slice(0, 120) : base.subtitle,
              style: VALID_CARD_STYLES.includes(args.style) ? args.style : base.style,
              durationSec: args.durationSec !== undefined ? clampNum(args.durationSec, 1.5, 10, base.durationSec) : base.durationSec,
              backgroundMode:
                args.backgroundMode === 'over-video' || args.backgroundMode === 'dark-backdrop'
                  ? args.backgroundMode
                  : base.backgroundMode,
            };
            return isIntro ? { ...prev, introCard: updated } : { ...prev, outroCard: updated };
          });
          host.onAgentActivity?.(name, `Updated ${args.kind} card`);
          return okResult(`Updated ${args.kind} card`, { kind: args.kind });
        }

        case 'studio_set_fades_and_range': {
          const safeDur = Math.max(2, state.duration || 24);
          host.recordHistory();
          host.setStyleConfig((prev) => {
            const next: StyleConfig = { ...prev };
            if (args.videoFadeInSec !== undefined) next.videoFadeInSec = clampNum(args.videoFadeInSec, 0, 5, 0);
            if (args.videoFadeOutSec !== undefined) next.videoFadeOutSec = clampNum(args.videoFadeOutSec, 0, 5, 0);
            if (args.audioFadeInSec !== undefined) next.audioFadeInSec = clampNum(args.audioFadeInSec, 0, 5, 0);
            if (args.audioFadeOutSec !== undefined) next.audioFadeOutSec = clampNum(args.audioFadeOutSec, 0, 5, 0);

            if (
              typeof args.clipRangeEnabled === 'boolean' ||
              args.clipStartSec !== undefined ||
              args.clipEndSec !== undefined
            ) {
              const curRange: ClipRangeConfig = prev.clipRange || { enabled: false, startSec: 0, endSec: safeDur };
              const enabled =
                typeof args.clipRangeEnabled === 'boolean' ? args.clipRangeEnabled : true;
              const startSec = clampNum(args.clipStartSec ?? curRange.startSec, 0, Math.max(0, safeDur - 1), 0);
              const endSec = clampNum(args.clipEndSec ?? curRange.endSec, startSec + 1, safeDur, safeDur);
              next.clipRange = { enabled, startSec, endSec };
            }
            return next;
          });
          host.onAgentActivity?.(name, 'Updated fades & highlight range');
          return okResult('Updated fades and clip range', {});
        }

        case 'studio_set_captions': {
          host.recordHistory();
          if (args.textMode === 'off' || args.textMode === 'subtitles' || args.textMode === 'lyrics') {
            const mode = args.textMode as TextMode;
            host.setStyleConfig((prev) => ({
              ...prev,
              showLyrics: mode !== 'off',
              textMode: mode,
              ...(mode === 'subtitles' ? { linesToShow: 1, hideInactiveLyrics: true } : {}),
            }));
          }

          let nextLyrics = [...state.lyrics];
          if (typeof args.text === 'string') {
            const clean = args.text.trim();
            if (clean) {
              let parsed = parseLyricCues(clean);
              const hasTimestamps = /\[\d{2}:\d{2}/.test(clean) || /-->/.test(clean);
              if (!hasTimestamps && parsed.length > 0) {
                const introOffset = state.styleConfig.introCard?.enabled ? state.styleConfig.introCard.durationSec : 0.5;
                const outroReserve = state.styleConfig.outroCard?.enabled ? state.styleConfig.outroCard.durationSec : 0.5;
                parsed = autoSpreadLyricTimings(
                  parsed,
                  Math.max(introOffset + 3, (state.duration || 24) - outroReserve),
                  introOffset
                );
              }
              nextLyrics = parsed;
            }
          }

          if (args.shortenForReels === true && nextLyrics.length > 0) {
            nextLyrics = groupLyricsIntoReelCaptions(nextLyrics, 4);
          }

          if (typeof args.shiftSeconds === 'number' && Number.isFinite(args.shiftSeconds)) {
            const delta = clampNum(args.shiftSeconds, -10, 10, 0);
            nextLyrics = nextLyrics.map((l) => ({
              ...l,
              startTime: Math.max(0, Number((l.startTime + delta).toFixed(2))),
              endTime: Math.max(0.4, Number((l.endTime + delta).toFixed(2))),
            }));
          }

          if (typeof args.text === 'string' || args.shortenForReels === true || typeof args.shiftSeconds === 'number') {
            host.setLyrics(nextLyrics);
          }

          host.onAgentActivity?.(name, `Updated captions (${nextLyrics.length} lines)`);
          return okResult(`Updated captions`, { lineCount: nextLyrics.length });
        }

        case 'studio_playback_and_history': {
          switch (args.action) {
            case 'play':
              host.play();
              return okResult('Started playback', { action: 'play' });
            case 'pause':
              host.pause();
              return okResult('Paused playback', { action: 'pause' });
            case 'seek': {
              const target = clampNum(args.timeSec, 0, Math.max(1, state.duration), 0);
              host.seek(target);
              return okResult(`Seeked to ${target.toFixed(2)}s`, { timeSec: target });
            }
            case 'undo':
              host.undo();
              return okResult('Undid last change', { action: 'undo' });
            case 'redo':
              host.redo();
              return okResult('Redid change', { action: 'redo' });
            default:
              return errResult(`Unknown playback/history action: ${String(args.action)}`);
          }
        }

        case 'studio_export_mp4': {
          if (exportInFlight) {
            return errResult('An MP4 export is already in progress. Please wait for it to finish.');
          }
          const quality: ResolutionQuality = VALID_QUALITIES.includes(args.quality) ? args.quality : '1080p';
          const aspectRatio: AspectRatio = VALID_ASPECT_RATIOS.includes(args.aspectRatio)
            ? args.aspectRatio
            : state.aspectRatio;
          const fps: 24 | 30 | 60 = args.fps === 24 || args.fps === 60 ? args.fps : 30;
          exportInFlight = true;
          host.onAgentActivity?.(name, `Exporting ${quality} MP4 video…`);
          try {
            const exported = await host.exportMP4({
              aspectRatio,
              quality,
              fps,
              triggerDownload: args.triggerDownload !== false,
            });
            host.onAgentActivity?.(name, `Exported ${exported.filename}`);
            return okResult(`Exported ${exported.filename}`, exported);
          } finally {
            exportInFlight = false;
          }
        }

        default:
          return errResult(`Unknown WebMCP tool: ${name}`);
      }
    } catch (err: any) {
      return errResult(err?.message || `Tool ${name} failed unexpectedly.`);
    }
  };

  const handleJsonRpc = async (req: WebMcpJsonRpcRequest): Promise<WebMcpJsonRpcResponse> => {
    const id = req?.id ?? null;
    if (!req || typeof req.method !== 'string') {
      return { jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid JSON-RPC request' } };
    }
    if (req.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2026-01-webmcp',
          capabilities: { tools: {} },
          serverInfo: { name: 'omlila-video-studio-webmcp', version: '2.0.0' },
        },
      };
    }
    if (req.method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: STUDIO_WEBMCP_TOOLS } };
    }
    if (req.method === 'tools/call') {
      const toolName = req.params?.name;
      if (typeof toolName !== 'string') {
        return { jsonrpc: '2.0', id, error: { code: -32602, message: 'Missing params.name' } };
      }
      const res = await callTool(toolName, req.params?.arguments || {});
      return { jsonrpc: '2.0', id, result: res };
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${req.method}` } };
  };

  return { callTool, handleJsonRpc };
}

/**
 * Registers Omlila Video Studio with browser-native W3C WebMCP (`document.modelContext`
 * or `navigator.modelContext`) AND attaches a standardized `window.omlilaWebMcp` fallback
 * so ANY AI-enabled browser or automation client can safely discover and drive every feature.
 */
export function registerStudioWebMcp(host: StudioWebMcpHost): WebMcpRegistrationHandle {
  const controller = new AbortController();
  const { callTool, handleJsonRpc } = createStudioWebMcpDispatcher(host);

  let transport: WebMcpRegistrationHandle['transport'] = 'window-fallback';
  const unregisterFns: Array<() => void> = [];

  if (typeof window !== 'undefined') {
    const docMc = (document as any)?.modelContext;
    const navMc = (navigator as any)?.modelContext;
    const nativeContext =
      docMc && typeof docMc.registerTool === 'function'
        ? { api: docMc, name: 'document.modelContext' as const }
        : navMc && typeof navMc.registerTool === 'function'
        ? { api: navMc, name: 'navigator.modelContext' as const }
        : null;

    if (nativeContext) {
      transport = nativeContext.name;
      for (const tool of STUDIO_WEBMCP_TOOLS) {
        try {
          const reg = nativeContext.api.registerTool(
            {
              name: tool.name,
              description: tool.description,
              inputSchema: tool.inputSchema,
              annotations: tool.annotations,
              execute: async (input: Record<string, any>) => {
                const res = await callTool(tool.name, input);
                return res.structuredContent ?? res;
              },
            },
            { signal: controller.signal }
          );
          if (reg && typeof (reg as Promise<any>).then === 'function') {
            (reg as Promise<any>)
              .then((resolved) => {
                if (resolved && typeof resolved.unregister === 'function') {
                  unregisterFns.push(() => resolved.unregister());
                }
              })
              .catch((err: any) => {
                // Chromium's native document.modelContext.registerTool rejects its promise with AbortError
                // when controller.abort() tears down the tool (e.g. React StrictMode remount or unmount).
                if (err?.name === 'AbortError' || controller.signal.aborted) return;
                console.warn(`WebMCP async registerTool(${tool.name}) notice:`, err);
              });
          } else if (reg && typeof reg.unregister === 'function') {
            unregisterFns.push(() => reg.unregister());
          }
        } catch (err) {
          console.warn(`WebMCP registerTool(${tool.name}) notice:`, err);
        }
      }
    }

    const publicApi = {
      protocolVersion: '2026-01-webmcp',
      transport,
      toolCount: STUDIO_WEBMCP_TOOLS.length,
      listTools: () => STUDIO_WEBMCP_TOOLS,
      callTool,
      handleJsonRpc,
    };

    (window as any).omlilaWebMcp = publicApi;
    window.dispatchEvent(
      new CustomEvent('omlila:webmcp-ready', {
        detail: { transport, toolCount: STUDIO_WEBMCP_TOOLS.length },
      })
    );
  }

  return {
    transport,
    toolCount: STUDIO_WEBMCP_TOOLS.length,
    listTools: () => STUDIO_WEBMCP_TOOLS,
    callTool,
    handleJsonRpc,
    dispose: () => {
      controller.abort();
      unregisterFns.forEach((fn) => {
        try {
          fn();
        } catch {}
      });
    },
  };
}
