import React, { useEffect } from 'react';
import type { AspectRatio, ExportConfig, ExportStatus, ResolutionQuality } from '../types';
import { QUALITY_CONFIGS } from '../types';
import { estimateExportBytes, formatEstimatedSize } from '../utils/studioTimeline';
import {
  Download,
  CheckCircle,
  Loader2,
  X,
  Film,
  AlertTriangle,
  Smartphone,
  Monitor,
  Sparkles,
  SlidersHorizontal,
  ChevronDown,
  BarChart2,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface ExportModalProps {
  status: ExportStatus;
  exportConfig: ExportConfig;
  durationSec?: number;
  isClippedRange?: boolean;
  onConfigChange: (newConfig: ExportConfig) => void;
  onStartExport: () => void;
  onClose: () => void;
}

interface PlatformPreset {
  id: string;
  title: string;
  subtitle: string;
  aspectRatio?: AspectRatio;
  quality: ResolutionQuality;
  fps: 24 | 30 | 60;
  icon: React.ComponentType<{ className?: string }>;
}

const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    id: 'reels-1080',
    title: 'Reels / Shorts / TikTok',
    subtitle: '1080p • 30 FPS • Fast & sharp',
    aspectRatio: '9:16',
    quality: '1080p',
    fps: 30,
    icon: Smartphone,
  },
  {
    id: 'youtube-1080',
    title: 'YouTube Full HD',
    subtitle: '1080p • 30 FPS • Balanced size',
    aspectRatio: '16:9',
    quality: '1080p',
    fps: 30,
    icon: Monitor,
  },
  {
    id: 'youtube-4k',
    title: 'YouTube 4K Ultra HD',
    subtitle: '2160p • 30 FPS • Maximum detail',
    aspectRatio: '16:9',
    quality: '2160p',
    fps: 30,
    icon: Sparkles,
  },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  status,
  exportConfig,
  durationSec = 24,
  isClippedRange = false,
  onConfigChange,
  onStartExport,
  onClose,
}) => {
  useEffect(() => {
    if (status.stage === 'completed') {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.65 },
      });
    }
  }, [status.stage]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !status.isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status.isExporting, onClose]);

  const targetQualityConfig = QUALITY_CONFIGS[exportConfig.quality];
  const targetDims = targetQualityConfig.getDimensions(exportConfig.aspectRatio);
  const effectiveBitrate = exportConfig.customBitrate || targetQualityConfig.bitrate;
  const activeBitrateMbps = effectiveBitrate / 1_000_000;
  const estBytes = estimateExportBytes(
    Math.min(effectiveBitrate, exportConfig.quality === '2160p' ? 24_000_000 : 12_000_000),
    durationSec,
    192_000
  );
  const estSizeLabel = formatEstimatedSize(estBytes);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !status.isExporting) {
          onClose();
        }
      }}
    >
      <div className="md-surface-container-high w-full max-w-lg p-6 relative space-y-5 max-h-[90vh] overflow-y-auto shadow-[var(--md-sys-elevation-5)]">
        {/* Close Button */}
        {!status.isExporting && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="p-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] absolute top-4 right-4 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {/* Header */}
        <div className="flex items-start gap-3.5 pr-8">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              status.stage === 'completed'
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-primary)]'
                : status.stage === 'error'
                ? 'bg-rose-950/60 text-rose-300'
                : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-primary)]'
            }`}
          >
            {status.stage === 'completed' ? (
              <CheckCircle className="w-5 h-5" aria-hidden="true" />
            ) : status.stage === 'error' ? (
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Film className="w-5 h-5" aria-hidden="true" />
            )}
          </div>

          <div>
            <h2 id="export-modal-title" className="text-base font-bold text-[var(--md-sys-color-on-surface)] m-0">
              {status.stage === 'completed'
                ? 'Your Video is Ready'
                : status.stage === 'error'
                ? 'Export Failed'
                : status.stage === 'muxing' || status.progress >= 99
                ? 'Finalizing MP4 File…'
                : status.isExporting
                ? 'Exporting Video Locally…'
                : 'Export MP4 Video'}
            </h2>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1 m-0">
              {status.stage === 'completed'
                ? `Rendered locally in ${status.resolutionText} at ${status.fps} FPS.`
                : status.stage === 'error'
                ? status.errorMessage || 'An error occurred during encoding.'
                : status.isExporting
                ? 'Encoded privately in your browser via WebCodecs — no uploads.'
                : 'Pick a platform preset below, or expand Advanced Encoding for custom specs.'}
            </p>
          </div>
        </div>

        {/* IDLE CONFIGURATION FORM */}
        {status.stage === 'idle' && !status.isExporting && (
          <div className="space-y-4">
            {/* 1. Easy Platform Presets */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                Quick Platform Presets
              </span>
              <div className="grid grid-cols-1 gap-2">
                {PLATFORM_PRESETS.map((preset) => {
                  const Icon = preset.icon;
                  const isActive =
                    exportConfig.quality === preset.quality &&
                    exportConfig.fps === preset.fps &&
                    (!preset.aspectRatio || exportConfig.aspectRatio === preset.aspectRatio);
                  const dims = QUALITY_CONFIGS[preset.quality].getDimensions(
                    preset.aspectRatio || exportConfig.aspectRatio
                  );
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onConfigChange({
                          ...exportConfig,
                          aspectRatio: preset.aspectRatio || exportConfig.aspectRatio,
                          quality: preset.quality,
                          fps: preset.fps,
                          customBitrate: undefined,
                        })
                      }
                      aria-pressed={isActive}
                      className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                        isActive
                          ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold">{preset.title}</div>
                          <div className="text-[11px] opacity-75">{preset.subtitle}</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums opacity-85 shrink-0">
                        {dims.width}×{dims.height}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Output Summary Strip */}
            <div className="rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-[var(--md-sys-color-on-surface-variant)]">
                Output:{' '}
                <strong className="text-[var(--md-sys-color-on-surface)] font-mono tabular-nums">
                  {targetDims.width}×{targetDims.height}
                </strong>{' '}
                ·{' '}
                <span className="font-mono tabular-nums">{exportConfig.fps} FPS</span>
                {' · '}
                <span className="font-mono tabular-nums">
                  {durationSec.toFixed(1)}s{isClippedRange ? ' (Clipped)' : ''}
                </span>
              </div>
              {estSizeLabel && (
                <span className="text-[11px] font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
                  Est. {estSizeLabel}
                </span>
              )}
            </div>

            {/* 2. Explore Deep: Advanced Encoding Settings */}
            <details className="rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden group">
              <summary className="px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--md-sys-color-on-surface)] cursor-pointer hover:bg-[var(--md-sys-color-surface-container-highest)]/50 transition">
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                  <span>Advanced Encoding (Resolution, FPS & Bitrate)</span>
                </span>
                <ChevronDown className="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>

              <div className="px-3.5 pb-3.5 pt-2.5 space-y-3.5 border-t border-[var(--md-sys-color-outline-variant)]">
                {/* Resolution */}
                <div>
                  <span className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
                    Resolution
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['720p', '1080p', '1440p', '2160p'] as ResolutionQuality[]).map((q) => {
                      const active = exportConfig.quality === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => onConfigChange({ ...exportConfig, quality: q, customBitrate: undefined })}
                          className={`py-1.5 rounded-lg text-xs font-mono border cursor-pointer ${
                            active
                              ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                              : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                          }`}
                        >
                          {q === '2160p' ? '4K' : q}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Frame Rate */}
                <div>
                  <span className="block text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] mb-1.5">
                    Frame Rate
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([24, 30, 60] as (24 | 30 | 60)[]).map((fpsVal) => (
                      <button
                        key={fpsVal}
                        type="button"
                        onClick={() => onConfigChange({ ...exportConfig, fps: fpsVal })}
                        className={`py-1.5 rounded-lg text-xs font-mono border cursor-pointer ${
                          exportConfig.fps === fpsVal
                            ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]'
                        }`}
                      >
                        {fpsVal} FPS
                      </button>
                    ))}
                  </div>
                </div>

                {/* Bitrate */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <label htmlFor="custom-bitrate-slider" className="text-[var(--md-sys-color-on-surface-variant)]">
                      Target Bitrate
                    </label>
                    <span className="font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                      {activeBitrateMbps.toFixed(1)} Mbps
                    </span>
                  </div>
                  <input
                    id="custom-bitrate-slider"
                    type="range"
                    min={4_000_000}
                    max={50_000_000}
                    step={1_000_000}
                    value={effectiveBitrate}
                    onChange={(e) => onConfigChange({ ...exportConfig, customBitrate: Number(e.target.value) })}
                  />
                </div>
              </div>
            </details>
          </div>
        )}

        {/* COMPLETION STATS */}
        {status.stage === 'completed' && (
          <div className="rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-primary)]/40 p-3.5 text-xs font-mono space-y-1.5 tabular-nums">
            <div className="flex items-center gap-1.5 font-sans font-semibold text-[var(--md-sys-color-primary)]">
              <BarChart2 className="w-4 h-4" aria-hidden="true" />
              <span>Export Complete</span>
            </div>
            {status.renderTimeSec && (
              <div className="flex justify-between text-[var(--md-sys-color-on-surface-variant)]">
                <span>Render Time</span>
                <span className="text-[var(--md-sys-color-on-surface)] font-semibold">{status.renderTimeSec.toFixed(2)}s</span>
              </div>
            )}
            {status.fileSizeBytes && (
              <div className="flex justify-between text-[var(--md-sys-color-on-surface-variant)]">
                <span>File Size</span>
                <span className="text-[var(--md-sys-color-on-surface)] font-semibold">
                  {(status.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                </span>
              </div>
            )}
          </div>
        )}

        {/* RENDER PROGRESS */}
        {status.isExporting && status.stage !== 'completed' && status.stage !== 'error' && (
          <div className="space-y-2.5" aria-live="polite">
            <div className="flex justify-between text-xs font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              <span>{status.resolutionText}</span>
              <span className="text-[var(--md-sys-color-primary)] font-semibold">{Math.round(status.progress)}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden">
              <div
                className="h-full bg-[var(--md-sys-color-primary)] transition-all duration-200"
                style={{ width: `${status.progress}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              <span>Frame {status.currentFrame} / {status.totalFrames}</span>
              <span>{status.fps} FPS</span>
            </div>
          </div>
        )}

        {/* PRIMARY ACTION FOOTER */}
        <div className="pt-1">
          {status.stage === 'idle' && !status.isExporting ? (
            <button
              type="button"
              onClick={onStartExport}
              className="md-button-filled w-full !py-3 flex items-center justify-center gap-2 text-sm"
            >
              <Film className="w-4 h-4" aria-hidden="true" />
              <span>Export {targetQualityConfig.badge} MP4</span>
            </button>
          ) : status.stage === 'completed' && status.downloadUrl ? (
            <a
              href={status.downloadUrl}
              download={`omlila_video_${exportConfig.quality}_${exportConfig.aspectRatio.replace(':', 'x')}.mp4`}
              className="md-button-filled w-full !py-3 flex items-center justify-center gap-2 text-sm no-underline"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download MP4 Video</span>
            </a>
          ) : status.stage === 'error' ? (
            <button type="button" onClick={onClose} className="md-button-tonal w-full !py-2.5">
              Close
            </button>
          ) : (
            <div className="flex items-center justify-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)] py-1.5" aria-live="polite">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--md-sys-color-primary)]" aria-hidden="true" />
              <span>Rendering locally via WebCodecs…</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
