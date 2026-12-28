import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createStudioWebMcpDispatcher,
  isSafeMediaUrl,
  registerStudioWebMcp,
  STUDIO_WEBMCP_TOOLS,
} from './webMcpRegistry.ts';

function createMockHost() {
  let state = {
    aspectRatio: '16:9',
    styleConfig: {
      fontFamily: 'Inter',
      fontSize: 44,
      fontWeight: 'bold',
      fontStyle: 'normal',
      textColor: '#ffffff',
      activeTextColor: '#fbbf24',
      glowColor: 'transparent',
      glowIntensity: 0,
      strokeColor: '#000000',
      strokeWidth: 4,
      textAlign: 'center',
      animationType: 'clean-subtitle',
      backgroundType: 'image',
      backgroundColor: '#0c0e12',
      backgroundGradient: '',
      backgroundBlur: 0,
      backgroundDarken: 0.25,
      linesToShow: 2,
      highlightActiveWord: false,
      enableParticles: false,
      enableScanlines: false,
      enableHalftone: false,
      enableLetterbox: false,
      enableVignette: false,
      showLyrics: true,
    },
    mediaItems: [
      { id: 'c1', name: 'Scene One', type: 'image', url: './scene1.jpg', durationSec: 8 },
      { id: 'c2', name: 'Scene Two', type: 'image', url: './scene2.jpg', durationSec: 8 },
    ],
    lyrics: [{ id: 'l1', startTime: 0, endTime: 4, text: 'Hello world from studio' }],
    lrcText: '[00:00.00]Hello world from studio',
    currentTime: 2,
    duration: 24,
    isPlaying: false,
    audioName: 'Demo.wav',
    canUndo: false,
    canRedo: false,
  };
  let undoCount = 0;

  const host = {
    getState: () => state,
    recordHistory: () => {
      undoCount += 1;
      state.canUndo = true;
    },
    setAspectRatio: (r) => {
      state.aspectRatio = r;
    },
    setStyleConfig: (updater) => {
      state.styleConfig = updater(state.styleConfig);
    },
    setMediaItems: (items) => {
      state.mediaItems = items;
    },
    setLyrics: (lines) => {
      state.lyrics = lines;
    },
    play: () => {
      state.isPlaying = true;
    },
    pause: () => {
      state.isPlaying = false;
    },
    seek: (sec) => {
      state.currentTime = sec;
    },
    undo: () => {},
    redo: () => {},
    loadDemoPreset: () => true,
    captureCanvasFrame: () => 'data:image/png;base64,AAAA',
    exportMP4: async (opts) => ({
      filename: `video_${opts.quality}.mp4`,
      sizeBytes: 123456,
      durationSec: 24,
      resolution: '1920x1080',
      downloadUrl: 'blob:mock',
    }),
  };

  return { host, getState: () => state, getUndoCount: () => undoCount };
}

test('isSafeMediaUrl allows safe URLs and blocks XSS protocols', () => {
  assert.equal(isSafeMediaUrl('https://example.com/a.mp4'), true);
  assert.equal(isSafeMediaUrl('./mother_golden.jpg'), true);
  assert.equal(isSafeMediaUrl('blob:https://omlila.github.io/123'), true);
  assert.equal(isSafeMediaUrl('data:image/png;base64,abc'), true);
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeMediaUrl('file:///etc/passwd'), false);
  assert.equal(isSafeMediaUrl('//evil.com/x.jpg'), false);
});

test('WebMCP exposes 19 structured tools and handles JSON-RPC initialize & tools/list', async () => {
  assert.equal(STUDIO_WEBMCP_TOOLS.length, 19);
  const { host } = createMockHost();
  const { handleJsonRpc } = createStudioWebMcpDispatcher(host);

  const initRes = await handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  assert.equal(initRes.result.protocolVersion, '2026-01-webmcp');

  const listRes = await handleJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal(listRes.result.tools.length, 19);
});

test('WebMCP tools safely attach PiP overlay, set color look, intro/outro, and record undo history', async () => {
  const { host, getState, getUndoCount } = createMockHost();
  const { callTool } = createStudioWebMcpDispatcher(host);

  // Attach Scene 2 as Top/Bottom Split onto Scene 1
  const pipRes = await callTool('studio_set_clip_pip', {
    clipId: 'c1',
    sourceClipId: 'c2',
    layout: 'split-tb',
    opacity: 0.95,
  });
  assert.equal(pipRes.isError, undefined);
  assert.equal(getState().mediaItems[0].pipOverlay.layout, 'split-tb');
  assert.equal(getState().mediaItems[0].pipOverlay.mediaName, 'Scene Two');

  // Block unsafe URL in studio_add_clip
  const blocked = await callTool('studio_add_clip', {
    name: 'Bad',
    type: 'image',
    url: 'javascript:alert(1)',
  });
  assert.equal(blocked.isError, true);

  // Set Color Look + Intro Card + Fades
  const lookRes = await callTool('studio_set_color_look', { colorLook: 'teal-orange' });
  assert.equal(lookRes.isError, undefined);
  assert.equal(getState().styleConfig.colorLook, 'teal-orange');

  await callTool('studio_set_intro_outro', {
    kind: 'intro',
    enabled: true,
    title: 'Agent Edited Video',
    style: 'cinema-gold',
    durationSec: 3,
  });
  assert.equal(getState().styleConfig.introCard.title, 'Agent Edited Video');

  // Undo snapshot was recorded before each mutation
  assert.equal(getUndoCount(), 3);

  // Verify studio_get_state reflects PiP & Intro cleanly
  const stateRes = await callTool('studio_get_state');
  assert.equal(stateRes.structuredContent.clips[0].pipOverlay.layout, 'split-tb');
  assert.equal(stateRes.structuredContent.introCard.title, 'Agent Edited Video');
});

test('registerStudioWebMcp cleanly handles async document.modelContext AbortError on dispose', async () => {
  const { host } = createMockHost();
  let registeredCount = 0;
  let abortedCount = 0;

  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origCustomEvent = globalThis.CustomEvent;

  globalThis.CustomEvent = class MockCustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  globalThis.window = {
    dispatchEvent: () => true,
  };
  globalThis.document = {
    modelContext: {
      registerTool: (_tool, opts) => {
        registeredCount += 1;
        return new Promise((_resolve, reject) => {
          opts?.signal?.addEventListener('abort', () => {
            abortedCount += 1;
            const err = new Error('signal is aborted without reason');
            err.name = 'AbortError';
            reject(err);
          });
        });
      },
    },
  };

  try {
    const handle = registerStudioWebMcp(host);
    assert.equal(handle.transport, 'document.modelContext');
    assert.equal(registeredCount, 19);
    handle.dispose();
    // Allow microtasks to flush — must NOT emit unhandled rejection
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(abortedCount, 19);
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    globalThis.CustomEvent = origCustomEvent;
  }
});
