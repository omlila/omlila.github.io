import type { LyricLine } from '../types';
import { groupLyricsIntoReelCaptions } from './studioTimeline';

export interface AutoCaptionProgress {
  stage: 'loading-engine' | 'downloading-model' | 'decoding-audio' | 'transcribing' | 'done';
  percent: number;
  message: string;
}

/**
 * Decodes an audio file/URL into a 16kHz mono Float32Array required by Whisper.
 */
async function decodeAudioToMono16k(audioUrl: string): Promise<Float32Array> {
  const response = await fetch(audioUrl);
  if (!response.ok) {
    throw new Error('Could not read the loaded audio track for transcription.');
  }
  const arrayBuffer = await response.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();
  try {
    const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer);
    const targetRate = 16000;
    const length = Math.max(1, Math.ceil(audioBuffer.duration * targetRate));
    const offline = new OfflineAudioContext(1, length, targetRate);
    const source = offline.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

let cachedTranscriber: any = null;

/**
 * Runs 100% client-side Whisper speech recognition in the browser (WebGPU with WASM fallback).
 * Loads `@huggingface/transformers` on-demand from jsDelivr CDN so the initial app bundle stays lightweight.
 */
export async function autoGenerateCaptionsInBrowser(
  audioUrl: string,
  options: {
    reelsChunkMode?: boolean;
    onProgress?: (p: AutoCaptionProgress) => void;
  } = {}
): Promise<LyricLine[]> {
  if (!audioUrl) {
    throw new Error('Upload or load an audio track first before generating captions.');
  }

  const report = (stage: AutoCaptionProgress['stage'], percent: number, message: string) => {
    options.onProgress?.({ stage, percent, message });
  };

  report('decoding-audio', 10, 'Preparing audio track (16 kHz mono)…');
  const pcm16k = await decodeAudioToMono16k(audioUrl);

  if (!cachedTranscriber) {
    report('loading-engine', 22, 'Loading local browser Whisper AI engine…');
    // Dynamic remote ESM import keeps Vite bundle fast and zero-bloat until clicked
    const cdnUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/+esm';
    let transformers: any;
    try {
      transformers = await import(/* @vite-ignore */ cdnUrl);
    } catch {
      throw new Error(
        'Could not load the on-device Whisper AI runtime. Check your internet connection once to cache the model, or paste/import captions manually.'
      );
    }

    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const device = hasWebGpu ? 'webgpu' : 'wasm';

    const buildPipeline = async (targetDevice: 'webgpu' | 'wasm') =>
      transformers.pipeline(
        'automatic-speech-recognition',
        'onnx-community/whisper-tiny',
        {
          device: targetDevice,
          dtype: targetDevice === 'webgpu' ? 'fp32' : 'q8',
          progress_callback: (info: any) => {
            if (info?.status === 'progress' && typeof info?.progress === 'number') {
              const pct = 25 + Math.round(info.progress * 0.45);
              report('downloading-model', pct, `Downloading Whisper model (${Math.round(info.progress)}%)…`);
            }
          },
        }
      );

    try {
      cachedTranscriber = await buildPipeline(device);
    } catch {
      // Fallback cleanly to WASM if WebGPU adapter isn't available
      cachedTranscriber = await buildPipeline('wasm');
    }
  }

  report('transcribing', 75, 'Transcribing vocals locally on your device…');
  const output = await cachedTranscriber(pcm16k, {
    return_timestamps: true,
    chunk_length_s: 30,
    stride_length_s: 5,
  });

  const chunks: Array<{ text: string; timestamp?: [number, number | null] }> =
    Array.isArray(output?.chunks) && output.chunks.length > 0
      ? output.chunks
      : output?.text
      ? [{ text: String(output.text), timestamp: [0, pcm16k.length / 16000] }]
      : [];

  const audioDurationSec = pcm16k.length / 16000;
  const rawLines: LyricLine[] = chunks
    .map((chunk, idx) => {
      const text = (chunk.text || '').trim();
      if (!text) return null;
      const startTime = Math.max(0, Number((chunk.timestamp?.[0] ?? idx * 3).toFixed(2)));
      const nextStart = chunks[idx + 1]?.timestamp?.[0];
      const fallbackEnd = nextStart ?? Math.min(audioDurationSec, startTime + 3.5);
      const endTime = Math.max(
        startTime + 0.4,
        Number((chunk.timestamp?.[1] ?? fallbackEnd).toFixed(2))
      );
      const wordsArr = text.split(/\s+/).filter(Boolean);
      const span = Math.max(0.2, endTime - startTime);
      return {
        id: `auto_${Date.now()}_${idx}`,
        text,
        startTime,
        endTime,
        words: wordsArr.map((w, wIdx) => ({
          text: w,
          startTime: Number((startTime + (span * wIdx) / wordsArr.length).toFixed(2)),
          endTime: Number((startTime + (span * (wIdx + 1)) / wordsArr.length).toFixed(2)),
        })),
      } as LyricLine;
    })
    .filter((line): line is LyricLine => line !== null);

  report('done', 100, `Generated ${rawLines.length} timed caption lines.`);

  if (options.reelsChunkMode) {
    return groupLyricsIntoReelCaptions(rawLines, 4);
  }
  return rawLines;
}
