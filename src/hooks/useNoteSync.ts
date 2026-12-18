import { useCallback, useEffect, useRef, useState } from 'react';
import type { FieldNote, TradeType } from '../types';
import {
  bulkUpsertLocalNotes,
  getAllLocalNotes,
  mergeServerNotes,
  saveLocalNote,
} from '../db/offlineStore';
import { createNoteId } from '../lib/id';

export type SyncPhase = 'idle' | 'syncing' | 'error';

const BATCH_SIZE = 200;
const LAST_SYNC_KEY = 'fieldnotes:lastSyncedAt';
const RETRY_DELAYS_MS = [10_000, 30_000, 60_000, 120_000, 300_000];

function readLastSync(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

async function downloadServerNotes(): Promise<void> {
  let offset = 0;

  while (navigator.onLine) {
    const response = await fetch(`/api/notes?limit=${BATCH_SIZE}&offset=${offset}`);
    if (!response.ok) {
      throw new Error(`Download request failed with status ${response.status}`);
    }

    const data = (await response.json()) as { notes: FieldNote[] };
    if (!Array.isArray(data.notes) || data.notes.length > BATCH_SIZE) {
      throw new Error('Server returned an invalid notes response.');
    }

    if (data.notes.length > 0) {
      await mergeServerNotes(data.notes.map((note) => ({ ...note, synced: true })));
    }

    offset += data.notes.length;
    if (data.notes.length < BATCH_SIZE) return;
  }

  throw new Error('Connection lost during server download.');
}

async function uploadPendingNotes(): Promise<void> {
  const pending = (await getAllLocalNotes()).filter((note) => !note.synced);

  for (let index = 0; index < pending.length; index += BATCH_SIZE) {
    const batch = pending.slice(index, index + BATCH_SIZE);
    const response = await fetch('/api/notes/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: batch }),
    });

    if (!response.ok) {
      throw new Error(`Sync request failed with status ${response.status}`);
    }

    const data = (await response.json()) as { notes: FieldNote[] };
    if (!Array.isArray(data.notes) || data.notes.length !== batch.length) {
      throw new Error('Server returned an incomplete sync response.');
    }

    await bulkUpsertLocalNotes(data.notes.map((note) => ({ ...note, synced: true })));
  }
}

export interface NewNoteInput {
  text: string;
  trade: TradeType;
  location: string;
}

export function useNoteSync() {
  const [notes, setNotes] = useState<FieldNote[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [phase, setPhase] = useState<SyncPhase>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(readLastSync);

  const inProgress = useRef(false);
  const requested = useRef(false);
  const failures = useRef(0);

  const refresh = useCallback(async () => {
    const local = await getAllLocalNotes();
    setNotes(local);
    return local;
  }, []);

  /**
   * Pulls server notes, then pushes anything still pending. Returns true when
   * the device is fully in sync, false on failure, and null if it was skipped
   * or queued behind a sync that is already running.
   */
  const sync = useCallback(async (): Promise<boolean | null> => {
    if (!navigator.onLine) return null;

    if (inProgress.current) {
      requested.current = true;
      return null;
    }

    inProgress.current = true;
    setPhase('syncing');

    try {
      do {
        requested.current = false;
        await downloadServerNotes();
        await uploadPendingNotes();
      } while (requested.current && navigator.onLine);

      await refresh();
      const now = new Date().toISOString();
      try {
        localStorage.setItem(LAST_SYNC_KEY, now);
      } catch {
        // Non-critical.
      }
      failures.current = 0;
      setLastSyncedAt(now);
      setPhase('idle');
      return true;
    } catch {
      requested.current = false;
      failures.current += 1;
      await refresh().catch(() => undefined);
      setPhase('error');
      return false;
    } finally {
      inProgress.current = false;
    }
  }, [refresh]);

  const addNote = useCallback(
    async (input: NewNoteInput): Promise<FieldNote> => {
      const note: FieldNote = {
        id: createNoteId(),
        text: input.text.trim(),
        trade: input.trade,
        location: input.location.trim(),
        timestamp: new Date().toISOString(),
        synced: false,
      };

      await saveLocalNote(note);
      setNotes((prev) => [note, ...prev.filter((item) => item.id !== note.id)]);

      if (navigator.onLine) void sync();
      return note;
    },
    [sync],
  );

  // Initial load from IndexedDB, then a first sync.
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const local = await getAllLocalNotes();
        if (!active) return;
        setNotes(local);
      } catch {
        if (active) setStorageError(true);
      } finally {
        if (active) setLoaded(true);
      }
      if (active && navigator.onLine) void sync();
    })();

    return () => {
      active = false;
    };
  }, [sync]);

  // Connectivity + returning to the app both trigger a sync.
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      failures.current = 0;
      void sync();
    };
    const handleOffline = () => setIsOnline(false);
    const handleVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void sync();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [sync]);

  // Back off and retry while the server is unreachable.
  useEffect(() => {
    if (phase !== 'error' || !isOnline) return;
    const delay = RETRY_DELAYS_MS[Math.min(failures.current - 1, RETRY_DELAYS_MS.length - 1)];
    const timer = window.setTimeout(() => void sync(), delay);
    return () => window.clearTimeout(timer);
  }, [phase, isOnline, sync]);

  const pendingCount = notes.reduce((count, note) => count + (note.synced ? 0 : 1), 0);

  return {
    notes,
    loaded,
    storageError,
    isOnline,
    phase,
    lastSyncedAt,
    pendingCount,
    sync,
    addNote,
  };
}
