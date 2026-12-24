import { useCallback, useRef, useState } from 'react';

/**
 * Lightweight snapshot-based Undo/Redo stack so creators can experiment fearlessly (Cmd/Ctrl+Z).
 */
export function useStudioHistory<T>(maxEntries: number = 30) {
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);
  const [counts, setCounts] = useState({ past: 0, future: 0 });

  const syncCounts = useCallback(() => {
    setCounts({ past: pastRef.current.length, future: futureRef.current.length });
  }, []);

  const pushSnapshot = useCallback(
    (snapshot: T) => {
      pastRef.current = [...pastRef.current.slice(-(maxEntries - 1)), snapshot];
      futureRef.current = [];
      syncCounts();
    },
    [maxEntries, syncCounts]
  );

  const undo = useCallback(
    (currentState: T): T | null => {
      if (pastRef.current.length === 0) return null;
      const previous = pastRef.current[pastRef.current.length - 1];
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [currentState, ...futureRef.current.slice(0, maxEntries - 1)];
      syncCounts();
      return previous;
    },
    [maxEntries, syncCounts]
  );

  const redo = useCallback(
    (currentState: T): T | null => {
      if (futureRef.current.length === 0) return null;
      const next = futureRef.current[0];
      futureRef.current = futureRef.current.slice(1);
      pastRef.current = [...pastRef.current.slice(-(maxEntries - 1)), currentState];
      syncCounts();
      return next;
    },
    [maxEntries, syncCounts]
  );

  return {
    canUndo: counts.past > 0,
    canRedo: counts.future > 0,
    pushSnapshot,
    undo,
    redo,
  };
}
