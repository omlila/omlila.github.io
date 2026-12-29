import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePipFrameGeometry,
  COLOR_LOOK_PRESETS,
  computePipDirectDragUpdate,
  getColorLookFilter,
} from './visualEffects.ts';

test('getColorLookFilter resolves clip override over global look cleanly', () => {
  assert.equal(getColorLookFilter('none', 'none'), '');
  assert.ok(getColorLookFilter('none', 'cinema-warm').includes('sepia'));
  assert.ok(getColorLookFilter('crisp-bw', 'cinema-warm').includes('grayscale(1)'));
  assert.equal(COLOR_LOOK_PRESETS.length, 7);
});

test('calculatePipFrameGeometry hides disabled or out-of-window overlays', () => {
  const disabled = calculatePipFrameGeometry(1920, 1080, null, 2, 10);
  assert.equal(disabled.visible, false);

  const pip = {
    enabled: true,
    mediaUrl: 'second.jpg',
    mediaType: 'image',
    mediaName: 'Second Scene',
    layout: 'pip-br',
    scalePercent: 30,
    opacity: 1,
    animation: 'pop',
    startOffsetSec: 2,
    endOffsetSec: 6,
  };

  assert.equal(calculatePipFrameGeometry(1920, 1080, pip, 1.0, 10).visible, false);
  assert.equal(calculatePipFrameGeometry(1920, 1080, pip, 7.0, 10).visible, false);

  const mid = calculatePipFrameGeometry(1920, 1080, pip, 4.0, 10);
  assert.equal(mid.visible, true);
  assert.equal(mid.alpha, 1);
  assert.equal(mid.scale, 1);
  assert.ok(mid.overlayRect.x > 1000 && mid.overlayRect.y > 500);
});

test('calculatePipFrameGeometry produces exact 50/50 split-screen bounds', () => {
  const pipLR = {
    enabled: true,
    mediaUrl: 'b.jpg',
    mediaType: 'image',
    mediaName: 'Right Scene',
    layout: 'split-lr',
    scalePercent: 50,
    opacity: 1,
    animation: 'none',
  };
  const lr = calculatePipFrameGeometry(1920, 1080, pipLR, 3, 10);
  assert.equal(lr.isSplit, true);
  assert.deepEqual(lr.primaryRect, { x: 0, y: 0, w: 960, h: 1080 });
  assert.deepEqual(lr.overlayRect, { x: 960, y: 0, w: 960, h: 1080 });
  assert.ok(lr.dividerLine);

  const pipTB = { ...pipLR, layout: 'split-tb' };
  const tb = calculatePipFrameGeometry(1080, 1920, pipTB, 3, 10);
  assert.deepEqual(tb.primaryRect, { x: 0, y: 0, w: 1080, h: 960 });
  assert.deepEqual(tb.overlayRect, { x: 0, y: 960, w: 1080, h: 960 });
});

test('calculatePipFrameGeometry handles circle bubble and double exposure', () => {
  const circle = calculatePipFrameGeometry(
    1080,
    1920,
    {
      enabled: true,
      mediaUrl: 'cam.mp4',
      mediaType: 'video',
      mediaName: 'Cam',
      layout: 'circle-br',
      scalePercent: 30,
      opacity: 1,
      animation: 'fade',
    },
    2,
    8
  );
  assert.equal(circle.isCircle, true);
  assert.equal(circle.overlayRect.w, circle.overlayRect.h);
  assert.equal(circle.radius, circle.overlayRect.w / 2);

  const dbl = calculatePipFrameGeometry(
    1920,
    1080,
    {
      enabled: true,
      mediaUrl: 'sky.jpg',
      mediaType: 'image',
      mediaName: 'Sky',
      layout: 'double-exposure',
      scalePercent: 50,
      opacity: 0.5,
      animation: 'none',
    },
    2,
    8
  );
  assert.equal(dbl.isDoubleExposure, true);
  assert.equal(dbl.alpha, 0.5);

  // At t=0 with startOffsetSec=0, immediate PiP and Double Exposure must be clearly visible
  const immediateDbl = calculatePipFrameGeometry(
    1920,
    1080,
    {
      enabled: true,
      mediaUrl: 'sky.jpg',
      mediaType: 'image',
      mediaName: 'Sky',
      layout: 'double-exposure',
      scalePercent: 50,
      opacity: 0.55,
      animation: 'pop',
    },
    0,
    8
  );
  assert.equal(immediateDbl.visible, true);
  assert.equal(immediateDbl.alpha, 0.55);

  const immediatePopPip = calculatePipFrameGeometry(
    1920,
    1080,
    {
      enabled: true,
      mediaUrl: 'cam.jpg',
      mediaType: 'image',
      mediaName: 'Cam',
      layout: 'pip-br',
      scalePercent: 34,
      opacity: 1,
      animation: 'pop',
    },
    0,
    8
  );
  assert.equal(immediatePopPip.visible, true);
  assert.equal(immediatePopPip.alpha, 1);
});

test('computePipDirectDragUpdate supports free move with center snap, resize, and split-seam drag', () => {
  const basePip = {
    enabled: true,
    mediaUrl: 'cam.jpg',
    mediaType: 'image',
    mediaName: 'Cam',
    layout: 'pip-br',
    scalePercent: 30,
    opacity: 1,
    animation: 'none',
    offsetXPercent: 0,
    offsetYPercent: 0,
  };

  // Dragging bottom-right PiP left & up moves smoothly within canvas bounds
  const moved = computePipDirectDragUpdate(basePip, 'move', -0.25, -0.3, 1920, 1080);
  assert.ok(moved.patch.offsetXPercent < -20);
  assert.ok(moved.patch.offsetYPercent < -25);

  // Dragging near exact center triggers magnetic center snap
  const centered = computePipDirectDragUpdate(basePip, 'move', -0.32, -0.34, 1920, 1080);
  assert.equal(centered.snappedCenterX, true);

  // Corner resize increases scalePercent cleanly within [15, 60]
  const resized = computePipDirectDragUpdate(basePip, 'resize-se', 0.15, 0.1, 1920, 1080);
  assert.ok(resized.patch.scalePercent > 30 && resized.patch.scalePercent <= 60);

  // Split-screen seam drag shifts split ratio and snaps back to 50/50 near center
  const splitPip = { ...basePip, layout: 'split-lr' };
  const splitMoved = computePipDirectDragUpdate(splitPip, 'split-x', 0.15, 0, 1920, 1080);
  assert.equal(splitMoved.patch.offsetXPercent, 15);
  const splitGeom = calculatePipFrameGeometry(1920, 1080, { ...splitPip, ...splitMoved.patch }, 2, 10);
  assert.equal(splitGeom.primaryRect.w, Math.round(1920 * 0.65));

  const splitSnapped = computePipDirectDragUpdate({ ...splitPip, offsetXPercent: 1 }, 'split-x', -0.005, 0, 1920, 1080);
  assert.equal(splitSnapped.patch.offsetXPercent, 0);
  assert.equal(splitSnapped.snappedCenterX, true);
});

test('calculatePipFrameGeometry computes explicit Fade In / Fade Out, edge feathering, and blend mode', () => {
  const blended = {
    enabled: true,
    mediaUrl: 'b.jpg',
    mediaType: 'image',
    mediaName: 'B',
    layout: 'pip-br',
    scalePercent: 34,
    opacity: 0.9,
    animation: 'fade',
    fadeInSec: 2.0,
    fadeOutSec: 2.0,
    edgeFeatherPx: 40,
    blendMode: 'screen',
    borderWidthPx: 0,
  };

  const atStart = calculatePipFrameGeometry(1920, 1080, blended, 0, 8);
  assert.equal(atStart.alpha, 0);
  assert.ok(atStart.featherPx > 60);
  assert.equal(atStart.blendMode, 'screen');
  assert.equal(atStart.shadowEnabled, false);

  const atFadeInMid = calculatePipFrameGeometry(1920, 1080, blended, 1.0, 8);
  assert.ok(atFadeInMid.alpha > 0.55 && atFadeInMid.alpha < 0.72);

  const atMid = calculatePipFrameGeometry(1920, 1080, blended, 4.0, 8);
  assert.equal(atMid.alpha, 0.9);

  const atFadeOutMid = calculatePipFrameGeometry(1920, 1080, blended, 7.0, 8);
  assert.ok(atFadeOutMid.alpha > 0.55 && atFadeOutMid.alpha < 0.72);

  const atEnd = calculatePipFrameGeometry(1920, 1080, blended, 8.0, 8);
  assert.equal(atEnd.alpha, 0);
});
