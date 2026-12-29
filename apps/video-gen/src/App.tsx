import React, { useState, useEffect, useRef, useCallback } from 'react';
import type {
  AspectRatio,
  AppWorkspaceTheme,
  ExportConfig,
  ExportStatus,
  LyricLine,
  MediaSequenceItem,
  ResolutionQuality,
  SceneTransitionType,
  StyleConfig,
} from './types';
import { QUALITY_CONFIGS } from './types';
import { WORKSPACE_THEMES } from './data/appThemes';
import { parseLyricCues, formatLyricCuesToLrc, unescapeRtf, autoSpreadLyricTimings } from './utils/lrcParser';
import { createSynthesizedAudioUrl, SAMPLE_PRESETS } from './data/samplePresets';
import { THEME_PRESETS } from './data/themePresets';
import { useLyricAudioSync } from './hooks/useLyricAudioSync';
import { useBeatSync } from './hooks/useBeatSync';
import { useStudioHistory } from './hooks/useStudioHistory';
import { CanvasViewport } from './components/CanvasViewport';
import { AudioWaveformBar } from './components/AudioWaveformBar';
import { HorizontalStoryboard, type StoryboardSelection } from './components/HorizontalStoryboard';
import { ContextualInspector } from './components/ContextualInspector';
import { StreamlinedLookPanel } from './components/StreamlinedLookPanel';
import { StreamlinedTextPanel } from './components/StreamlinedTextPanel';
import { AudioFadesPanel } from './components/AudioFadesPanel';
import { ExportModal } from './components/ExportModal';
import { AutoVideoWizardModal } from './components/AutoVideoWizardModal';
import { NepaliLyricistModal } from './components/NepaliLyricistModal';
import { NepaliLyricistPlaygroundPage } from './components/NepaliLyricistPlaygroundPage';
import { exportLyricalVideoMP4 } from './utils/mp4Exporter';
import {
  autoFitMediaToDuration,
  getEffectiveTimeWindow,
  splitMediaItemAtTime,
} from './utils/studioTimeline';
import {
  Video,
  Download,
  Upload,
  Wand2,
  Palette,
  Save,
  Check,
  Smartphone,
  Monitor,
  Square,
  MoreHorizontal,
  Undo2,
  Redo2,
  Sliders,
  Type,
  Music,
  Keyboard,
  Cpu,
} from 'lucide-react';
import { getMediaFile, getAudioFile, saveAudioFile, saveMediaFile } from './utils/mediaStore';
import { registerStudioBridge } from './automation/omlilaStudioBridge';
import { registerStudioWebMcp } from './automation/webMcpRegistry';

interface UndoSnapshot {
  lyrics: LyricLine[];
  mediaItems: MediaSequenceItem[];
  styleConfig: StyleConfig;
  aspectRatio: AspectRatio;
}

export default function App() {
  const isLyricistEnabled = import.meta.env.VITE_ENABLE_AI_LYRICIST === 'true';
  const baseUrl = (import.meta.env.BASE_URL || './').endsWith('/')
    ? import.meta.env.BASE_URL || './'
    : `${import.meta.env.BASE_URL}/`;

  const initialPreset = SAMPLE_PRESETS[0];
  const initialTheme = THEME_PRESETS[0];
  const isHydratedRef = useRef(false);

  const [workspaceTheme, setWorkspaceTheme] = useState<AppWorkspaceTheme>(() => {
    return (localStorage.getItem('omlila_saved_workspaceTheme') as AppWorkspaceTheme) || 'forest-green';
  });

  const [lrcInputText, setLrcInputText] = useState<string>(() => {
    try {
      const savedLrc = localStorage.getItem('omlila_saved_lrcText');
      if (savedLrc) return savedLrc;
      const savedLyrics = localStorage.getItem('omlila_saved_lyrics');
      if (savedLyrics) {
        const parsed = JSON.parse(savedLyrics);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return formatLyricCuesToLrc(parsed);
        }
      }
    } catch {}
    return initialPreset.lrcContent;
  });

  const [lyrics, setLyrics] = useState<LyricLine[]>(() => {
    try {
      const saved = localStorage.getItem('omlila_saved_lyrics');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return parseLyricCues(initialPreset.lrcContent);
  });

  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [activeTab, setActiveTab] = useState<'look' | 'text' | 'audio'>('look');
  const [selection, setSelection] = useState<StoryboardSelection>({ kind: 'none' });
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [webMcpStatus, setWebMcpStatus] = useState<{
    transport: 'document.modelContext' | 'navigator.modelContext' | 'window-fallback';
    toolCount: number;
  }>({ transport: 'window-fallback', toolCount: 19 });

  const [customAudioName, setCustomAudioName] = useState<string>(() => {
    return localStorage.getItem('omlila_saved_audio_name') || 'Cinematic Journey (Demo)';
  });

  const defaultMediaItems: MediaSequenceItem[] = [
    {
      id: 'default_bg_1',
      name: 'Golden Horizon',
      type: 'image',
      url: `${baseUrl}mother_golden.jpg`,
      durationSec: 8.0,
    },
    {
      id: 'default_bg_2',
      name: 'Mystic Starfield',
      type: 'image',
      url: `${baseUrl}mother_night.jpg`,
      durationSec: 8.0,
    },
    {
      id: 'default_bg_3',
      name: 'Blossom Light',
      type: 'image',
      url: `${baseUrl}mother_flowers.jpg`,
      durationSec: 8.0,
    },
  ];

  const [bgMediaUrl, setBgMediaUrl] = useState<string | undefined>(`${baseUrl}mother_golden.jpg`);
  const [mediaItems, setMediaItems] = useState<MediaSequenceItem[]>(() => {
    try {
      const saved = localStorage.getItem('omlila_saved_mediaItems');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((it: MediaSequenceItem) =>
            it.url?.includes('photo-1447958272669-9c5ce24c8bf2')
              ? { ...it, url: `${baseUrl}mother_golden.jpg` }
              : it
          );
        }
      }
    } catch {}
    return defaultMediaItems;
  });

  const [styleConfig, setStyleConfig] = useState<StyleConfig>(() => {
    try {
      const saved = localStorage.getItem('omlila_saved_styleConfig');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.backgroundImageUrl && parsed.backgroundImageUrl.startsWith('blob:')) {
          parsed.backgroundImageUrl = defaultMediaItems[0].url;
        }
        return parsed;
      }
    } catch {}
    return {
      ...initialTheme.style,
      showLyrics: true,
      textMode: 'lyrics',
      fontFamily: initialTheme.style.fontFamily || 'Noto Sans Devanagari',
      fontSize: initialTheme.style.fontSize || 44,
      fontWeight: 'bold',
      fontStyle: 'normal',
      textColor: '#ffffff',
      activeTextColor: '#fbbf24',
      glowColor: 'transparent',
      glowIntensity: 0,
      strokeColor: 'rgba(0, 0, 0, 0.9)',
      strokeWidth: 3.5,
      textAlign: 'center',
      animationType: 'clean-subtitle',
      motionCurve: 'cinematic-cubic',
      backgroundType: 'image',
      backgroundColor: '#0c0e12',
      backgroundGradient: 'linear-gradient(135deg, #0c0e12, #151921)',
      backgroundImageUrl: defaultMediaItems[0].url,
      backgroundBlur: 0,
      backgroundDarken: 0.25,
      linesToShow: 2,
      highlightActiveWord: false,
      enableParticles: false,
      enableScanlines: false,
      enableHalftone: false,
      enableLetterbox: false,
      enableVignette: false,
      enableAudioSpectrum: false,
      enableKenBurns: true,
      enableScrimOverlay: true,
      videoFadeInSec: 0,
      videoFadeOutSec: 0,
      audioFadeInSec: 0,
      audioFadeOutSec: 0,
    };
  });

  const [lastSavedTimestamp, setLastSavedTimestamp] = useState<string | null>(null);
  const history = useStudioHistory<UndoSnapshot>(30);

  const showNotice = useCallback((message: string) => {
    setToastMsg(message);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const recordHistory = useCallback(() => {
    history.pushSnapshot({
      lyrics,
      mediaItems,
      styleConfig,
      aspectRatio,
    });
  }, [history, lyrics, mediaItems, styleConfig, aspectRatio]);

  const handleUndo = useCallback(() => {
    const prev = history.undo({ lyrics, mediaItems, styleConfig, aspectRatio });
    if (!prev) return;
    setLyrics(prev.lyrics);
    setLrcInputText(formatLyricCuesToLrc(prev.lyrics));
    setMediaItems(prev.mediaItems);
    setStyleConfig(prev.styleConfig);
    setAspectRatio(prev.aspectRatio);
    showNotice('Undid last change');
  }, [history, lyrics, mediaItems, styleConfig, aspectRatio, showNotice]);

  const handleRedo = useCallback(() => {
    const next = history.redo({ lyrics, mediaItems, styleConfig, aspectRatio });
    if (!next) return;
    setLyrics(next.lyrics);
    setLrcInputText(formatLyricCuesToLrc(next.lyrics));
    setMediaItems(next.mediaItems);
    setStyleConfig(next.styleConfig);
    setAspectRatio(next.aspectRatio);
    showNotice('Redid change');
  }, [history, lyrics, mediaItems, styleConfig, aspectRatio, showNotice]);

  // Apply workspace theme CSS attribute cleanly
  useEffect(() => {
    document.documentElement.setAttribute('data-workspace-theme', workspaceTheme);
  }, [workspaceTheme]);

  // Close project menu on outside click / Escape
  useEffect(() => {
    if (!isProjectMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsProjectMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.closest('[data-project-menu="true"]')) {
        setIsProjectMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [isProjectMenuOpen]);

  // Auto-save to localStorage
  useEffect(() => {
    if (!isHydratedRef.current) return;
    try {
      localStorage.setItem('omlila_saved_lyrics', JSON.stringify(lyrics));
      localStorage.setItem('omlila_saved_lrcText', lrcInputText);
      localStorage.setItem('omlila_saved_styleConfig', JSON.stringify(styleConfig));
      localStorage.setItem('omlila_saved_workspaceTheme', workspaceTheme);
      localStorage.setItem('omlila_saved_mediaItems', JSON.stringify(mediaItems));
      localStorage.setItem('omlila_saved_audio_name', customAudioName);
      setLastSavedTimestamp(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    } catch {}
  }, [lyrics, lrcInputText, styleConfig, workspaceTheme, mediaItems, customAudioName]);

  const [exportConfig, setExportConfig] = useState<ExportConfig>({
    aspectRatio: '16:9',
    quality: '1080p',
    fps: 30,
  });

  const [mainView, setMainView] = useState<'studio' | 'playground'>('studio');
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isAutoWizardOpen, setIsAutoWizardOpen] = useState(false);
  const [isLyricistModalOpen, setIsLyricistModalOpen] = useState(false);

  const [exportStatus, setExportStatus] = useState<ExportStatus>({
    isExporting: false,
    progress: 0,
    currentFrame: 0,
    totalFrames: 0,
    fps: 30,
    quality: '1080p',
    resolutionText: '1920x1080',
    stage: 'idle',
  });

  const beatSync = useBeatSync(
    styleConfig.enableBeatSync ?? false,
    styleConfig.beatSyncSensitivity ?? 1.0
  );

  const {
    isPlaying,
    currentTime,
    duration,
    volume,
    pause,
    togglePlay,
    seek,
    setVolume,
    setAudioUrl,
    audioUrl,
    audioRef,
  } = useLyricAudioSync(
    lyrics,
    initialPreset.audioUrl
      ? initialPreset.audioUrl.startsWith('http')
        ? initialPreset.audioUrl
        : `${baseUrl}${initialPreset.audioUrl.replace(/^\.\//, '')}`
      : `${baseUrl}demo_melody.wav`,
    beatSync.resumeAudioContext,
    {
      audioFadeInSec: styleConfig.audioFadeInSec,
      audioFadeOutSec: styleConfig.audioFadeOutSec,
      clipRange: styleConfig.clipRange,
    }
  );

  useEffect(() => {
    if (audioRef.current) {
      (window as any).omlilaAudioElement = audioRef.current;
    }
    if (styleConfig.enableBeatSync && audioRef.current) {
      beatSync.connectToAudio(audioRef.current);
    } else if (!styleConfig.enableBeatSync) {
      beatSync.disconnect();
    }
  }, [styleConfig.enableBeatSync, audioRef.current]);

  const handleTogglePlay = useCallback(async () => {
    await beatSync.resumeAudioContext();
    togglePlay();
  }, [beatSync, togglePlay]);

  // Restore blobs from IndexedDB on mount
  useEffect(() => {
    let isMounted = true;
    const restoreBlobs = async () => {
      try {
        const saved = localStorage.getItem('omlila_saved_mediaItems');
        const itemsToRestore: MediaSequenceItem[] = saved ? JSON.parse(saved) : mediaItems;
        if (Array.isArray(itemsToRestore) && itemsToRestore.length > 0) {
          const restoredPrimary = await Promise.all(
            itemsToRestore.map(async (item, idx) => {
              try {
                const file = await getMediaFile(item.sourceVideoId || item.id);
                if (file && file.size > 0) {
                  return { ...item, url: URL.createObjectURL(file) };
                }
              } catch {}
              if (item.url && !item.url.startsWith('blob:')) return item;
              return { ...item, url: defaultMediaItems[idx % defaultMediaItems.length].url };
            })
          );

          // Second pass: rehydrate Picture-in-Picture overlays from linked clips or IndexedDB
          const restored = await Promise.all(
            restoredPrimary.map(async (item) => {
              if (!item.pipOverlay) return item;
              const pip = item.pipOverlay;
              if (pip.sourceClipId) {
                const linkedClip = restoredPrimary.find(
                  (c) => c.id === pip.sourceClipId || c.sourceVideoId === pip.sourceClipId
                );
                if (linkedClip) {
                  return { ...item, pipOverlay: { ...pip, mediaUrl: linkedClip.url } };
                }
                try {
                  const pipFile = await getMediaFile(pip.sourceClipId);
                  if (pipFile && pipFile.size > 0) {
                    return { ...item, pipOverlay: { ...pip, mediaUrl: URL.createObjectURL(pipFile) } };
                  }
                } catch {}
              }
              if (pip.mediaUrl && !pip.mediaUrl.startsWith('blob:')) return item;
              return { ...item, pipOverlay: { ...pip, enabled: false } };
            })
          );

          if (isMounted) setMediaItems(restored);
        }
      } catch {}

      try {
        const savedAudio = await getAudioFile();
        if (savedAudio && savedAudio.size > 0 && isMounted) {
          setAudioUrl(URL.createObjectURL(savedAudio));
          const savedName = localStorage.getItem('omlila_saved_audio_name');
          if (savedName) setCustomAudioName(savedName);
        }
      } catch {} finally {
        isHydratedRef.current = true;
      }
    };
    restoreBlobs();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    setExportConfig((prev) => ({ ...prev, aspectRatio, clipRange: styleConfig.clipRange }));
  }, [aspectRatio, styleConfig.clipRange]);

  const handleExportProjectBackup = () => {
    const projectData = {
      appName: 'Omlila Video Studio',
      version: 2,
      exportedAt: new Date().toISOString(),
      lyrics,
      styleConfig,
      workspaceTheme,
      aspectRatio,
      mediaItems,
      audioName: customAudioName,
    };
    const blob = new Blob([JSON.stringify(projectData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `omlila_project_backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    setIsProjectMenuOpen(false);
    showNotice('Saved project backup (.json)');
  };

  const handleImportProjectBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = JSON.parse(evt.target?.result as string);
        recordHistory();
        if (data.lyrics) {
          setLyrics(data.lyrics);
          setLrcInputText(formatLyricCuesToLrc(data.lyrics));
        }
        if (data.styleConfig) setStyleConfig(data.styleConfig);
        if (data.workspaceTheme) setWorkspaceTheme(data.workspaceTheme);
        if (data.aspectRatio) setAspectRatio(data.aspectRatio);
        if (data.mediaItems) setMediaItems(data.mediaItems);
        if (data.audioName) setCustomAudioName(data.audioName);
        setIsProjectMenuOpen(false);
        showNotice('Loaded project backup');
      } catch {
        showNotice('Invalid project backup JSON file');
      }
    };
    reader.readAsText(file);
  };

  const handleLrcTextChange = (newText: string) => {
    setLrcInputText(newText);
    const parsed = parseLyricCues(newText);
    setLyrics(parsed);
  };

  const handleLrcFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      if (!content) return;
      recordHistory();
      const cleanText = unescapeRtf(content);
      let parsed = parseLyricCues(cleanText);
      const hasTimestamps = /\[\d{2}:\d{2}/.test(cleanText) || /-->/.test(cleanText);
      if (!hasTimestamps && parsed.length > 0) {
        parsed = autoSpreadLyricTimings(parsed, duration > 0 ? duration : 30, 1);
      }
      setLrcInputText(formatLyricCuesToLrc(parsed));
      setLyrics(parsed);
      showNotice(`Imported ${parsed.length} caption lines`);
    };
    reader.readAsText(file);
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    setCustomAudioName(file.name);
    localStorage.setItem('omlila_saved_audio_name', file.name);
    await saveAudioFile(file);
    showNotice(`Loaded audio: ${file.name}`);
  };

  const handleUploadStoryboardFiles = async (filesInput: FileList | File[]) => {
    const files = Array.from(filesInput);
    if (files.length === 0) return;
    recordHistory();
    const newItems: MediaSequenceItem[] = [];
    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      const isVideo = file.type.startsWith('video/');
      const url = URL.createObjectURL(file);
      const id = `clip_${Date.now()}_${idx}`;
      await saveMediaFile(id, file);
      newItems.push({
        id,
        name: file.name,
        type: isVideo ? 'video' : 'image',
        url,
        durationSec: 5.0,
        playbackDirection: 'forward',
        videoTimeStretchMode: 'auto-fit-duration',
      });
    }
    const combined = [...mediaItems, ...newItems];
    const effectiveWin = getEffectiveTimeWindow(duration, styleConfig.clipRange);
    const fitted =
      effectiveWin.durationSec > 0
        ? autoFitMediaToDuration(combined, effectiveWin.durationSec)
        : combined;
    setMediaItems(fitted);
    setSelection({ kind: 'clip', clipId: newItems[0].id });
    showNotice(`Added ${newItems.length} ${newItems.length === 1 ? 'clip' : 'clips'} to storyboard`);
  };

  const handleBgMediaUpload = async (file: File) => {
    await handleUploadStoryboardFiles([file]);
  };

  const handleAutoFitStoryboard = () => {
    if (mediaItems.length === 0) return;
    recordHistory();
    const effectiveWin = getEffectiveTimeWindow(duration, styleConfig.clipRange);
    setMediaItems(autoFitMediaToDuration(mediaItems, effectiveWin.durationSec));
    showNotice(`Auto-fitted clips to ${effectiveWin.durationSec.toFixed(1)}s`);
  };

  const handleSplitAtPlayhead = useCallback(() => {
    const splitRes = splitMediaItemAtTime(mediaItems, currentTime);
    if (!splitRes) {
      showNotice('Move the playhead inside a clip to split it');
      return;
    }
    recordHistory();
    setMediaItems(splitRes.items);
    const secondClip = splitRes.items[splitRes.splitIndex];
    if (secondClip) {
      setSelection({ kind: 'clip', clipId: secondClip.id });
    }
    showNotice('Split clip at playhead');
  }, [mediaItems, currentTime, recordHistory, showNotice]);

  const handleUpdateTransition = (
    clipIndex: number,
    type: SceneTransitionType,
    applyAll: boolean
  ) => {
    recordHistory();
    if (applyAll) {
      setStyleConfig((prev) => ({ ...prev, sequenceTransitionType: type }));
      setMediaItems((prev) => prev.map((item) => ({ ...item, transitionType: type })));
      showNotice(`Applied ${type} to all cuts`);
    } else {
      setMediaItems((prev) =>
        prev.map((item, idx) => (idx === clipIndex ? { ...item, transitionType: type } : item))
      );
    }
  };

  const handleAddAudioMarker = useCallback(
    (timeSec: number) => {
      const safeT = Number(Math.max(0, Math.min(Math.max(1, duration || 24), timeSec)).toFixed(1));
      recordHistory();
      setStyleConfig((prev) => {
        const existing = prev.audioMarkers || [];
        if (existing.some((m) => Math.abs(m - safeT) < 0.4)) {
          return prev;
        }
        const nextMarkers = [...existing, safeT].sort((a, b) => a - b);
        return { ...prev, audioMarkers: nextMarkers };
      });
      showNotice(`Marked point at ${safeT.toFixed(1)}s — click pin to snap window`);
    },
    [duration, recordHistory, showNotice]
  );

  const handleRemoveAudioMarker = useCallback(
    (timeSec: number) => {
      recordHistory();
      setStyleConfig((prev) => ({
        ...prev,
        audioMarkers: (prev.audioMarkers || []).filter((m) => Math.abs(m - timeSec) > 0.05),
      }));
    },
    [recordHistory]
  );

  const handleQuickClipRange = (seconds: number | 'custom' | null) => {
    recordHistory();
    const safeDur = Math.max(2, duration || 24);
    if (seconds === null) {
      setStyleConfig((prev) => ({
        ...prev,
        clipRange: { enabled: false, startSec: 0, endSec: safeDur },
      }));
      showNotice('Using full track length');
      return;
    }
    if (seconds === 'custom') {
      const existing = styleConfig.clipRange;
      const start = existing?.enabled
        ? Math.min(existing.startSec, Math.max(0, safeDur - 2))
        : Number((safeDur * 0.1).toFixed(1));
      const end = existing?.enabled
        ? Math.min(safeDur, Math.max(start + 2, existing.endSec))
        : Number(Math.min(safeDur, Math.max(start + 2, safeDur * 0.8)).toFixed(1));
      setStyleConfig((prev) => ({
        ...prev,
        clipRange: { enabled: true, startSec: start, endSec: end },
      }));
      seek(start);
      showNotice('Drag edges or top bar on waveform to adjust clip start & end');
      return;
    }
    const baseStart = styleConfig.clipRange?.enabled ? styleConfig.clipRange.startSec : currentTime;
    const start = Math.min(baseStart, Math.max(0, safeDur - seconds));
    const end = Math.min(safeDur, start + seconds);
    setStyleConfig((prev) => ({
      ...prev,
      clipRange: { enabled: true, startSec: Number(start.toFixed(1)), endSec: Number(end.toFixed(1)) },
    }));
    seek(start);
    showNotice(`Selected ${seconds}s window — drag top bar or edges to move Start & End`);
  };

  const handleSelectPreset = (presetId: string): boolean => {
    const preset = SAMPLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return false;
    recordHistory();
    pause();
    setLrcInputText(preset.lrcContent);
    setLyrics(parseLyricCues(preset.lrcContent));
    if (preset.audioUrl) {
      const resolvedUrl = preset.audioUrl.startsWith('http')
        ? preset.audioUrl
        : `${baseUrl}${preset.audioUrl.replace(/^\.\//, '')}`;
      setAudioUrl(resolvedUrl);
      setCustomAudioName(`${preset.title} (Demo)`);
    } else {
      const synthUrl = createSynthesizedAudioUrl(preset.id === 'cartoon-pop' ? 'lofi' : 'synthwave');
      setAudioUrl(synthUrl);
      setCustomAudioName(`${preset.title} (Synth Demo)`);
    }
    const theme = THEME_PRESETS.find((t) => t.id === preset.theme);
    if (theme) {
      setStyleConfig((prev) => ({ ...prev, ...theme.style, showLyrics: true }));
    }
    if (preset.coverImage) setBgMediaUrl(preset.coverImage);
    seek(0);
    setIsProjectMenuOpen(false);
    showNotice(`Loaded demo: ${preset.title}`);
    return true;
  };

  const handleApplyAutoVideo = (config: {
    audioUrl: string;
    audioName?: string;
    lyrics: LyricLine[];
    lrcRawText: string;
    mediaItems: MediaSequenceItem[];
    styleConfig: StyleConfig;
    aspectRatio: AspectRatio;
    quality: ResolutionQuality;
    autoTriggerExport?: boolean;
  }) => {
    recordHistory();
    if (config.audioUrl) {
      setAudioUrl(config.audioUrl);
      if (config.audioName) setCustomAudioName(config.audioName);
    }
    if (config.lyrics.length > 0) {
      setLyrics(config.lyrics);
      setLrcInputText(formatLyricCuesToLrc(config.lyrics));
    }
    if (config.mediaItems.length > 0) {
      setMediaItems(config.mediaItems);
    }
    setStyleConfig(config.styleConfig);
    setAspectRatio(config.aspectRatio);
    setExportConfig((prev) => ({
      ...prev,
      aspectRatio: config.aspectRatio,
      quality: config.quality,
    }));
    setSelection({ kind: 'none' });
    seek(0);
    showNotice('Created new project in studio');
  };

  const handleStartExport = async () => {
    pause();
    setIsExportModalOpen(true);

    const activeExportConfig: ExportConfig = {
      ...exportConfig,
      clipRange: styleConfig.clipRange,
    };

    const qCfg = QUALITY_CONFIGS[activeExportConfig.quality];
    const dims = qCfg.getDimensions(activeExportConfig.aspectRatio);

    setExportStatus({
      isExporting: true,
      progress: 0,
      currentFrame: 0,
      totalFrames: 0,
      fps: activeExportConfig.fps,
      quality: activeExportConfig.quality,
      resolutionText: `${dims.width}x${dims.height}`,
      stage: 'rendering-video',
    });

    try {
      const mp4Blob = await exportLyricalVideoMP4(
        lyrics,
        audioUrl || '',
        styleConfig,
        activeExportConfig,
        (status) => setExportStatus(status),
        undefined,
        mediaItems
      );
      (window as any).lastExportedBlob = mp4Blob;
    } catch (err: any) {
      setExportStatus({
        isExporting: false,
        progress: 0,
        currentFrame: 0,
        totalFrames: 0,
        fps: activeExportConfig.fps,
        quality: activeExportConfig.quality,
        resolutionText: `${dims.width}x${dims.height}`,
        stage: 'error',
        errorMessage: err.message || 'Failed to export video',
      });
    }
  };

  // Keyboard shortcuts (safely ignored while typing in inputs/textareas/selects)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (isExportModalOpen || isAutoWizardOpen) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleAddAudioMarker(currentTime);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seek(Math.min(duration, currentTime + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seek(Math.max(0, currentTime - 1));
      } else if (e.key === 'Escape' && selection.kind !== 'none') {
        setSelection({ kind: 'none' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isExportModalOpen,
    isAutoWizardOpen,
    handleTogglePlay,
    handleSplitAtPlayhead,
    handleAddAudioMarker,
    handleUndo,
    handleRedo,
    seek,
    duration,
    currentTime,
    selection.kind,
  ]);

  // Keep external automation bridge & browser-native W3C WebMCP tools synced via live refs (zero stale closures)
  const latestStateRef = useRef({
    lyrics,
    lrcText: lrcInputText,
    aspectRatio,
    styleConfig,
    workspaceTheme,
    mediaItems,
    bgMediaUrl,
    audioUrl: audioUrl || '',
    audioName: customAudioName,
    exportConfig,
    isPlaying,
    currentTime,
    duration,
    bpm: beatSync.bpm,
    beatStrength: beatSync.beatStrength,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    isReady: true,
  });

  latestStateRef.current = {
    lyrics,
    lrcText: lrcInputText,
    aspectRatio,
    styleConfig,
    workspaceTheme,
    mediaItems,
    bgMediaUrl,
    audioUrl: audioUrl || '',
    audioName: customAudioName,
    exportConfig,
    isPlaying,
    currentTime,
    duration,
    bpm: beatSync.bpm,
    beatStrength: beatSync.beatStrength,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    isReady: true,
  };

  const liveHandlersRef = useRef({
    recordHistory,
    handleLrcTextChange,
    setLyricsFromLines: (lines: LyricLine[]) => {
      setLyrics(lines);
      setLrcInputText(formatLyricCuesToLrc(lines));
    },
    setStyleConfig,
    setWorkspaceTheme,
    setAspectRatio,
    setMediaItems,
    setAudioUrl,
    handleTogglePlay,
    pause,
    seek,
    handleUndo,
    handleRedo,
    handleSelectPreset,
    handleStartExport,
    showNotice,
    setExportStatus,
  });

  liveHandlersRef.current = {
    recordHistory,
    handleLrcTextChange,
    setLyricsFromLines: (lines: LyricLine[]) => {
      setLyrics(lines);
      setLrcInputText(formatLyricCuesToLrc(lines));
    },
    setStyleConfig,
    setWorkspaceTheme,
    setAspectRatio,
    setMediaItems,
    setAudioUrl,
    handleTogglePlay,
    pause,
    seek,
    handleUndo,
    handleRedo,
    handleSelectPreset,
    handleStartExport,
    showNotice,
    setExportStatus,
  };

  useEffect(() => {
    const capturePreviewCanvas = (format: 'png' | 'jpeg' = 'png') => {
      const canvas = (document.querySelector('canvas[data-studio-preview-canvas="true"]') ||
        document.querySelector('canvas')) as HTMLCanvasElement | null;
      if (!canvas) {
        throw new Error('Studio preview canvas not found in DOM');
      }
      return canvas.toDataURL(format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.94);
    };

    const runProgrammaticExport = async (opts: {
      aspectRatio?: AspectRatio;
      quality?: ResolutionQuality;
      fps?: 24 | 30 | 60;
      triggerDownload?: boolean;
      onProgress?: (progress: number, stage: string) => void;
    } = {}) => {
      const st = latestStateRef.current;
      liveHandlersRef.current.pause();
      const targetConfig: ExportConfig = {
        aspectRatio: opts.aspectRatio || st.aspectRatio,
        quality: opts.quality || st.exportConfig.quality,
        fps: opts.fps || st.exportConfig.fps || 30,
        clipRange: st.styleConfig.clipRange,
      };
      const qCfg = QUALITY_CONFIGS[targetConfig.quality];
      const dims = qCfg.getDimensions(targetConfig.aspectRatio);
      const effectiveWin = getEffectiveTimeWindow(st.duration, targetConfig.clipRange);

      const blob = await exportLyricalVideoMP4(
        st.lyrics,
        st.audioUrl || '',
        st.styleConfig,
        targetConfig,
        (status) => {
          liveHandlersRef.current.setExportStatus(status);
          if (opts.onProgress) opts.onProgress(status.progress, status.stage);
        },
        undefined,
        st.mediaItems
      );
      (window as any).lastExportedBlob = blob;
      const filename = `omlila_video_${targetConfig.quality}_${Date.now()}.mp4`;
      const downloadUrl = URL.createObjectURL(blob);
      if (opts.triggerDownload) {
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = filename;
        a.click();
      }
      return {
        blob,
        filename,
        sizeBytes: blob.size,
        durationSec: Number(effectiveWin.durationSec.toFixed(2)),
        resolution: `${dims.width}x${dims.height}`,
        downloadUrl,
      };
    };

    registerStudioBridge({
      getState: () => latestStateRef.current,
      setLyrics: (lrc) => liveHandlersRef.current.handleLrcTextChange(lrc),
      setTheme: (themeId) => {
        const theme = THEME_PRESETS.find((t) => t.id === themeId);
        if (theme) liveHandlersRef.current.setStyleConfig((prev) => ({ ...prev, ...theme.style }));
      },
      setStyleConfig: (cfg) => liveHandlersRef.current.setStyleConfig((prev) => ({ ...prev, ...cfg })),
      setWorkspaceTheme: (th) => liveHandlersRef.current.setWorkspaceTheme(th),
      setAspectRatio: (r) => liveHandlersRef.current.setAspectRatio(r),
      setMediaItems: (items) => liveHandlersRef.current.setMediaItems(items),
      addMediaItem: (item) => liveHandlersRef.current.setMediaItems((prev) => [...prev, item]),
      setAudioUrl: (url) => liveHandlersRef.current.setAudioUrl(url),
      play: () => {
        if (!latestStateRef.current.isPlaying) liveHandlersRef.current.handleTogglePlay();
      },
      pause: () => liveHandlersRef.current.pause(),
      togglePlay: () => liveHandlersRef.current.handleTogglePlay(),
      seek: (sec) => liveHandlersRef.current.seek(sec),
      exportMP4: async (opts = {}) => {
        const res = await runProgrammaticExport(opts);
        return {
          blob: res.blob,
          filename: res.filename,
          duration: res.durationSec,
        };
      },
    });

    const webMcpHandle = registerStudioWebMcp({
      getState: () => latestStateRef.current,
      recordHistory: () => liveHandlersRef.current.recordHistory(),
      setAspectRatio: (ratio) => liveHandlersRef.current.setAspectRatio(ratio),
      setStyleConfig: (updater) => liveHandlersRef.current.setStyleConfig(updater),
      setMediaItems: (items) => liveHandlersRef.current.setMediaItems(items),
      setLyrics: (lines) => liveHandlersRef.current.setLyricsFromLines(lines),
      play: () => {
        if (!latestStateRef.current.isPlaying) liveHandlersRef.current.handleTogglePlay();
      },
      pause: () => liveHandlersRef.current.pause(),
      seek: (sec) => liveHandlersRef.current.seek(sec),
      undo: () => liveHandlersRef.current.handleUndo(),
      redo: () => liveHandlersRef.current.handleRedo(),
      loadDemoPreset: (presetId) => liveHandlersRef.current.handleSelectPreset(presetId),
      captureCanvasFrame: (format) => capturePreviewCanvas(format),
      exportMP4: async (opts) => {
        const res = await runProgrammaticExport(opts);
        return {
          filename: res.filename,
          sizeBytes: res.sizeBytes,
          durationSec: res.durationSec,
          resolution: res.resolution,
          downloadUrl: res.downloadUrl,
        };
      },
      onAgentActivity: (_toolName, summary) => {
        liveHandlersRef.current.showNotice(`Agent: ${summary}`);
      },
    });

    setWebMcpStatus({
      transport: webMcpHandle.transport,
      toolCount: webMcpHandle.toolCount,
    });

    (window as any).triggerStudioExport = () => liveHandlersRef.current.handleStartExport();
    (window as any).exportLyricalVideoMP4 = exportLyricalVideoMP4;

    return () => {
      webMcpHandle.dispose();
    };
  }, []);

  const effectiveWindow = getEffectiveTimeWindow(duration, styleConfig.clipRange);

  return (
    <div className="min-h-screen md-surface flex flex-col">
      {/* SLIM SINGLE-ROW STUDIO HEADER (56px) */}
      <header className="sticky top-0 z-40 h-14 px-3 sm:px-5 bg-[var(--md-sys-color-surface-container)] border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2">
        {/* Left: Brand & Auto-save indicator */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-primary)] flex items-center justify-center shrink-0">
            <Video className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="hidden md:flex items-center gap-2 min-w-0">
            <h1 className="text-sm font-bold text-[var(--md-sys-color-on-surface)] tracking-[-0.01em] truncate m-0">
              Omlila Studio
            </h1>
            {lastSavedTimestamp && (
              <span
                title={`Auto-saved at ${lastSavedTimestamp}`}
                className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[var(--md-sys-color-on-surface-variant)]"
              >
                <Check className="w-3 h-3 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <span>Saved</span>
              </span>
            )}
          </div>

          {isLyricistEnabled && (
            <div className="hidden md:flex items-center gap-1 ml-2 pl-2 border-l border-[var(--md-sys-color-outline-variant)]">
              <button
                type="button"
                onClick={() => setMainView('studio')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  mainView === 'studio'
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)]'
                }`}
              >
                Studio
              </button>
              <button
                type="button"
                onClick={() => setMainView('playground')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  mainView === 'playground'
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)]'
                }`}
              >
                AI Lyricist
              </button>
            </div>
          )}
        </div>

        {/* Center: Creator Format Switcher */}
        <div
          role="group"
          aria-label="Video format selector"
          className="flex items-center p-1 rounded-xl bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)]"
        >
          {([
            { id: '9:16', label: 'Reels', sub: '9:16', icon: Smartphone },
            { id: '16:9', label: 'YouTube', sub: '16:9', icon: Monitor },
            { id: '1:1', label: 'Square', sub: '1:1', icon: Square },
          ] as const).map(({ id, label, sub, icon: Icon }) => {
            const active = aspectRatio === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  recordHistory();
                  setAspectRatio(id);
                }}
                aria-pressed={active}
                title={`${label} (${sub})`}
                className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{label}</span>
                <span className="font-mono text-[10px] opacity-80">{sub}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Undo/Redo + Quick Start + Export + Compact Project Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden md:flex items-center gap-0.5 mr-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!history.canUndo}
              title="Undo (Cmd/Ctrl+Z)"
              aria-label="Undo"
              className="p-1.5 rounded-lg text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!history.canRedo}
              title="Redo (Cmd/Ctrl+Shift+Z)"
              aria-label="Redo"
              className="p-1.5 rounded-lg text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <Redo2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsAutoWizardOpen(true)}
            className="md-button-outlined !py-1.5 !px-2.5 sm:!px-3 !text-xs inline-flex items-center gap-1.5"
          >
            <Wand2 className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span className="hidden sm:inline">Quick Start</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="md-button-filled !py-1.5 !px-3 sm:!px-3.5 !text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export</span>
          </button>

          {/* Secondary Actions & Settings Overflow Menu */}
          <div className="relative" data-project-menu="true">
            <button
              type="button"
              onClick={() => setIsProjectMenuOpen((v) => !v)}
              aria-expanded={isProjectMenuOpen}
              aria-label="Project and studio settings menu"
              className="p-1.5 rounded-lg bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>

            {isProjectMenuOpen && (
              <div
                data-project-menu="true"
                className="absolute right-0 mt-2 w-64 rounded-xl bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline)] shadow-[var(--md-sys-elevation-4)] p-2 space-y-1 z-50 text-xs"
              >
                <button
                  type="button"
                  onClick={handleExportProjectBackup}
                  className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 text-[var(--md-sys-color-on-surface)] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                  <span>Save Project Backup (.json)</span>
                </button>

                <label className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 text-[var(--md-sys-color-on-surface)] cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                  <span>Load Project Backup (.json)</span>
                  <input type="file" accept=".json" onChange={handleImportProjectBackup} className="hidden" />
                </label>

                <div className="pt-1.5 mt-1 border-t border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 space-y-1.5">
                  <label htmlFor="studio-theme-menu-select" className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] inline-flex items-center gap-1.5">
                    <Palette className="w-3 h-3" aria-hidden="true" />
                    <span>Studio Appearance</span>
                  </label>
                  <select
                    id="studio-theme-menu-select"
                    value={workspaceTheme}
                    onChange={(e) => setWorkspaceTheme(e.target.value as AppWorkspaceTheme)}
                    className="w-full rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] px-2 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
                  >
                    {WORKSPACE_THEMES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-1.5 mt-1 border-t border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 space-y-1 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  <div className="font-medium text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1.5">
                    <Keyboard className="w-3 h-3" aria-hidden="true" />
                    <span>Shortcuts</span>
                  </div>
                  <div className="flex justify-between"><span>Play / Pause</span><kbd className="font-mono">Space</kbd></div>
                  <div className="flex justify-between"><span>Split Clip</span><kbd className="font-mono">S</kbd></div>
                  <div className="flex justify-between"><span>Mark Audio Point</span><kbd className="font-mono">M</kbd></div>
                  <div className="flex justify-between"><span>Undo / Redo</span><kbd className="font-mono">⌘Z / ⇧⌘Z</kbd></div>
                </div>

                <div className="pt-1.5 mt-1 border-t border-[var(--md-sys-color-outline-variant)] px-2.5 py-1.5 space-y-1 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[var(--md-sys-color-on-surface)] inline-flex items-center gap-1.5">
                      <Cpu className="w-3 h-3 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                      <span>WebMCP Ready</span>
                    </span>
                    <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
                      {webMcpStatus.toolCount} tools
                    </span>
                  </div>
                  <div className="text-[10px] font-mono truncate opacity-80" title={webMcpStatus.transport}>
                    {webMcpStatus.transport === 'window-fallback'
                      ? 'window.omlilaWebMcp + W3C modelContext'
                      : webMcpStatus.transport}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Non-blocking subtle status toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-xl bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-primary)]/50 text-xs font-medium text-[var(--md-sys-color-on-surface)] shadow-[var(--md-sys-elevation-4)]"
        >
          {toastMsg}
        </div>
      )}

      {/* MAIN WORKSPACE */}
      {isLyricistEnabled && mainView === 'playground' ? (
        <NepaliLyricistPlaygroundPage
          onImportToStudio={(lrcContent) => {
            handleLrcTextChange(lrcContent);
            setMainView('studio');
          }}
          onNavigateToStudio={() => setMainView('studio')}
        />
      ) : (
        <main className="flex-1 w-full max-w-[1920px] mx-auto px-3 sm:px-5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* LEFT STAGE: Live Preview + Audio Waveform + Horizontal Visual Storyboard (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-3 min-w-0">
            <div className="md-surface-container p-3">
              <CanvasViewport
                lyrics={lyrics}
                currentTime={currentTime}
                style={styleConfig}
                aspectRatio={aspectRatio}
                bgMediaUrl={bgMediaUrl}
                mediaItems={mediaItems}
                selectedClipId={selection.kind === 'clip' ? selection.clipId : null}
                onUpdateMediaItems={setMediaItems}
                onRecordHistory={recordHistory}
                onStyleChange={(nextStyle) => {
                  setStyleConfig(nextStyle);
                }}
                isPlaying={isPlaying}
                togglePlay={handleTogglePlay}
                duration={duration}
                seek={seek}
                beatStrength={beatSync.beatStrength}
                bpm={beatSync.bpm}
                isBeatSyncConnected={beatSync.isConnected}
              />
            </div>

            <AudioWaveformBar
              audioUrl={audioUrl}
              audioName={customAudioName}
              isPlaying={isPlaying}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              videoFadeInSec={styleConfig.videoFadeInSec}
              videoFadeOutSec={styleConfig.videoFadeOutSec}
              audioFadeInSec={styleConfig.audioFadeInSec}
              audioFadeOutSec={styleConfig.audioFadeOutSec}
              clipRange={styleConfig.clipRange}
              markers={styleConfig.audioMarkers || []}
              onTogglePlay={handleTogglePlay}
              onSeek={seek}
              onVolumeChange={setVolume}
              onUploadAudio={handleAudioFileUpload}
              onQuickClipRange={handleQuickClipRange}
              onClipRangeDragStart={recordHistory}
              onChangeClipRange={(nextRange) =>
                setStyleConfig((prev) => ({ ...prev, clipRange: nextRange }))
              }
              onAddMarker={handleAddAudioMarker}
              onRemoveMarker={handleRemoveAudioMarker}
            />

            <HorizontalStoryboard
              mediaItems={mediaItems}
              currentTime={currentTime}
              audioDuration={effectiveWindow.durationSec}
              globalTransitionType={styleConfig.sequenceTransitionType || 'crossfade'}
              introCard={styleConfig.introCard}
              outroCard={styleConfig.outroCard}
              selection={selection}
              onSelect={setSelection}
              onUpdateMediaItems={(next) => {
                recordHistory();
                setMediaItems(next);
              }}
              onUploadFiles={handleUploadStoryboardFiles}
              onAutoFit={handleAutoFitStoryboard}
              onSplitAtPlayhead={handleSplitAtPlayhead}
              onSeek={seek}
              onUpdateTransition={handleUpdateTransition}
            />
          </div>

          {/* RIGHT PANEL: Contextual Inspector (when Intro/Outro/Clip selected) OR Calm 3-Tab Studio Controls (4 cols) */}
          <aside className="lg:col-span-4 flex flex-col gap-3.5 min-w-0">
            {selection.kind !== 'none' ? (
              <ContextualInspector
                selection={selection}
                mediaItems={mediaItems}
                style={styleConfig}
                currentTime={currentTime}
                audioDuration={effectiveWindow.durationSec}
                onClose={() => setSelection({ kind: 'none' })}
                onUpdateStyle={(updater) => {
                  recordHistory();
                  setStyleConfig(updater);
                }}
                onUpdateMediaItems={(next) => {
                  recordHistory();
                  setMediaItems(next);
                }}
                onSplitAtPlayhead={handleSplitAtPlayhead}
                onSeek={seek}
                onPreviewFromTime={(sec) => {
                  seek(sec);
                  if (!isPlaying) handleTogglePlay();
                }}
              />
            ) : (
              <>
                {/* 3 Calm Creator Tabs */}
                <div
                  role="tablist"
                  aria-label="Studio tools"
                  className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]"
                >
                  {([
                    { id: 'look', label: 'Look', icon: Sliders },
                    { id: 'text', label: 'Captions', icon: Type },
                    { id: 'audio', label: 'Fades & Audio', icon: Music },
                  ] as const).map(({ id, label, icon: Icon }) => {
                    const active = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(id)}
                        className={`py-2 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          active
                            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                            : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>

                {activeTab === 'look' ? (
                  <StreamlinedLookPanel
                    style={styleConfig}
                    onChange={(nextStyle) => {
                      recordHistory();
                      setStyleConfig(nextStyle);
                    }}
                    onBgUpload={handleBgMediaUpload}
                  />
                ) : activeTab === 'text' ? (
                  <StreamlinedTextPanel
                    lyrics={lyrics}
                    rawLrcText={lrcInputText}
                    style={styleConfig}
                    audioUrl={audioUrl}
                    currentTime={currentTime}
                    audioDuration={duration}
                    onUpdateLyrics={(newLyrics) => {
                      recordHistory();
                      setLyrics(newLyrics);
                      setLrcInputText(formatLyricCuesToLrc(newLyrics));
                    }}
                    onRawTextChange={handleLrcTextChange}
                    onFileUpload={handleLrcFileUpload}
                    onSeek={seek}
                    onUpdateStyle={(updater) => {
                      recordHistory();
                      setStyleConfig(updater);
                    }}
                  />
                ) : (
                  <AudioFadesPanel
                    audioName={customAudioName}
                    duration={duration}
                    style={styleConfig}
                    mediaItems={mediaItems}
                    onUploadAudio={handleAudioFileUpload}
                    onSelectDemoPreset={handleSelectPreset}
                    onUpdateStyle={(updater) => {
                      recordHistory();
                      setStyleConfig(updater);
                    }}
                    onUpdateMediaItems={(next) => {
                      recordHistory();
                      setMediaItems(next);
                    }}
                  />
                )}
              </>
            )}
          </aside>
        </main>
      )}

      {/* EXPORT MODAL */}
      {isExportModalOpen && (
        <ExportModal
          status={exportStatus}
          exportConfig={exportConfig}
          durationSec={effectiveWindow.durationSec}
          isClippedRange={effectiveWindow.isClipped}
          onConfigChange={setExportConfig}
          onStartExport={handleStartExport}
          onClose={() => {
            setIsExportModalOpen(false);
            setExportStatus({
              isExporting: false,
              progress: 0,
              currentFrame: 0,
              totalFrames: 0,
              fps: exportConfig.fps,
              quality: exportConfig.quality,
              resolutionText: '',
              stage: 'idle',
            });
          }}
        />
      )}

      {/* QUICK START BUILDER MODAL */}
      {isAutoWizardOpen && (
        <AutoVideoWizardModal
          currentAudioDuration={duration}
          onClose={() => setIsAutoWizardOpen(false)}
          onApplyAutoVideo={handleApplyAutoVideo}
        />
      )}

      {isLyricistEnabled && (
        <NepaliLyricistModal
          isOpen={isLyricistModalOpen}
          onClose={() => setIsLyricistModalOpen(false)}
          onImportLyrics={(lrcContent) => handleLrcTextChange(lrcContent)}
          onOpenPlaygroundPage={() => setMainView('playground')}
        />
      )}
    </div>
  );
}
