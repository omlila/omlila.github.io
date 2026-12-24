import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoFitMediaToDuration,
  calculateFadeMultiplier,
  calculateTitleCardState,
  estimateExportBytes,
  formatEstimatedSize,
  getEffectiveTimeWindow,
  getMediaClipRanges,
  groupLyricsIntoReelCaptions,
  splitCaptionSmartly,
  splitMediaItemAtTime,
} from './studioTimeline.ts';

test('getEffectiveTimeWindow returns full track when clipRange is disabled', () => {
  const win = getEffectiveTimeWindow(120, { enabled: false, startSec: 10, endSec: 40 });
  assert.equal(win.startSec, 0);
  assert.equal(win.endSec, 120);
  assert.equal(win.durationSec, 120);
  assert.equal(win.isClipped, false);
});

test('getEffectiveTimeWindow clamps Reel clip range safely within audio bounds', () => {
  const win = getEffectiveTimeWindow(45, { enabled: true, startSec: 10, endSec: 60 });
  assert.equal(win.startSec, 10);
  assert.equal(win.endSec, 45);
  assert.equal(win.durationSec, 35);
  assert.equal(win.isClipped, true);
});

test('calculateFadeMultiplier smoothly ramps in and out without spikes', () => {
  assert.equal(calculateFadeMultiplier(0, 20, 2, 2), 0);
  assert.ok(calculateFadeMultiplier(1, 20, 2, 2) > 0.65 && calculateFadeMultiplier(1, 20, 2, 2) < 0.75);
  assert.equal(calculateFadeMultiplier(10, 20, 2, 2), 1);
  assert.ok(calculateFadeMultiplier(19, 20, 2, 2) > 0.65 && calculateFadeMultiplier(19, 20, 2, 2) < 0.75);
  assert.equal(calculateFadeMultiplier(20, 20, 2, 2), 0);
});

test('calculateFadeMultiplier scales overlapping fades proportionally on short clips', () => {
  // 4s clip with 3s fade in + 3s fade out -> scales to 2s in + 2s out -> peak 1.0 at midpoint
  const mid = calculateFadeMultiplier(2, 4, 3, 3);
  assert.equal(mid, 1);
  assert.equal(calculateFadeMultiplier(0, 4, 3, 3), 0);
  assert.equal(calculateFadeMultiplier(4, 4, 3, 3), 0);
});

test('calculateTitleCardState activates Intro and Outro bookends with smooth fades', () => {
  const intro = {
    enabled: true,
    title: 'Summer Vibes',
    subtitle: 'Official Music Video',
    durationSec: 3,
    style: 'cinema-gold',
    backgroundMode: 'over-video',
  };
  const outro = {
    enabled: true,
    title: 'Thanks for Watching',
    subtitle: '@omlila',
    durationSec: 4,
    style: 'subscribe-cta',
    backgroundMode: 'dark-backdrop',
  };

  const atIntroMid = calculateTitleCardState(1.5, 30, intro, outro);
  assert.equal(atIntroMid?.kind, 'intro');
  assert.equal(atIntroMid?.alpha, 1);

  const atMiddle = calculateTitleCardState(15, 30, intro, outro);
  assert.equal(atMiddle, null);

  const atOutroMid = calculateTitleCardState(28, 30, intro, outro);
  assert.equal(atOutroMid?.kind, 'outro');
  assert.equal(atOutroMid?.alpha, 1);
});

test('autoFitMediaToDuration distributes clip lengths to exact total duration', () => {
  const clips = [
    { id: '1', name: 'A', type: 'image', url: 'a.jpg', durationSec: 5 },
    { id: '2', name: 'B', type: 'image', url: 'b.jpg', durationSec: 5 },
    { id: '3', name: 'C', type: 'image', url: 'c.jpg', durationSec: 5 },
  ];
  const fitted = autoFitMediaToDuration(clips, 20);
  const total = fitted.reduce((sum, c) => sum + c.durationSec, 0);
  assert.equal(Number(total.toFixed(2)), 20);
});

test('splitMediaItemAtTime splits video clip seamlessly preserving source trim point', () => {
  const clips = [
    {
      id: 'v1',
      name: 'Drone Clip',
      type: 'video',
      url: 'drone.mp4',
      durationSec: 10,
      trimStartSec: 2,
      trimEndSec: 12,
      sourceDurationSec: 20,
    },
  ];
  const res = splitMediaItemAtTime(clips, 4);
  assert.ok(res);
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].durationSec, 4);
  assert.equal(res.items[1].durationSec, 6);
  assert.equal(res.items[0].trimStartSec, 2);
  assert.equal(res.items[0].trimEndSec, 6);
  assert.equal(res.items[1].trimStartSec, 6);
  assert.equal(res.items[1].trimEndSec, 12);

  const ranges = getMediaClipRanges(res.items);
  assert.equal(ranges[1].startSec, 4);
  assert.equal(ranges[1].endSec, 10);
});

test('groupLyricsIntoReelCaptions chunks long lines into punchy short captions', () => {
  const lines = [
    {
      id: 'l1',
      startTime: 0,
      endTime: 6,
      text: 'One two three four five six',
    },
  ];
  const chunked = groupLyricsIntoReelCaptions(lines, 3);
  assert.equal(chunked.length, 2);
  assert.equal(chunked[0].text, 'One two three');
  assert.equal(chunked[0].startTime, 0);
  assert.equal(chunked[0].endTime, 3);
  assert.equal(chunked[1].text, 'four five six');
  assert.equal(chunked[1].startTime, 3);
  assert.equal(chunked[1].endTime, 6);
});

test('splitCaptionSmartly prefers sentence punctuation breaks', () => {
  const parts = splitCaptionSmartly('The night is calm. Morning light is coming soon', 2);
  assert.equal(parts.length, 2);
  assert.equal(parts[0], 'The night is calm.');
  assert.equal(parts[1], 'Morning light is coming soon');
});

test('estimateExportBytes and formatEstimatedSize estimate MP4 sizes accurately', () => {
  const bytes = estimateExportBytes(8_000_000, 30, 192_000);
  assert.ok(bytes > 30_000_000 && bytes < 32_000_000);
  assert.equal(formatEstimatedSize(bytes), '~29 MB');
  assert.equal(formatEstimatedSize(640 * 1024), '~640 KB');
  assert.equal(formatEstimatedSize(0), '');
});
