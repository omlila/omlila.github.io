import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AspectRatio, LyricLine, MediaSequenceItem, PipOverlayConfig, StyleConfig } from '../types';
import { ASPECT_RATIOS } from '../types';
import { renderLyricFrame } from '../utils/canvasRenderer';
import { calculateEffectivePlaybackRate, calculateVideoTime, calculateSceneTransition } from '../utils/videoSequencerEngine';
import {
  calculatePipFrameGeometry,
  computePipDirectDragUpdate,
  type PipDirectDragMode,
} from '../utils/visualEffects';

export type CanvasDragMode = 'text' | 'background' | 'pip';

interface LyricCanvasRendererProps {
  lyrics: LyricLine[];
  currentTime: number;
  duration?: number;
  isPlaying?: boolean;
  style: StyleConfig;
  aspectRatio: AspectRatio;
  bgMediaUrl?: string;
  mediaItems?: MediaSequenceItem[];
  onUpdateMediaItems?: (items: MediaSequenceItem[]) => void;
  onRecordHistory?: () => void;
  dragMode?: CanvasDragMode;
  onDragModeChange?: (mode: CanvasDragMode) => void;
  className?: string;
  onStyleChange?: (newStyle: StyleConfig) => void;
  beatStrength?: number; // 0-1 from Web Audio beat detection
  bpm?: number;
  watermarkImg?: HTMLImageElement | null; // Pre-loaded watermark image
}

export const LyricCanvasRenderer: React.FC<LyricCanvasRendererProps> = ({
  lyrics,
  currentTime,
  duration = 0,
  isPlaying = false,
  style,
  aspectRatio,
  bgMediaUrl,
  mediaItems = [],
  onUpdateMediaItems,
  onRecordHistory,
  dragMode: controlledDragMode,
  onDragModeChange,
  className = '',
  onStyleChange,
  beatStrength = 0,
  bpm = 0,
  watermarkImg,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipDragCleanupRef = useRef<(() => void) | null>(null);
  const mediaItemsRef = useRef(mediaItems);
  mediaItemsRef.current = mediaItems;
  const [pipDragHud, setPipDragHud] = useState<{
    mode: PipDirectDragMode;
    snappedCenterX: boolean;
    snappedCenterY: boolean;
  } | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const loadedMediaCache = useRef<Map<string, HTMLImageElement | HTMLVideoElement>>(new Map());
  const [bgLoaded, setBgLoaded] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const targetDim = ASPECT_RATIOS[aspectRatio] || ASPECT_RATIOS['9:16'];

  // Helper: cache media elements cleanly by (slot + id + type + raw URL) so Flip, Replace, and image/video swaps never read stale assets
  const getOrCreateCachedMedia = (
    cacheKey: string,
    url: string,
    type: 'image' | 'video',
    trimStartSec?: number
  ): HTMLImageElement | HTMLVideoElement | null => {
    if (!url) return null;
    const existing = loadedMediaCache.current.get(cacheKey);
    if (existing) return existing;

    if (type === 'video') {
      const video = document.createElement('video');
      video.preload = 'auto';
      if (!url.startsWith('blob:') && !url.startsWith('data:')) {
        video.crossOrigin = 'anonymous';
      }
      video.src = url;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      loadedMediaCache.current.set(cacheKey, video);

      video.onloadedmetadata = () => {
        const initialTime = Math.max(0.001, trimStartSec ?? 0.001);
        video.currentTime = initialTime;
        setBgLoaded(Date.now());
      };
      video.onloadeddata = () => setBgLoaded(Date.now());
      video.oncanplay = () => setBgLoaded(Date.now());
      video.onseeked = () => setBgLoaded(Date.now());
      video.load();
      return video;
    }

    const img = new Image();
    if (!url.startsWith('blob:') && !url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.src = url;
    img.onload = () => setBgLoaded(Date.now());
    loadedMediaCache.current.set(cacheKey, img);
    return img;
  };

  // Preload sequence images, videos, AND Picture-in-Picture / Dual-Scene overlays cleanly
  useEffect(() => {
    if (!mediaItems || mediaItems.length === 0) return;

    mediaItems.forEach((item) => {
      if (item.url) {
        getOrCreateCachedMedia(`main:${item.id}:${item.type}:${item.url}`, item.url, item.type, item.trimStartSec);
      }
      if (item.pipOverlay?.enabled && item.pipOverlay.mediaUrl) {
        getOrCreateCachedMedia(
          `pip:${item.id}:${item.pipOverlay.mediaType}:${item.pipOverlay.mediaUrl}`,
          item.pipOverlay.mediaUrl,
          item.pipOverlay.mediaType,
          item.pipOverlay.trimStartSec
        );
      }
    });
  }, [mediaItems]);

  // Fail-safe media element resolver (never returns stale elements across Flip / Replace / URL updates)
  const getMediaElement = (item: MediaSequenceItem | undefined): HTMLImageElement | HTMLVideoElement | null => {
    if (!item || !item.url) return null;
    return getOrCreateCachedMedia(`main:${item.id}:${item.type}:${item.url}`, item.url, item.type, item.trimStartSec);
  };

  // Keep bg media element updated
  useEffect(() => {
    if (!bgMediaUrl || mediaItems.length > 0) return;
    
    if (bgMediaUrl.match(/\.(mp4|webm|mov)$/i) || bgMediaUrl.startsWith('blob:')) {
      const video = document.createElement('video');
      video.src = bgMediaUrl;
      if (!bgMediaUrl.startsWith('blob:')) {
        video.crossOrigin = 'anonymous';
      }
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.onloadeddata = () => {
        bgVideoRef.current = video;
        bgImageRef.current = null;
        setBgLoaded(Date.now());
      };
      video.play().catch(() => {});
    } else {
      const img = new Image();
      if (!bgMediaUrl.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }
      img.src = bgMediaUrl;
      img.onload = () => {
        bgImageRef.current = img;
        bgVideoRef.current = null;
        setBgLoaded(Date.now());
      };
    }
  }, [bgMediaUrl, mediaItems.length]);

  // Determine active media element based on sequence timeline using robust engine
  const getActiveSequenceMedia = () => {
    if (mediaItems && mediaItems.length > 0) {
      const sceneInfo = calculateSceneTransition(
        currentTime,
        mediaItems,
        style.sequenceTransitionDuration ?? style.sequenceCrossfadeDuration ?? 0.8,
        style.sequenceTransitionType ?? 'crossfade'
      );

      if (sceneInfo) {
        const item = sceneInfo.activeItem;
        const media = getMediaElement(item);
        const mediaTransform = item.transform;

        // Sync video smoothly with direction, trimming, slow motion & time-stretching support
        if (media && media instanceof HTMLVideoElement) {
          const vidDuration = (media.duration && !isNaN(media.duration) && media.duration > 0) ? media.duration : 100;
          const effectiveSpeed = calculateEffectivePlaybackRate(item, style.videoPlaybackRate ?? 1.0, vidDuration, sceneInfo.incomingTransitionDuration);
          media.playbackRate = effectiveSpeed;

          const expectedVideoTime = calculateVideoTime(item, sceneInfo.timeInSceneContinuous, vidDuration, sceneInfo.incomingTransitionDuration);
          const direction = item.playbackDirection || 'forward';

          if (isPlaying) {
            if (direction === 'forward') {
              if (media.paused) {
                media.play().catch(() => {});
              }
              // Only seek on noticeable drift (>0.6s) so video decoders run smoothly without frame-drop stutter
              if (Math.abs(media.currentTime - expectedVideoTime) > 0.6) {
                media.currentTime = expectedVideoTime;
              }
            } else {
              // Reverse, Boomerang, or Freeze Frame: Throttle seeking so hardware decoder doesn't stall
              if (!media.paused) {
                media.pause();
              }
              if (Math.abs(media.currentTime - expectedVideoTime) > 0.08) {
                media.currentTime = expectedVideoTime;
              }
            }
          } else {
            if (!media.paused) {
              media.pause();
            }
            if (Math.abs(media.currentTime - expectedVideoTime) > 0.05) {
              media.currentTime = expectedVideoTime;
            }
          }
        }

        // Prepare next transitioning media layer with smooth simultaneous playback
        let nextMedia = null;
        let nextMediaTransform = undefined;

        if (sceneInfo.isInTransition && sceneInfo.nextItem) {
          const nextItem = sceneInfo.nextItem;
          nextMedia = getMediaElement(nextItem);
          nextMediaTransform = nextItem.transform;

          if (nextMedia && nextMedia instanceof HTMLVideoElement) {
            const nextDuration = (nextMedia.duration && !isNaN(nextMedia.duration) && nextMedia.duration > 0) ? nextMedia.duration : 100;
            const incomingTransDur = item.transitionDurationSec ?? (style.sequenceTransitionDuration ?? 0.8);
            const nextExpectedTime = calculateVideoTime(
              nextItem, 
              sceneInfo.transitionProgress * incomingTransDur, 
              nextDuration, 
              incomingTransDur
            );
            const nextDir = nextItem.playbackDirection || 'forward';

            if (isPlaying && nextDir === 'forward') {
              nextMedia.playbackRate = calculateEffectivePlaybackRate(nextItem, style.videoPlaybackRate ?? 1.0, nextDuration, incomingTransDur);
              if (nextMedia.paused) {
                nextMedia.play().catch(() => {});
              }
              // Prime incoming video decoder cleanly when entering transition window
              if (sceneInfo.transitionProgress < 0.08 || Math.abs(nextMedia.currentTime - nextExpectedTime) > 0.6) {
                if (Math.abs(nextMedia.currentTime - nextExpectedTime) > 0.25) {
                  nextMedia.currentTime = nextExpectedTime;
                }
              }
            } else {
              if (!nextMedia.paused) {
                nextMedia.pause();
              }
              if (Math.abs(nextMedia.currentTime - nextExpectedTime) > 0.08) {
                nextMedia.currentTime = nextExpectedTime;
              }
            }
          }
        }

        // Resolve & sync optional Picture-in-Picture / Dual-Scene overlay element
        let pipMedia: HTMLImageElement | HTMLVideoElement | null = null;
        if (item.pipOverlay?.enabled && item.pipOverlay.mediaUrl) {
          pipMedia = getOrCreateCachedMedia(
            `pip:${item.id}:${item.pipOverlay.mediaType}:${item.pipOverlay.mediaUrl}`,
            item.pipOverlay.mediaUrl,
            item.pipOverlay.mediaType,
            item.pipOverlay.trimStartSec
          );
          if (pipMedia instanceof HTMLVideoElement) {
            const pDur = pipMedia.duration && isFinite(pipMedia.duration) && pipMedia.duration > 0 ? pipMedia.duration : 100;
            const startOff = Math.max(0, item.pipOverlay.startOffsetSec ?? 0);
            const relT = Math.max(0, sceneInfo.timeInScene - startOff);
            const targetPipT = ((item.pipOverlay.trimStartSec ?? 0) + relT) % pDur;
            if (isPlaying) {
              if (pipMedia.paused) pipMedia.play().catch(() => {});
              if (Math.abs(pipMedia.currentTime - targetPipT) > 0.6) {
                pipMedia.currentTime = targetPipT;
              }
            } else {
              if (!pipMedia.paused) pipMedia.pause();
              if (Math.abs(pipMedia.currentTime - targetPipT) > 0.08) {
                pipMedia.currentTime = targetPipT;
              }
            }
          }
        }

        // Pause any inactive background video elements to keep audio/video tightly synced
        loadedMediaCache.current.forEach((el) => {
          if (el instanceof HTMLVideoElement && el !== media && el !== nextMedia && el !== pipMedia && !el.paused) {
            el.pause();
          }
        });

        return {
          media: media || null,
          activeItem: item,
          mediaTransform,
          nextMedia: nextMedia || null,
          nextMediaTransform,
          transitionProgress: sceneInfo.transitionProgress,
          transitionType: sceneInfo.transitionType,
          pipMedia,
          pipConfig: item.pipOverlay || null,
          timeInScene: sceneInfo.timeInScene,
          sceneDuration: item.durationSec || 5,
          clipColorLook: item.colorLook,
        };
      }
    }

    return {
      media: style.backgroundType === 'image' ? bgImageRef.current : bgVideoRef.current,
      activeItem: null,
      mediaTransform: undefined,
      nextMedia: null,
      nextMediaTransform: undefined,
      transitionProgress: 0,
      transitionType: style.sequenceTransitionType || 'crossfade',
      pipMedia: null,
      pipConfig: null,
      timeInScene: 0,
      sceneDuration: 5,
      clipColorLook: undefined,
    };
  };

  // Clean, synchronized 60fps render execution
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      media,
      mediaTransform,
      nextMedia,
      nextMediaTransform,
      transitionProgress,
      transitionType,
      pipMedia,
      pipConfig,
      timeInScene,
      sceneDuration,
      clipColorLook,
    } = getActiveSequenceMedia();

    // Attach beat strength and watermark as side-channel properties on ctx for renderer access
    (ctx as any)._beatStrength = beatStrength;
    (ctx as any)._bpm = bpm;
    if (watermarkImg) (ctx as any)._watermarkImg = watermarkImg;

    renderLyricFrame(
      ctx,
      targetDim.width,
      targetDim.height,
      lyrics,
      currentTime,
      duration,
      style,
      media,
      nextMedia,
      transitionProgress,
      mediaTransform,
      nextMediaTransform,
      transitionType,
      pipMedia,
      pipConfig,
      timeInScene,
      sceneDuration,
      clipColorLook
    );
  }, [lyrics, currentTime, duration, isPlaying, style, aspectRatio, targetDim, bgLoaded, mediaItems, beatStrength, bpm, watermarkImg]);

  // Compute live geometry of active clip's PiP / Split Screen for direct-canvas drag & resize
  const activePipState = useMemo(() => {
    if (!mediaItems || mediaItems.length === 0) return null;
    const sceneInfo = calculateSceneTransition(
      currentTime,
      mediaItems,
      style.sequenceTransitionDuration ?? style.sequenceCrossfadeDuration ?? 0.8,
      style.sequenceTransitionType ?? 'crossfade'
    );
    if (!sceneInfo?.activeItem) return null;
    const activeItem = sceneInfo.activeItem;
    const pip = activeItem.pipOverlay;
    if (!pip || !pip.enabled) return null;
    const geom = calculatePipFrameGeometry(
      targetDim.width,
      targetDim.height,
      pip,
      sceneInfo.timeInScene,
      activeItem.durationSec || 5
    );
    if (!geom.visible || geom.isDoubleExposure) return null;
    return { activeItem, pip, geom };
  }, [
    mediaItems,
    currentTime,
    style.sequenceTransitionDuration,
    style.sequenceCrossfadeDuration,
    style.sequenceTransitionType,
    targetDim.width,
    targetDim.height,
  ]);

  const hasActivePip = Boolean(activePipState);
  const [internalDragMode, setInternalDragMode] = useState<CanvasDragMode>('text');
  const prevHadPipRef = useRef(false);

  // Automatically enter PiP mode when uncontrolled (controlled mode is managed cleanly by CanvasViewport)
  useEffect(() => {
    if (controlledDragMode !== undefined) return;
    if (hasActivePip && !prevHadPipRef.current) {
      setInternalDragMode('pip');
    } else if (!hasActivePip && prevHadPipRef.current) {
      setInternalDragMode((prev) => (prev === 'pip' ? 'text' : prev));
    }
    prevHadPipRef.current = hasActivePip;
  }, [hasActivePip, controlledDragMode]);

  const activeDragMode = controlledDragMode ?? internalDragMode;
  const setDragMode = (next: CanvasDragMode) => {
    setInternalDragMode(next);
    onDragModeChange?.(next);
  };

  const effectiveDragMode: CanvasDragMode =
    activeDragMode === 'pip' && !hasActivePip ? 'text' : activeDragMode;

  const updatePositionFromEvent = (e: React.PointerEvent<HTMLCanvasElement>, isStart: boolean = false) => {
    if (!onStyleChange) return;
    // Strict lock: never disturb lyrics or background when in PiP mode
    if (effectiveDragMode === 'pip') return;
    
    // For background panning, we want relative movement rather than absolute positioning
    if (effectiveDragMode === 'background') {
      if (isStart) return; // Don't jump on click, only move on drag
      
      const rect = e.currentTarget.getBoundingClientRect();
      const movementX = (e.movementX / rect.width) * 100;
      const movementY = (e.movementY / rect.height) * 100;
      
      if (movementX !== 0 || movementY !== 0) {
        if (onUpdateMediaItems && mediaItems.length > 0) {
          const { activeItem } = getActiveSequenceMedia();
          if (activeItem) {
            const updatedItems = mediaItems.map(item => {
              if (item.id === activeItem.id) {
                const currentTransform = item.transform || style.backgroundTransform || { scale: 1, offsetXPercent: 0, offsetYPercent: 0, fitMode: 'cover' };
                return {
                  ...item,
                  transform: {
                    ...currentTransform,
                    offsetXPercent: Math.min(50, Math.max(-50, (currentTransform.offsetXPercent ?? 0) + movementX)),
                    offsetYPercent: Math.min(50, Math.max(-50, (currentTransform.offsetYPercent ?? 0) + movementY)),
                  }
                };
              }
              return item;
            });
            onUpdateMediaItems(updatedItems);
          }
        } else {
          onStyleChange({
            ...style,
            backgroundTransform: {
              ...style.backgroundTransform,
              scale: style.backgroundTransform?.scale ?? 1.0,
              fitMode: style.backgroundTransform?.fitMode ?? 'cover',
              offsetXPercent: Math.min(50, Math.max(-50, (style.backgroundTransform?.offsetXPercent ?? 0) + movementX)),
              offsetYPercent: Math.min(50, Math.max(-50, (style.backgroundTransform?.offsetYPercent ?? 0) + movementY)),
            },
          });
        }
      }
    } else {
      // Lyrics dragging is absolute
      if (style.showLyrics === false) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = Math.min(90, Math.max(10, ((e.clientX - rect.left) / rect.width) * 100));
      const relY = Math.min(90, Math.max(10, ((e.clientY - rect.top) / rect.height) * 100));
  
      onStyleChange({
        ...style,
        textPosition: {
          preset: 'custom',
          offsetXPercent: Math.round(relX),
          offsetYPercent: Math.round(relY),
          scale: style.textPosition?.scale ?? 1.0,
        },
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onStyleChange) return;
    // Never move lyrics or background when in PiP mode
    if (effectiveDragMode === 'pip') return;
    if (effectiveDragMode === 'text' && style.showLyrics === false) return;
    
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    updatePositionFromEvent(e, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging || !onStyleChange || effectiveDragMode === 'pip') return;
    updatePositionFromEvent(e, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !onStyleChange) return;

    const handleWheelNative = (e: WheelEvent) => {
      if (effectiveDragMode !== 'background') return;
      
      e.preventDefault();
      // Logic for scaling is handled by React's synthetic onWheel handler
    };

    canvas.addEventListener('wheel', handleWheelNative, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheelNative);
  }, [effectiveDragMode, style, onStyleChange]);

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!onStyleChange || effectiveDragMode !== 'background') return;
    
    // Determine zoom direction
    const zoomDelta = e.deltaY > 0 ? -0.1 : 0.1;
    const currentScale = style.backgroundTransform?.scale ?? 1.0;
    const newScale = Math.min(3.0, Math.max(0.5, currentScale + zoomDelta));

    if (newScale !== currentScale) {
      if (onUpdateMediaItems && mediaItems.length > 0) {
        const { activeItem } = getActiveSequenceMedia();
        if (activeItem) {
          const updatedItems = mediaItems.map(item => {
            if (item.id === activeItem.id) {
              const currentTransform = item.transform || style.backgroundTransform || { scale: 1, offsetXPercent: 0, offsetYPercent: 0, fitMode: 'cover' };
              return {
                ...item,
                transform: {
                  ...currentTransform,
                  scale: Number(newScale.toFixed(2)),
                }
              };
            }
            return item;
          });
          onUpdateMediaItems(updatedItems);
        }
      } else {
        onStyleChange({
          ...style,
          backgroundTransform: {
            ...style.backgroundTransform,
            fitMode: style.backgroundTransform?.fitMode ?? 'cover',
            offsetXPercent: style.backgroundTransform?.offsetXPercent ?? 0,
            offsetYPercent: style.backgroundTransform?.offsetYPercent ?? 0,
            scale: Number(newScale.toFixed(2)),
          },
        });
      }
    }
  };

  useEffect(() => {
    return () => {
      pipDragCleanupRef.current?.();
    };
  }, []);

  const patchClipPip = (clipId: string, patch: Partial<PipOverlayConfig>) => {
    if (!onUpdateMediaItems) return;
    const currentItems = mediaItemsRef.current;
    onUpdateMediaItems(
      currentItems.map((it) =>
        it.id === clipId && it.pipOverlay
          ? { ...it, pipOverlay: { ...it.pipOverlay, ...patch } }
          : it
      )
    );
  };

  const handleStartPipDrag = (mode: PipDirectDragMode, e: React.PointerEvent<HTMLElement>) => {
    if (!onUpdateMediaItems || !activePipState) return;
    e.stopPropagation();
    e.preventDefault();
    pipDragCleanupRef.current?.();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    onRecordHistory?.();
    const startX = e.clientX;
    const startY = e.clientY;
    const clipId = activePipState.activeItem.id;
    const initialPip: PipOverlayConfig = { ...activePipState.pip };

    setPipDragHud({ mode, snappedCenterX: false, snappedCenterY: false });

    const onWinMove = (ev: PointerEvent) => {
      const deltaNormX = (ev.clientX - startX) / rect.width;
      const deltaNormY = (ev.clientY - startY) / rect.height;
      const res = computePipDirectDragUpdate(
        initialPip,
        mode,
        deltaNormX,
        deltaNormY,
        targetDim.width,
        targetDim.height
      );
      patchClipPip(clipId, res.patch);
      setPipDragHud({
        mode,
        snappedCenterX: res.snappedCenterX,
        snappedCenterY: res.snappedCenterY,
      });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinUp);
      pipDragCleanupRef.current = null;
    };

    const onWinUp = () => {
      cleanup();
      setPipDragHud(null);
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinUp);
    pipDragCleanupRef.current = cleanup;
  };

  const handlePipWheelResize = (e: React.WheelEvent<HTMLElement>) => {
    if (!onUpdateMediaItems || !activePipState || activePipState.geom.isSplit) return;
    e.stopPropagation();
    const step = e.deltaY > 0 ? -2 : 2;
    const nextScale = Math.max(15, Math.min(60, (activePipState.pip.scalePercent || 32) + step));
    if (nextScale !== activePipState.pip.scalePercent) {
      patchClipPip(activePipState.activeItem.id, { scalePercent: nextScale });
    }
  };

  const handleResetPipPosition = (e: React.MouseEvent<HTMLElement>) => {
    if (!onUpdateMediaItems || !activePipState) return;
    e.stopPropagation();
    onRecordHistory?.();
    patchClipPip(activePipState.activeItem.id, { offsetXPercent: 0, offsetYPercent: 0 });
  };

  return (
    <div className={`group/stage relative flex items-center justify-center overflow-hidden rounded-xl border border-white/10 ${className}`}>
      <canvas
        ref={canvasRef}
        data-studio-preview-canvas="true"
        width={targetDim.width}
        height={targetDim.height}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className={`w-full h-full object-contain max-h-[75vh] ${
          !onStyleChange || effectiveDragMode === 'pip'
            ? 'cursor-default'
            : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Magnetic Alignment Center Guides (preview-only, never exported to MP4) */}
      {pipDragHud?.snappedCenterX && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-px border-l border-dashed border-emerald-400/90 z-20 shadow-[0_0_6px_rgba(52,211,153,0.7)]"
        />
      )}
      {pipDragHud?.snappedCenterY && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-px border-t border-dashed border-emerald-400/90 z-20 shadow-[0_0_6px_rgba(52,211,153,0.7)]"
        />
      )}

      {/* Direct-Manipulation PiP / Split-Screen Stage Handles (active ONLY in PiP mode so lyrics never collide) */}
      {onUpdateMediaItems && effectiveDragMode === 'pip' && activePipState && !activePipState.geom.isSplit && (
        <div
          role="button"
          tabIndex={0}
          data-pip-handle="move"
          aria-label="Drag Picture-in-Picture overlay to reposition. Double-click to reset."
          title="Drag to move PiP anywhere • Drag corner dot or scroll to resize • Double-click to reset"
          style={{
            left: `${(activePipState.geom.overlayRect.x / targetDim.width) * 100}%`,
            top: `${(activePipState.geom.overlayRect.y / targetDim.height) * 100}%`,
            width: `${(activePipState.geom.overlayRect.w / targetDim.width) * 100}%`,
            height: `${(activePipState.geom.overlayRect.h / targetDim.height) * 100}%`,
            borderRadius: activePipState.geom.isCircle ? '9999px' : '10px',
            transform: activePipState.geom.scale !== 1 ? `scale(${activePipState.geom.scale})` : undefined,
          }}
          onPointerDown={(e) => handleStartPipDrag('move', e)}
          onDoubleClick={handleResetPipPosition}
          onWheel={handlePipWheelResize}
          className={`group/pipbox absolute z-20 touch-none select-none transition-opacity duration-150 ${
            pipDragHud
              ? 'opacity-100 ring-2 ring-emerald-400 cursor-grabbing'
              : 'opacity-0 hover:opacity-100 focus-visible:opacity-100 ring-2 ring-emerald-400/85 cursor-grab'
          }`}
        >
          {/* Floating Live Pill on Hover / Drag (flips below box when near top edge so it never overlaps stage controls) */}
          <div
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/85 border border-emerald-400/70 text-[10px] font-mono font-semibold text-white whitespace-nowrap shadow-md ${
              activePipState.geom.overlayRect.y / targetDim.height < 0.16 ? '-bottom-7' : '-top-7'
            }`}
          >
            {pipDragHud?.mode === 'resize-se'
              ? `Resize PiP · ${activePipState.pip.scalePercent}%`
              : pipDragHud?.snappedCenterX && pipDragHud?.snappedCenterY
              ? 'Centered'
              : pipDragHud?.snappedCenterX
              ? 'Center X'
              : pipDragHud?.snappedCenterY
              ? 'Center Y'
              : `Drag PiP · ${activePipState.pip.scalePercent}%`}
          </div>

          {/* Bottom-Right Direct Corner Resize Handle */}
          <div
            role="slider"
            tabIndex={0}
            data-pip-handle="resize-se"
            aria-label="Drag corner to resize Picture-in-Picture overlay"
            aria-valuemin={15}
            aria-valuemax={60}
            aria-valuenow={activePipState.pip.scalePercent}
            title="Drag corner to resize PiP"
            onPointerDown={(e) => handleStartPipDrag('resize-se', e)}
            onDoubleClick={(e) => e.stopPropagation()}
            className="absolute -right-2 -bottom-2 w-4 h-4 rounded-full bg-emerald-400 border-2 border-zinc-950 shadow-md cursor-nwse-resize touch-none hover:scale-125 transition-transform"
          />
        </div>
      )}

      {/* Draggable Split-Screen Seam Divider (active ONLY in PiP mode so lyrics never collide) */}
      {onUpdateMediaItems && effectiveDragMode === 'pip' && activePipState && activePipState.geom.isSplit && activePipState.geom.dividerLine && (
        activePipState.pip.layout === 'split-lr' ? (
          <div
            role="slider"
            tabIndex={0}
            data-pip-handle="split-x"
            aria-label="Drag vertical divider to adjust Left / Right split ratio. Double-click to reset to 50/50."
            aria-valuemin={22}
            aria-valuemax={78}
            aria-valuenow={Math.round((activePipState.geom.primaryRect.w / targetDim.width) * 100)}
            title="Drag to resize Left / Right split • Double-click for 50 / 50"
            style={{ left: `${(activePipState.geom.primaryRect.w / targetDim.width) * 100}%` }}
            onPointerDown={(e) => handleStartPipDrag('split-x', e)}
            onDoubleClick={handleResetPipPosition}
            className={`absolute inset-y-0 -translate-x-1/2 w-5 z-20 flex items-center justify-center cursor-col-resize touch-none select-none transition-opacity duration-150 ${
              pipDragHud ? 'opacity-100' : 'opacity-0 group-hover/stage:opacity-100'
            }`}
          >
            <div className="px-1 py-2.5 rounded-full bg-black/85 border border-emerald-400/80 shadow-lg flex flex-col items-center gap-0.5">
              <span className="w-0.5 h-3 rounded-full bg-emerald-400" />
            </div>
            {pipDragHud?.mode === 'split-x' && (
              <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/85 border border-emerald-400/70 text-[10px] font-mono text-white whitespace-nowrap shadow-md">
                {Math.round((activePipState.geom.primaryRect.w / targetDim.width) * 100)}% /{' '}
                {100 - Math.round((activePipState.geom.primaryRect.w / targetDim.width) * 100)}%
              </div>
            )}
          </div>
        ) : (
          <div
            role="slider"
            tabIndex={0}
            data-pip-handle="split-y"
            aria-label="Drag horizontal divider to adjust Top / Bottom split ratio. Double-click to reset to 50/50."
            aria-valuemin={22}
            aria-valuemax={78}
            aria-valuenow={Math.round((activePipState.geom.primaryRect.h / targetDim.height) * 100)}
            title="Drag to resize Top / Bottom split • Double-click for 50 / 50"
            style={{ top: `${(activePipState.geom.primaryRect.h / targetDim.height) * 100}%` }}
            onPointerDown={(e) => handleStartPipDrag('split-y', e)}
            onDoubleClick={handleResetPipPosition}
            className={`absolute inset-x-0 -translate-y-1/2 h-5 z-20 flex items-center justify-center cursor-row-resize touch-none select-none transition-opacity duration-150 ${
              pipDragHud ? 'opacity-100' : 'opacity-0 group-hover/stage:opacity-100'
            }`}
          >
            <div className="px-2.5 py-1 rounded-full bg-black/85 border border-emerald-400/80 shadow-lg flex items-center gap-0.5">
              <span className="h-0.5 w-3 rounded-full bg-emerald-400" />
            </div>
            {pipDragHud?.mode === 'split-y' && (
              <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-black/85 border border-emerald-400/70 text-[10px] font-mono text-white whitespace-nowrap shadow-md">
                {Math.round((activePipState.geom.primaryRect.h / targetDim.height) * 100)}% /{' '}
                {100 - Math.round((activePipState.geom.primaryRect.h / targetDim.height) * 100)}%
              </div>
            )}
          </div>
        )
      )}

      {/* Only show inline overlay mode switcher when used standalone outside CanvasViewport */}
      {onStyleChange && controlledDragMode === undefined && (
        <div className="absolute top-2.5 left-2.5 z-30 opacity-0 group-hover/stage:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
          <div className="bg-black/75 backdrop-blur-sm p-0.5 rounded-lg border border-white/15 flex items-center gap-0.5 shadow-lg pointer-events-auto">
            {hasActivePip && (
              <button
                type="button"
                onClick={() => setDragMode('pip')}
                title="Move or resize PiP (lyrics position locked)"
                className={`px-2 py-1 text-[10px] font-semibold rounded-md cursor-pointer transition ${effectiveDragMode === 'pip' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-white/85 hover:bg-white/15'}`}
              >
                {activePipState?.geom.isSplit ? 'Adjust Split' : 'Move PiP'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setDragMode('text')}
              className={`px-2 py-1 text-[10px] font-semibold rounded-md cursor-pointer transition ${effectiveDragMode === 'text' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-white/85 hover:bg-white/15'}`}
              disabled={style.showLyrics === false}
            >
              Move Text
            </button>
            <button
              type="button"
              onClick={() => setDragMode('background')}
              className={`px-2 py-1 text-[10px] font-semibold rounded-md cursor-pointer transition ${effectiveDragMode === 'background' ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'text-white/85 hover:bg-white/15'}`}
            >
              Pan Image
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
