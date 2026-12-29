import type { ColorLookPreset, PipBlendMode, PipLayoutPreset, PipOverlayConfig } from '../types/index.ts';

export interface ColorLookMeta {
  id: ColorLookPreset;
  label: string;
  description: string;
  filter: string;
  swatch: string;
}

export const COLOR_LOOK_PRESETS: ColorLookMeta[] = [
  {
    id: 'none',
    label: 'Original',
    description: 'Natural untouched color',
    filter: '',
    swatch: 'from-zinc-600 to-zinc-800',
  },
  {
    id: 'cinema-warm',
    label: 'Cinema Warm',
    description: 'Golden hour warmth & soft contrast',
    filter: 'contrast(1.08) saturate(1.16) sepia(0.16) brightness(1.02)',
    swatch: 'from-amber-600 to-orange-900',
  },
  {
    id: 'teal-orange',
    label: 'Teal & Orange',
    description: 'Film blockbuster punch',
    filter: 'contrast(1.14) saturate(1.25) hue-rotate(-8deg)',
    swatch: 'from-teal-500 to-orange-600',
  },
  {
    id: 'moody-contrast',
    label: 'Moody Dark',
    description: 'Deep shadows & muted highlights',
    filter: 'contrast(1.24) saturate(0.84) brightness(0.92)',
    swatch: 'from-slate-700 to-zinc-950',
  },
  {
    id: 'vintage-film',
    label: 'Vintage Film',
    description: 'Nostalgic analog fade',
    filter: 'sepia(0.28) contrast(1.06) brightness(0.98) saturate(0.85)',
    swatch: 'from-yellow-700 to-stone-800',
  },
  {
    id: 'crisp-bw',
    label: 'Crisp B&W',
    description: 'High-contrast monochrome',
    filter: 'grayscale(1) contrast(1.2) brightness(1.02)',
    swatch: 'from-zinc-200 to-zinc-900',
  },
  {
    id: 'dreamy-soft',
    label: 'Dreamy Glow',
    description: 'Airy lifted light & soft color',
    filter: 'brightness(1.07) contrast(0.93) saturate(1.14)',
    swatch: 'from-rose-400 to-indigo-700',
  },
];

export interface PipLayoutMeta {
  id: PipLayoutPreset;
  label: string;
  shortDesc: string;
}

export const PIP_LAYOUT_PRESETS: PipLayoutMeta[] = [
  { id: 'pip-br', label: 'Corner Bottom-Right', shortDesc: 'Classic creator PiP' },
  { id: 'pip-tr', label: 'Corner Top-Right', shortDesc: 'Upper inset card' },
  { id: 'pip-bl', label: 'Corner Bottom-Left', shortDesc: 'Lower-left inset' },
  { id: 'pip-tl', label: 'Corner Top-Left', shortDesc: 'Upper-left inset' },
  { id: 'split-tb', label: 'Top / Bottom Split', shortDesc: 'Reels 50/50 duet' },
  { id: 'split-lr', label: 'Left / Right Split', shortDesc: 'YouTube 50/50 split' },
  { id: 'circle-br', label: 'Circle Bubble', shortDesc: 'Reaction cam circle' },
  { id: 'double-exposure', label: 'Double Exposure', shortDesc: 'Soft blended scenes' },
];

export function getColorLookFilter(
  clipLook?: ColorLookPreset,
  globalLook?: ColorLookPreset
): string {
  const effective = clipLook && clipLook !== 'none' ? clipLook : globalLook || 'none';
  if (effective === 'none') return '';
  return COLOR_LOOK_PRESETS.find((p) => p.id === effective)?.filter || '';
}

export interface PipStylePresetDef {
  id: 'clean-frame' | 'soft-blend' | 'dreamy-glow' | 'frameless';
  label: string;
  shortDesc: string;
  patch: Partial<PipOverlayConfig>;
}

export const PIP_STYLE_PRESETS: PipStylePresetDef[] = [
  {
    id: 'clean-frame',
    label: 'Clean Frame',
    shortDesc: 'Crisp border + shadow',
    patch: {
      borderWidthPx: 3,
      borderColor: '#ffffff',
      borderRadiusPx: 18,
      shadowEnabled: true,
      edgeFeatherPx: 0,
      blendMode: 'normal',
      opacity: 1.0,
      fadeInSec: 0.6,
      fadeOutSec: 0.5,
    },
  },
  {
    id: 'soft-blend',
    label: 'Soft Blend',
    shortDesc: 'Feathered edge dissolve',
    patch: {
      borderWidthPx: 0,
      borderRadiusPx: 24,
      shadowEnabled: false,
      edgeFeatherPx: 42,
      blendMode: 'normal',
      opacity: 0.94,
      fadeInSec: 1.2,
      fadeOutSec: 1.0,
    },
  },
  {
    id: 'dreamy-glow',
    label: 'Dreamy Glow',
    shortDesc: 'Screen light blend',
    patch: {
      borderWidthPx: 0,
      borderRadiusPx: 28,
      shadowEnabled: false,
      edgeFeatherPx: 52,
      blendMode: 'screen',
      opacity: 0.85,
      fadeInSec: 1.5,
      fadeOutSec: 1.2,
    },
  },
  {
    id: 'frameless',
    label: 'Frameless',
    shortDesc: 'No border, clean cut',
    patch: {
      borderWidthPx: 0,
      borderRadiusPx: 14,
      shadowEnabled: true,
      edgeFeatherPx: 0,
      blendMode: 'normal',
      opacity: 1.0,
      fadeInSec: 0.4,
      fadeOutSec: 0.4,
    },
  },
];

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PipFrameGeometry {
  visible: boolean;
  overlayRect: RectBox;
  primaryRect: RectBox;
  radius: number;
  isCircle: boolean;
  isSplit: boolean;
  isDoubleExposure: boolean;
  dividerLine?: { x1: number; y1: number; x2: number; y2: number };
  alpha: number;
  scale: number;
  slideOffsetY: number;
  borderWidth: number;
  borderColor: string;
  featherPx: number;
  blendMode: PipBlendMode;
  shadowEnabled: boolean;
}

/**
 * Computes exact deterministic Canvas2D geometry and entry/exit animation state for
 * Picture-in-Picture, Split-Screen, Circle Reaction Bubble, and Double Exposure dual-scene layouts.
 */
export function calculatePipFrameGeometry(
  canvasWidth: number,
  canvasHeight: number,
  pip: PipOverlayConfig | undefined | null,
  timeInSceneSec: number,
  sceneDurationSec: number
): PipFrameGeometry {
  const fullRect: RectBox = { x: 0, y: 0, w: canvasWidth, h: canvasHeight };
  const hidden: PipFrameGeometry = {
    visible: false,
    overlayRect: fullRect,
    primaryRect: fullRect,
    radius: 0,
    isCircle: false,
    isSplit: false,
    isDoubleExposure: false,
    alpha: 0,
    scale: 1,
    slideOffsetY: 0,
    borderWidth: 0,
    borderColor: '#ffffff',
    featherPx: 0,
    blendMode: 'normal',
    shadowEnabled: false,
  };

  if (!pip || !pip.enabled || !pip.mediaUrl) return hidden;

  const safeDur = Math.max(0.5, sceneDurationSec || 5);
  const startOff = Math.max(0, pip.startOffsetSec ?? 0);
  const endOff =
    pip.endOffsetSec !== undefined && pip.endOffsetSec > startOff
      ? Math.min(safeDur, pip.endOffsetSec)
      : safeDur;

  if (timeInSceneSec < startOff || timeInSceneSec > endOff) {
    return hidden;
  }

  const activeSpan = Math.max(0.2, endOff - startOff);
  const elapsed = timeInSceneSec - startOff;
  const remaining = endOff - timeInSceneSec;
  const isFullSceneDual =
    pip.layout === 'split-lr' || pip.layout === 'split-tb' || pip.layout === 'double-exposure';

  // Explicit smooth Fade In / Fade Out envelope (scales proportionally on short clips so it never jumps)
  const hasExplicitFades =
    (typeof pip.fadeInSec === 'number' && pip.fadeInSec > 0) ||
    (typeof pip.fadeOutSec === 'number' && pip.fadeOutSec > 0);

  let fadeEnvelope = 1.0;
  if (hasExplicitFades) {
    let fIn = Math.max(0, pip.fadeInSec ?? 0);
    let fOut = Math.max(0, pip.fadeOutSec ?? 0);
    if (fIn + fOut > activeSpan) {
      const s = activeSpan / Math.max(0.01, fIn + fOut);
      fIn *= s;
      fOut *= s;
    }
    if (fIn > 0 && elapsed < fIn) {
      const p = Math.max(0, Math.min(1, elapsed / fIn));
      // Silky sine ease-in
      fadeEnvelope = Math.min(fadeEnvelope, Math.sin((p * Math.PI) / 2));
    }
    if (fOut > 0 && remaining < fOut) {
      const p = Math.max(0, Math.min(1, remaining / fOut));
      fadeEnvelope = Math.min(fadeEnvelope, Math.sin((p * Math.PI) / 2));
    }
  }

  const enterDur = Math.min(0.35, activeSpan * 0.25);
  const exitDur = Math.min(0.35, activeSpan * 0.25);

  let animFactor = 1.0;
  if (pip.animation !== 'none') {
    const shouldAnimateEntry = startOff > 0 || !isFullSceneDual;
    if (shouldAnimateEntry && elapsed < enterDur && enterDur > 0) {
      const p = Math.max(0, Math.min(1, elapsed / enterDur));
      animFactor = 1 - Math.pow(1 - p, 3);
    } else if (remaining < exitDur && exitDur > 0 && endOff < safeDur - 0.05) {
      const p = Math.max(0, Math.min(1, remaining / exitDur));
      animFactor = 1 - Math.pow(1 - p, 3);
    }
  }

  const baseScale = canvasWidth / 1080;
  const baseOpacity = Math.max(0.1, Math.min(1, pip.opacity ?? (pip.layout === 'double-exposure' ? 0.55 : 1)));

  let alphaFactor = 1.0;
  if (hasExplicitFades) {
    alphaFactor = fadeEnvelope;
  } else {
    alphaFactor =
      pip.animation === 'none'
        ? 1
        : startOff === 0 && (isFullSceneDual || pip.animation === 'pop')
        ? 1
        : startOff === 0
        ? 0.72 + 0.28 * animFactor
        : animFactor;
  }

  const alpha = Math.max(0, Math.min(1, Number((baseOpacity * alphaFactor).toFixed(4))));
  const popScale = pip.animation === 'pop' ? (startOff === 0 ? 0.92 + 0.08 * animFactor : 0.84 + 0.16 * animFactor) : 1.0;
  const slideOffsetY = pip.animation === 'slide' ? (1 - animFactor) * (48 * baseScale) : 0;

  const borderWidth = Math.max(0, (pip.borderWidthPx ?? 4) * baseScale);
  const borderColor = pip.borderColor || 'rgba(255, 255, 255, 0.9)';
  const featherPx = Math.max(0, Math.min(80, pip.edgeFeatherPx ?? 0)) * baseScale;
  const blendMode: PipBlendMode =
    pip.blendMode || (pip.layout === 'double-exposure' ? 'screen' : 'normal');
  const shadowEnabled =
    pip.shadowEnabled !== undefined
      ? pip.shadowEnabled
      : featherPx === 0 && blendMode === 'normal' && !isFullSceneDual;

  if (pip.layout === 'double-exposure') {
    return {
      visible: true,
      overlayRect: fullRect,
      primaryRect: fullRect,
      radius: 0,
      isCircle: false,
      isSplit: false,
      isDoubleExposure: true,
      alpha,
      scale: 1,
      slideOffsetY: 0,
      borderWidth: 0,
      borderColor,
      featherPx: 0,
      blendMode,
      shadowEnabled: false,
    };
  }

  if (pip.layout === 'split-lr') {
    const splitRatio = Math.max(0.22, Math.min(0.78, 0.5 + (pip.offsetXPercent ?? 0) / 100));
    const splitX = Math.round(canvasWidth * splitRatio);
    return {
      visible: true,
      primaryRect: { x: 0, y: 0, w: splitX, h: canvasHeight },
      overlayRect: { x: splitX, y: 0, w: canvasWidth - splitX, h: canvasHeight },
      radius: 0,
      isCircle: false,
      isSplit: true,
      isDoubleExposure: false,
      dividerLine: { x1: splitX, y1: 0, x2: splitX, y2: canvasHeight },
      alpha,
      scale: 1,
      slideOffsetY: 0,
      borderWidth: pip.borderWidthPx !== undefined ? Math.max(0, pip.borderWidthPx * baseScale) : Math.max(2, Math.round(3 * baseScale)),
      borderColor,
      featherPx,
      blendMode,
      shadowEnabled: false,
    };
  }

  if (pip.layout === 'split-tb') {
    const splitRatio = Math.max(0.22, Math.min(0.78, 0.5 + (pip.offsetYPercent ?? 0) / 100));
    const splitY = Math.round(canvasHeight * splitRatio);
    return {
      visible: true,
      primaryRect: { x: 0, y: 0, w: canvasWidth, h: splitY },
      overlayRect: { x: 0, y: splitY, w: canvasWidth, h: canvasHeight - splitY },
      radius: 0,
      isCircle: false,
      isSplit: true,
      isDoubleExposure: false,
      dividerLine: { x1: 0, y1: splitY, x2: canvasWidth, y2: splitY },
      alpha,
      scale: 1,
      slideOffsetY: 0,
      borderWidth: pip.borderWidthPx !== undefined ? Math.max(0, pip.borderWidthPx * baseScale) : Math.max(2, Math.round(3 * baseScale)),
      borderColor,
      featherPx,
      blendMode,
      shadowEnabled: false,
    };
  }

  // Corner PiP or Circular Reaction Bubble
  const clampedScalePct = Math.max(15, Math.min(60, pip.scalePercent || 32));
  const margin = Math.round(Math.min(canvasWidth, canvasHeight) * 0.045);
  const nudgeX = Math.round(canvasWidth * ((pip.offsetXPercent ?? 0) / 100));
  const nudgeY = Math.round(canvasHeight * ((pip.offsetYPercent ?? 0) / 100));

  if (pip.layout === 'circle-br') {
    const diameter = Math.round(Math.min(canvasWidth, canvasHeight) * (clampedScalePct / 100));
    const x = Math.max(margin, Math.min(canvasWidth - diameter - margin, canvasWidth - diameter - margin + nudgeX));
    const y = Math.max(margin, Math.min(canvasHeight - diameter - margin, canvasHeight - diameter - margin + nudgeY));
    return {
      visible: true,
      primaryRect: fullRect,
      overlayRect: { x, y, w: diameter, h: diameter },
      radius: diameter / 2,
      isCircle: true,
      isSplit: false,
      isDoubleExposure: false,
      alpha,
      scale: popScale,
      slideOffsetY,
      borderWidth,
      borderColor,
      featherPx,
      blendMode,
      shadowEnabled,
    };
  }

  // Rectangular Corner PiP (preserve pleasing aspect relative to canvas)
  const isVertical = canvasHeight > canvasWidth;
  const pipW = Math.round(canvasWidth * (clampedScalePct / 100));
  const pipH = Math.round(isVertical ? pipW * (4 / 3) : pipW * (9 / 16));
  const radius = Math.round((pip.borderRadiusPx ?? 20) * baseScale);

  let baseX = canvasWidth - pipW - margin;
  let baseY = canvasHeight - pipH - margin;
  if (pip.layout === 'pip-tr') {
    baseX = canvasWidth - pipW - margin;
    baseY = margin;
  } else if (pip.layout === 'pip-tl') {
    baseX = margin;
    baseY = margin;
  } else if (pip.layout === 'pip-bl') {
    baseX = margin;
    baseY = canvasHeight - pipH - margin;
  }

  const x = Math.max(8, Math.min(canvasWidth - pipW - 8, baseX + nudgeX));
  const y = Math.max(8, Math.min(canvasHeight - pipH - 8, baseY + nudgeY));

  return {
    visible: true,
    primaryRect: fullRect,
    overlayRect: { x, y, w: pipW, h: pipH },
    radius,
    isCircle: false,
    isSplit: false,
    isDoubleExposure: false,
    alpha,
    scale: popScale,
    slideOffsetY,
    borderWidth,
    borderColor,
    featherPx,
    blendMode,
    shadowEnabled,
  };
}

export type PipDirectDragMode = 'move' | 'resize-se' | 'split-x' | 'split-y';

export interface PipDragUpdateResult {
  patch: Partial<PipOverlayConfig>;
  snappedCenterX: boolean;
  snappedCenterY: boolean;
}

/**
 * Computes direct-canvas drag / resize / split-seam updates for a PiP overlay
 * with subtle magnetic snapping to horizontal/vertical center (and 50/50 split center).
 */
export function computePipDirectDragUpdate(
  initialPip: PipOverlayConfig,
  mode: PipDirectDragMode,
  deltaNormX: number,
  deltaNormY: number,
  canvasWidth: number,
  canvasHeight: number
): PipDragUpdateResult {
  const safeW = Math.max(1, canvasWidth);
  const safeH = Math.max(1, canvasHeight);
  const initOffX = initialPip.offsetXPercent ?? 0;
  const initOffY = initialPip.offsetYPercent ?? 0;
  const initScale = Math.max(15, Math.min(60, initialPip.scalePercent || 32));

  if (mode === 'split-x') {
    let nextX = Math.max(-28, Math.min(28, initOffX + deltaNormX * 100));
    let snappedCenterX = false;
    if (Math.abs(nextX) <= 1.8) {
      nextX = 0;
      snappedCenterX = true;
    }
    return {
      patch: { offsetXPercent: Number(nextX.toFixed(1)) },
      snappedCenterX,
      snappedCenterY: false,
    };
  }

  if (mode === 'split-y') {
    let nextY = Math.max(-28, Math.min(28, initOffY + deltaNormY * 100));
    let snappedCenterY = false;
    if (Math.abs(nextY) <= 1.8) {
      nextY = 0;
      snappedCenterY = true;
    }
    return {
      patch: { offsetYPercent: Number(nextY.toFixed(1)) },
      snappedCenterX: false,
      snappedCenterY,
    };
  }

  if (mode === 'resize-se') {
    const scaleDelta = (deltaNormX * 0.7 + deltaNormY * 0.3) * 100;
    const nextScale = Math.max(15, Math.min(60, Math.round(initScale + scaleDelta)));
    return {
      patch: { scalePercent: nextScale },
      snappedCenterX: false,
      snappedCenterY: false,
    };
  }

  // Free move of Corner PiP / Circle Bubble across the full canvas with magnetic center snapping
  const rawOffX = Math.max(-95, Math.min(95, initOffX + deltaNormX * 100));
  const rawOffY = Math.max(-95, Math.min(95, initOffY + deltaNormY * 100));

  const candidateGeom = calculatePipFrameGeometry(
    safeW,
    safeH,
    { ...initialPip, offsetXPercent: rawOffX, offsetYPercent: rawOffY },
    1,
    10
  );

  const boxCenterXRatio = (candidateGeom.overlayRect.x + candidateGeom.overlayRect.w / 2) / safeW;
  const boxCenterYRatio = (candidateGeom.overlayRect.y + candidateGeom.overlayRect.h / 2) / safeH;

  let finalOffX = rawOffX;
  let finalOffY = rawOffY;
  let snappedCenterX = false;
  let snappedCenterY = false;

  // Snap magnetically to exact horizontal center (50%) when within ±1.6%
  if (Math.abs(boxCenterXRatio - 0.5) <= 0.016) {
    finalOffX += (0.5 - boxCenterXRatio) * 100;
    snappedCenterX = true;
  }
  // Snap magnetically to exact vertical center (50%) when within ±1.6%
  if (Math.abs(boxCenterYRatio - 0.5) <= 0.016) {
    finalOffY += (0.5 - boxCenterYRatio) * 100;
    snappedCenterY = true;
  }

  // Clamp offsets strictly to actual reachable canvas bounds so sliders never drift out of sync
  const clampedGeom = calculatePipFrameGeometry(
    safeW,
    safeH,
    { ...initialPip, offsetXPercent: finalOffX, offsetYPercent: finalOffY },
    1,
    10
  );
  const zeroGeom = calculatePipFrameGeometry(
    safeW,
    safeH,
    { ...initialPip, offsetXPercent: 0, offsetYPercent: 0 },
    1,
    10
  );
  const exactOffX = ((clampedGeom.overlayRect.x - zeroGeom.overlayRect.x) / safeW) * 100;
  const exactOffY = ((clampedGeom.overlayRect.y - zeroGeom.overlayRect.y) / safeH) * 100;

  return {
    patch: {
      offsetXPercent: Number(exactOffX.toFixed(1)),
      offsetYPercent: Number(exactOffY.toFixed(1)),
    },
    snappedCenterX,
    snappedCenterY,
  };
}
