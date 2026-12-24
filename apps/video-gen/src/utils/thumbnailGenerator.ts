/**
 * Captures a lightweight JPEG thumbnail from a video URL or Blob URL for visual storyboard cards.
 */
const thumbnailCache = new Map<string, string>();

export async function generateVideoThumbnail(
  videoUrl: string,
  captureAtSec: number = 0.25
): Promise<string | undefined> {
  if (!videoUrl) return undefined;
  const cacheKey = `${videoUrl}#${captureAtSec.toFixed(1)}`;
  const cached = thumbnailCache.get(cacheKey);
  if (cached) return cached;

  return new Promise<string | undefined>((resolve) => {
    const video = document.createElement('video');
    if (!videoUrl.startsWith('blob:') && !videoUrl.startsWith('data:')) {
      video.crossOrigin = 'anonymous';
    }
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const finish = (result?: string) => {
      if (settled) return;
      settled = true;
      video.removeAttribute('src');
      video.load();
      resolve(result);
    };

    const timeoutId = setTimeout(() => finish(undefined), 4000);

    video.onloadedmetadata = () => {
      const target = Math.min(
        Math.max(0.05, captureAtSec),
        Math.max(0.05, (video.duration || 1) - 0.1)
      );
      try {
        video.currentTime = target;
      } catch {
        clearTimeout(timeoutId);
        finish(undefined);
      }
    };

    video.onseeked = () => {
      clearTimeout(timeoutId);
      try {
        const vw = video.videoWidth || 320;
        const vh = video.videoHeight || 180;
        const targetW = 320;
        const targetH = Math.max(90, Math.round((vh / vw) * targetW));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return finish(undefined);
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        thumbnailCache.set(cacheKey, dataUrl);
        finish(dataUrl);
      } catch {
        finish(undefined);
      }
    };

    video.onerror = () => {
      clearTimeout(timeoutId);
      finish(undefined);
    };

    video.src = videoUrl;
  });
}

/**
 * Decodes an audio URL into normalized peak amplitudes (0..1) for crisp waveform rendering.
 */
const waveformCache = new Map<string, number[]>();

export async function extractAudioWaveformPeaks(
  audioUrl: string,
  bucketCount: number = 120
): Promise<number[]> {
  if (!audioUrl) return [];
  const cacheKey = `${audioUrl}#${bucketCount}`;
  const cached = waveformCache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(audioUrl);
    if (!res.ok) return [];
    const arrayBuffer = await res.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      const data = decoded.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(data.length / bucketCount));
      const peaks: number[] = [];
      let maxPeak = 0.001;

      for (let i = 0; i < bucketCount; i++) {
        const start = i * blockSize;
        const end = Math.min(data.length, start + blockSize);
        let peak = 0;
        const step = Math.max(1, Math.floor((end - start) / 64));
        for (let j = start; j < end; j += step) {
          const v = Math.abs(data[j]);
          if (v > peak) peak = v;
        }
        peaks.push(peak);
        if (peak > maxPeak) maxPeak = peak;
      }

      const normalized = peaks.map((p) => Number(Math.max(0.08, p / maxPeak).toFixed(3)));
      waveformCache.set(cacheKey, normalized);
      return normalized;
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return [];
  }
}
