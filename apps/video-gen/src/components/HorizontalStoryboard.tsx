import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Plus,
  Sparkles,
  Scissors,
  Wand2,
  Film,
  Image as ImageIcon,
  GripHorizontal,
  Trash2,
  ArrowLeftRight,
  Clapperboard,
  Flag,
  PictureInPicture2,
} from 'lucide-react';
import type { MediaSequenceItem, SceneTransitionType, TitleCardConfig } from '../types';
import { getMediaClipRanges } from '../utils/studioTimeline';
import { generateVideoThumbnail } from '../utils/thumbnailGenerator';

export type StoryboardSelection =
  | { kind: 'none' }
  | { kind: 'intro' }
  | { kind: 'outro' }
  | { kind: 'clip'; clipId: string };

interface HorizontalStoryboardProps {
  mediaItems: MediaSequenceItem[];
  currentTime: number;
  audioDuration: number;
  globalTransitionType: SceneTransitionType;
  introCard?: TitleCardConfig;
  outroCard?: TitleCardConfig;
  selection: StoryboardSelection;
  onSelect: (sel: StoryboardSelection) => void;
  onUpdateMediaItems: (items: MediaSequenceItem[]) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onAutoFit: () => void;
  onSplitAtPlayhead: () => void;
  onSeek: (sec: number) => void;
  onUpdateTransition: (clipIndex: number, type: SceneTransitionType, applyAll: boolean) => void;
}

const TRANSITION_OPTIONS: { id: SceneTransitionType; label: string; short: string; desc: string }[] = [
  { id: 'crossfade', label: 'Crossfade', short: 'Fade', desc: 'Smooth blend' },
  { id: 'blur-dissolve', label: 'Blur Dissolve', short: 'Blur', desc: 'Soft dreamy blend' },
  { id: 'slide-left', label: 'Slide Left', short: 'Slide', desc: 'Dynamic push cut' },
  { id: 'zoom-blur', label: 'Zoom Blur', short: 'Zoom', desc: 'Punchy Reel whip' },
  { id: 'wipe-right', label: 'Wipe Reveal', short: 'Wipe', desc: 'Clean swipe reveal' },
  { id: 'flash-cut', label: 'Flash Cut', short: 'Flash', desc: 'Music beat flash' },
  { id: 'fade-black', label: 'Dip to Black', short: 'Black', desc: 'Cinema fade out/in' },
  { id: 'instant-cut', label: 'Hard Cut', short: 'Cut', desc: 'Snappy instant cut' },
];

interface SortableClipCardProps {
  item: MediaSequenceItem;
  index: number;
  startSec: number;
  endSec: number;
  isSelected: boolean;
  isPlayingNow: boolean;
  thumbnailSrc?: string;
  onClick: () => void;
  onDelete: () => void;
}

const SortableClipCard: React.FC<SortableClipCardProps> = ({
  item,
  index,
  startSec,
  endSec,
  isSelected,
  isPlayingNow,
  thumbnailSrc,
  onClick,
  onDelete,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group relative w-36 shrink-0 rounded-xl overflow-hidden border transition-colors select-none ${
        isDragging
          ? 'opacity-90 border-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-primary)]/40'
          : isSelected
          ? 'border-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-primary)]/35 bg-[var(--md-sys-color-surface-container-high)]'
          : isPlayingNow
          ? 'border-[var(--md-sys-color-primary)]/70 bg-[var(--md-sys-color-surface-container-high)]'
          : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] hover:border-[var(--md-sys-color-outline)]'
      }`}
    >
      {/* Visual Thumbnail Area */}
      <button
        type="button"
        onClick={onClick}
        aria-label={`Select clip ${index + 1}: ${item.name}, duration ${item.durationSec.toFixed(1)} seconds`}
        className="w-full text-left block cursor-pointer focus-visible:outline-none"
      >
        <div className="relative h-20 w-full bg-[var(--md-sys-color-surface-container-lowest)] overflow-hidden">
          {item.type === 'image' ? (
            <img
              src={item.url}
              alt={item.name}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
              loading="lazy"
            />
          ) : thumbnailSrc ? (
            <img
              src={thumbnailSrc}
              alt={item.name}
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1b2230] to-[#11151d] text-[var(--md-sys-color-on-surface-variant)]">
              <Film className="w-6 h-6 opacity-60" aria-hidden="true" />
            </div>
          )}

          {/* Subtle bottom readability scrim inside thumbnail */}
          <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />

          {/* Clip index & type badge */}
          <div className="absolute top-1.5 left-1.5 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-semibold text-white/90">
            {item.type === 'video' ? (
              <Film className="w-2.5 h-2.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            ) : (
              <ImageIcon className="w-2.5 h-2.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            )}
            <span className="tabular-nums">{index + 1}</span>
          </div>

          {/* Duration pill */}
          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
            {item.pipOverlay?.enabled && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[9px] font-bold">
                PiP
              </span>
            )}
            <span className="px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono tabular-nums text-white font-semibold">
              {item.durationSec.toFixed(1)}s
            </span>
          </div>

          {/* Active playhead bar along top */}
          {isPlayingNow && (
            <div className="absolute inset-x-0 top-0 h-1 bg-[var(--md-sys-color-primary)]" />
          )}
        </div>

        {/* Footer Name & Range */}
        <div className="px-2 py-1.5 flex items-center justify-between gap-1">
          <span className="text-[11px] font-medium text-[var(--md-sys-color-on-surface)] truncate">
            {item.name}
          </span>
          <span className="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] shrink-0">
            {Math.floor(startSec)}–{Math.ceil(endSec)}s
          </span>
        </div>
      </button>

      {/* Drag Handle (top center) */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder clip ${item.name}`}
        title="Drag to reorder"
        className="absolute top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-black/70 text-white/75 hover:text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition cursor-grab active:cursor-grabbing"
      >
        <GripHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {/* Quick Remove (top right) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        aria-label={`Remove clip ${item.name}`}
        title="Remove clip"
        className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-white/75 hover:text-rose-300 hover:bg-black/90 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition cursor-pointer"
      >
        <Trash2 className="w-3 h-3" aria-hidden="true" />
      </button>
    </div>
  );
};

export const HorizontalStoryboard: React.FC<HorizontalStoryboardProps> = ({
  mediaItems,
  currentTime,
  audioDuration,
  globalTransitionType,
  introCard,
  outroCard,
  selection,
  onSelect,
  onUpdateMediaItems,
  onUploadFiles,
  onAutoFit,
  onSplitAtPlayhead,
  onSeek,
  onUpdateTransition,
}) => {
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [isDragOverFiles, setIsDragOverFiles] = useState(false);
  const [transitionPopover, setTransitionPopover] = useState<{
    clipIndex: number;
    left: number;
    top: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Lazily capture crisp thumbnails for uploaded video clips
  useEffect(() => {
    let active = true;
    mediaItems.forEach((item) => {
      if (item.type !== 'video' || !item.url || thumbnails[item.id]) return;
      generateVideoThumbnail(item.url, (item.trimStartSec ?? 0) + 0.2).then((thumb) => {
        if (active && thumb) {
          setThumbnails((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: thumb }));
        }
      });
    });
    return () => {
      active = false;
    };
  }, [mediaItems, thumbnails]);

  // Dismiss transition popover on outside click or Escape
  useEffect(() => {
    if (!transitionPopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTransitionPopover(null);
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-transition-popover="true"]')) {
        setTransitionPopover(null);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [transitionPopover]);

  const clipRanges = useMemo(() => getMediaClipRanges(mediaItems), [mediaItems]);
  const totalStoryboardDuration = useMemo(
    () => mediaItems.reduce((sum, item) => sum + (item.durationSec || 5), 0),
    [mediaItems]
  );

  const canSplitNow = useMemo(() => {
    return clipRanges.some((r) => currentTime > r.startSec + 0.35 && currentTime < r.endSec - 0.35);
  }, [clipRanges, currentTime]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = mediaItems.findIndex((i) => i.id === active.id);
    const newIndex = mediaItems.findIndex((i) => i.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      onUpdateMediaItems(arrayMove(mediaItems, oldIndex, newIndex));
    }
  };

  const handleDropFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOverFiles(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const mediaOnly = Array.from(e.dataTransfer.files).filter(
        (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
      );
      if (mediaOnly.length > 0) {
        onUploadFiles(mediaOnly);
      }
    }
  };

  const openTransitionMenu = (clipIndex: number, btnEl: HTMLButtonElement) => {
    const rect = btnEl.getBoundingClientRect();
    const popoverWidth = 288;
    const popoverHeight = 258;
    const left = Math.max(12, Math.min(window.innerWidth - popoverWidth - 12, rect.left - popoverWidth / 2 + rect.width / 2));
    const top = Math.max(12, rect.top - popoverHeight - 8);
    setTransitionPopover((prev) =>
      prev?.clipIndex === clipIndex ? null : { clipIndex, left, top }
    );
  };

  const activeTransitionClip =
    transitionPopover !== null ? mediaItems[transitionPopover.clipIndex] : null;
  const activeTransitionType = activeTransitionClip?.transitionType ?? globalTransitionType;

  return (
    <section
      aria-label="Visual Storyboard"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDragOverFiles(true);
        }
      }}
      onDragLeave={() => setIsDragOverFiles(false)}
      onDrop={handleDropFiles}
      className={`md-surface-container p-3.5 space-y-3 transition-colors ${
        isDragOverFiles ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/20' : ''
      }`}
    >
      {/* Storyboard Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] flex items-center gap-1.5 m-0">
            <Clapperboard className="w-4 h-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>Storyboard</span>
          </h2>
          <span className="text-xs font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {mediaItems.length} {mediaItems.length === 1 ? 'clip' : 'clips'} · {totalStoryboardDuration.toFixed(1)}s
          </span>
          {audioDuration > 0 && Math.abs(totalStoryboardDuration - audioDuration) > 1.5 && mediaItems.length > 0 && (
            <button
              type="button"
              onClick={onAutoFit}
              className="text-[11px] font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer"
            >
              Match {audioDuration.toFixed(0)}s audio
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (mediaItems.length === 0) return;
              const activeIdx = clipRanges.findIndex(
                (r, i) =>
                  currentTime >= r.startSec &&
                  (i === clipRanges.length - 1 ? currentTime <= r.endSec : currentTime < r.endSec)
              );
              const targetIdx = activeIdx >= 0 ? activeIdx : 0;
              const targetClip = mediaItems[targetIdx];
              const targetRange = clipRanges[targetIdx];
              if (!targetClip) return;
              onSelect({ kind: 'clip', clipId: targetClip.id });
              if (targetRange && (currentTime < targetRange.startSec || currentTime > targetRange.endSec)) {
                onSeek(targetRange.startSec + 0.05);
              }
              requestAnimationFrame(() => {
                document.getElementById('studio-pip-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              });
            }}
            disabled={mediaItems.length === 0}
            title="Pair two scenes together with Picture-in-Picture, Split Screen, Circle Bubble, or Double Exposure"
            className="md-button-outlined !py-1.5 !px-2.5 !text-xs inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <PictureInPicture2 className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <span>PiP / Split</span>
          </button>

          <button
            type="button"
            onClick={onSplitAtPlayhead}
            disabled={!canSplitNow}
            title={canSplitNow ? 'Split clip at current playhead (S)' : 'Move playhead inside a clip to split'}
            className="md-button-outlined !py-1.5 !px-2.5 !text-xs inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Split</span>
          </button>

          <button
            type="button"
            onClick={onAutoFit}
            disabled={mediaItems.length === 0}
            title="Evenly fit all clips to match the audio duration"
            className="md-button-outlined !py-1.5 !px-2.5 !text-xs inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Auto-Fit</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="md-button-filled !py-1.5 !px-3 !text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Clips</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
            className="hidden"
          />
        </div>
      </div>

      {/* Horizontal Visual Strip: [Intro] — [Clips & Transitions] — [+ Add] — [Outro] */}
      <div className="flex items-stretch gap-2 overflow-x-auto pb-1.5 pt-0.5">
        {/* INTRO BOOKEND CARD */}
        <button
          type="button"
          onClick={() => {
            onSelect({ kind: 'intro' });
            onSeek(0.6);
          }}
          aria-pressed={selection.kind === 'intro'}
          className={`w-28 shrink-0 rounded-xl border p-2.5 flex flex-col justify-between text-left transition cursor-pointer ${
            selection.kind === 'intro'
              ? 'border-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-primary)]/35 bg-[var(--md-sys-color-primary-container)]/35'
              : introCard?.enabled
              ? 'border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-high)] hover:border-[var(--md-sys-color-primary)]/70'
              : 'border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:border-[var(--md-sys-color-outline)] hover:bg-[var(--md-sys-color-surface-container-high)]'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-sys-color-primary)]">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>Intro</span>
            </span>
            {introCard?.enabled && (
              <span className="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {introCard.durationSec.toFixed(1)}s
              </span>
            )}
          </div>
          <div className="mt-2">
            {introCard?.enabled ? (
              <p className="text-[11px] font-medium text-[var(--md-sys-color-on-surface)] line-clamp-2 leading-snug m-0">
                {introCard.title || 'Title Card'}
              </p>
            ) : (
              <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-snug m-0">
                + Add title card
              </p>
            )}
          </div>
        </button>

        {/* SORTABLE CLIPS & INLINE TRANSITIONS */}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={mediaItems.map((m) => m.id)} strategy={horizontalListSortingStrategy}>
            {mediaItems.map((item, idx) => {
              const range = clipRanges[idx] || { startSec: 0, endSec: item.durationSec };
              const isPlayingNow =
                currentTime >= range.startSec &&
                (idx === mediaItems.length - 1 ? currentTime <= range.endSec : currentTime < range.endSec);
              const cutTrans = item.transitionType ?? globalTransitionType;
              const cutMeta = TRANSITION_OPTIONS.find((t) => t.id === cutTrans) || TRANSITION_OPTIONS[0];

              return (
                <React.Fragment key={item.id}>
                  <SortableClipCard
                    item={item}
                    index={idx}
                    startSec={range.startSec}
                    endSec={range.endSec}
                    isSelected={selection.kind === 'clip' && selection.clipId === item.id}
                    isPlayingNow={isPlayingNow}
                    thumbnailSrc={item.thumbnailUrl || thumbnails[item.id]}
                    onClick={() => {
                      onSelect({ kind: 'clip', clipId: item.id });
                      onSeek(range.startSec + 0.05);
                    }}
                    onDelete={() => {
                      const next = mediaItems.filter((c) => c.id !== item.id);
                      onUpdateMediaItems(next);
                      if (selection.kind === 'clip' && selection.clipId === item.id) {
                        onSelect({ kind: 'none' });
                      }
                    }}
                  />

                  {/* Inline Transition Button Between Clips */}
                  {idx < mediaItems.length - 1 && (
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        data-transition-popover="true"
                        onClick={(e) => openTransitionMenu(idx, e.currentTarget)}
                        title={`Transition: ${cutMeta.label} — click to change`}
                        aria-label={`Change transition after clip ${idx + 1} (currently ${cutMeta.label})`}
                        className={`w-7 h-7 rounded-full border flex items-center justify-center transition cursor-pointer ${
                          transitionPopover?.clipIndex === idx
                            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-[var(--md-sys-color-primary)]'
                            : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                        }`}
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </SortableContext>
        </DndContext>

        {/* ADD CLIPS DROP TILE */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-28 shrink-0 rounded-xl border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:border-[var(--md-sys-color-primary)]/70 hover:bg-[var(--md-sys-color-surface-container-high)] p-2.5 flex flex-col items-center justify-center gap-1.5 text-center transition cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
          <span className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] leading-tight">
            Drop or Add
          </span>
        </button>

        {/* OUTRO BOOKEND CARD */}
        <button
          type="button"
          onClick={() => {
            onSelect({ kind: 'outro' });
            const targetEnd = Math.max(0, (audioDuration || totalStoryboardDuration || 20) - 1.5);
            onSeek(targetEnd);
          }}
          aria-pressed={selection.kind === 'outro'}
          className={`w-28 shrink-0 rounded-xl border p-2.5 flex flex-col justify-between text-left transition cursor-pointer ${
            selection.kind === 'outro'
              ? 'border-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-primary)]/35 bg-[var(--md-sys-color-primary-container)]/35'
              : outroCard?.enabled
              ? 'border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-high)] hover:border-[var(--md-sys-color-primary)]/70'
              : 'border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:border-[var(--md-sys-color-outline)] hover:bg-[var(--md-sys-color-surface-container-high)]'
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-sys-color-secondary)]">
              <Flag className="w-3 h-3" aria-hidden="true" />
              <span>Outro</span>
            </span>
            {outroCard?.enabled && (
              <span className="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {outroCard.durationSec.toFixed(1)}s
              </span>
            )}
          </div>
          <div className="mt-2">
            {outroCard?.enabled ? (
              <p className="text-[11px] font-medium text-[var(--md-sys-color-on-surface)] line-clamp-2 leading-snug m-0">
                {outroCard.title || 'Outro Card'}
              </p>
            ) : (
              <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] leading-snug m-0">
                + Add outro / CTA
              </p>
            )}
          </div>
        </button>
      </div>

      {/* Viewport-Safe Floating Transition Picker Popover */}
      {transitionPopover !== null && (
        <div
          data-transition-popover="true"
          style={{ left: transitionPopover.left, top: transitionPopover.top }}
          className="fixed z-50 w-72 rounded-xl bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline)] shadow-[var(--md-sys-elevation-4)] p-2.5 space-y-2"
        >
          <div className="px-1 text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            Cut Transition
          </div>
          <div className="grid grid-cols-2 gap-1">
            {TRANSITION_OPTIONS.map((opt) => {
              const isSelected = activeTransitionType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onUpdateTransition(transitionPopover.clipIndex, opt.id, false);
                    setTransitionPopover(null);
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded-lg transition cursor-pointer flex flex-col ${
                    isSelected
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <span className="text-[11px] font-semibold">{opt.label}</span>
                  <span className="text-[9px] opacity-75">{opt.desc}</span>
                </button>
              );
            })}
          </div>
          <div className="pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]">
            <button
              type="button"
              onClick={() => {
                onUpdateTransition(transitionPopover.clipIndex, activeTransitionType, true);
                setTransitionPopover(null);
              }}
              className="w-full text-center py-1 text-[11px] font-medium text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-highest)] rounded-lg cursor-pointer"
            >
              Apply to all cuts
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
