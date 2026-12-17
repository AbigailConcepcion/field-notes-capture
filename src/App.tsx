import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Clock,
  FileText,
  MapPin,
  PlusCircle,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import { FieldNote, SearchResultItem, TradeType } from './types';
import {
  bulkUpsertLocalNotes,
  getAllLocalNotes,
  mergeServerNotes,
  saveLocalNote,
} from './db/offlineStore';

const TRADES: TradeType[] = [
  'Electrical',
  'HVAC',
  'Plumbing',
  'Structural',
  'Civil / Site',
  'Safety / QA',
  'General',
];

function highlightMatch(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded bg-amber-400/30 px-1 text-amber-200 font-semibold"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export default function App() {
  const [notes, setNotes] = useState<FieldNote[]>([]);
  const [text, setText] = useState('');
  const [trade, setTrade] = useState<TradeType>('Electrical');
  const [location, setLocation] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [tradeFilter, setTradeFilter] = useState<string>('All');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const syncInProgress = useRef(false);
  const syncRequested = useRef(false);

  const downloadServerNotes = async () => {
    const batchSize = 200;
    let offset = 0;

    while (navigator.onLine) {
      const response = await fetch(
        `/api/notes?limit=${batchSize}&offset=${offset}`
      );

      if (!response.ok) {
        throw new Error(
          `Download request failed with status ${response.status}`
        );
      }

      const data = (await response.json()) as { notes: FieldNote[] };

      if (
        !Array.isArray(data.notes) ||
        data.notes.length > batchSize
      ) {
        throw new Error('Server returned an invalid notes response.');
      }

      if (data.notes.length > 0) {
        await mergeServerNotes(data.notes);
      }

      offset += data.notes.length;

      if (data.notes.length < batchSize) {
        break;
      }
    }

    if (!navigator.onLine) {
      throw new Error('Connection lost during server download.');
    }
  };

  const syncWithServer = async () => {
    if (!navigator.onLine) {
      return;
    }

    if (syncInProgress.current) {
      syncRequested.current = true;
      return;
    }

    syncInProgress.current = true;
    setIsSyncing(true);

    try {
      do {
        syncRequested.current = false;

        await downloadServerNotes();

        const local = await getAllLocalNotes();
        const pendingNotes = local.filter((note) => !note.synced);
        const batchSize = 200;

        for (
          let index = 0;
          index < pendingNotes.length;
          index += batchSize
        ) {
          const batch = pendingNotes.slice(index, index + batchSize);

          const response = await fetch('/api/notes/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notes: batch }),
          });

          if (!response.ok) {
            throw new Error(
              `Sync request failed with status ${response.status}`
            );
          }

          const data = (await response.json()) as { notes: FieldNote[] };

          if (
            !Array.isArray(data.notes) ||
            data.notes.length !== batch.length
          ) {
            throw new Error('Server returned an incomplete sync response.');
          }

          await bulkUpsertLocalNotes(data.notes);
        }
      } while (syncRequested.current && navigator.onLine);

      const refreshedNotes = await getAllLocalNotes();
      setNotes(refreshedNotes);
      setStatusMessage('All field notes synced with server.');
    } catch {
      syncRequested.current = false;

      const refreshedNotes = await getAllLocalNotes().catch(() => null);

      if (refreshedNotes) {
        setNotes(refreshedNotes);
      }

      setStatusMessage(
        'Sync incomplete — local notes are preserved. Will retry when online.'
      );
    } finally {
      syncInProgress.current = false;
      setIsSyncing(false);

      if (syncRequested.current && navigator.onLine) {
        syncRequested.current = false;
        void syncWithServer();
      }
    }
  };

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const local = await getAllLocalNotes();
        if (!active) return;
        setNotes(local);
        if (navigator.onLine) {
          await syncWithServer();
        } else {
          setStatusMessage('Offline mode active — notes safely stored on device.');
        }
      } catch {
        if (active) {
          setStatusMessage('Unable to access IndexedDB in this browser context.');
        }
      }
    };

    void init();

    const handleOnline = () => {
      setIsOnline(true);
      void syncWithServer();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setStatusMessage('You are offline. New notes will queue locally.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !location.trim()) return;

    const newNote: FieldNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: text.trim(),
      trade,
      location: location.trim(),
      timestamp: new Date().toISOString(),
      synced: false,
    };

    await saveLocalNote(newNote);
    const updated = [newNote, ...notes];
    setNotes(updated);
    setText('');
    setLocation('');

    if (navigator.onLine) {
      await syncWithServer();
    } else {
      setStatusMessage('Saved offline to IndexedDB. Will auto-sync when online.');
    }
  };

  const searchResults: SearchResultItem[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((note) => {
        if (tradeFilter !== 'All' && note.trade !== tradeFilter) return false;
        if (!q) return true;
        return (
          note.text.toLowerCase().includes(q) ||
          note.trade.toLowerCase().includes(q) ||
          note.location.toLowerCase().includes(q)
        );
      })
      .map((note) => {
        const matchedFields: Array<'text' | 'trade' | 'location'> = [];
        if (q) {
          if (note.text.toLowerCase().includes(q)) matchedFields.push('text');
          if (note.trade.toLowerCase().includes(q)) matchedFields.push('trade');
          if (note.location.toLowerCase().includes(q)) matchedFields.push('location');
        }
        return { note, matchedFields };
      });
  }, [notes, searchQuery, tradeFilter]);

  const unsyncedCount = useMemo(
    () => notes.filter((n) => !n.synced).length,
    [notes]
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-400" />
              Field Notes Capture
            </h1>
            <p className="text-xs text-slate-400">
              Offline-tolerant crew field log & source-verified search
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                isOnline
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              }`}
            >
              {isOnline ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Online
                </>
              ) : (
                <>
                  <CloudOff className="w-3.5 h-3.5" />
                  Offline Mode
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => void syncWithServer()}
              disabled={!isOnline || isSyncing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-slate-200 border border-slate-700 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {unsyncedCount > 0 ? `Sync (${unsyncedCount})` : 'Synced'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-lg">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 mb-4 flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-amber-400" />
              Log Field Note
            </h2>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Trade
                </label>
                <select
                  value={trade}
                  onChange={(e) => setTrade(e.target.value as TradeType)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                >
                  {TRADES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Location / Zone
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Building B - Level 2 East Corridor"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Field Observation / Note
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Describe work completed, blockers, material checks, or inspection details..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold py-2.5 text-sm transition cursor-pointer"
              >
                Save Field Note
              </button>
            </form>

            {statusMessage && (
              <p className="mt-3 text-xs text-slate-400 border-t border-slate-800 pt-2.5">
                {statusMessage}
              </p>
            )}
          </div>
        </section>

        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-lg space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Search notes by keyword, trade, or location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {['All', ...TRADES].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTradeFilter(item)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    tradeFilter === item
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>
              Showing <strong className="text-slate-200">{searchResults.length}</strong>{' '}
              {searchResults.length === 1 ? 'source note' : 'source notes'}
            </span>
            {searchQuery.trim() && (
              <span>Matching query: &ldquo;{searchQuery.trim()}&rdquo;</span>
            )}
          </div>

          <div className="space-y-3">
            {searchResults.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
                No matching field notes found. Try clearing your filter or logging a new note.
              </div>
            ) : (
              searchResults.map(({ note, matchedFields }) => (
                <article
                  key={note.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5 hover:border-slate-700 transition"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-xs font-medium text-amber-300">
                        <Wrench className="w-3 h-3" />
                        {highlightMatch(note.trade, searchQuery)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {highlightMatch(note.location, searchQuery)}
                      </span>
                    </div>

                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full ${
                        note.synced
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {note.synced ? 'Synced' : 'Pending Sync'}
                    </span>
                  </div>

                  <div className="rounded-lg bg-slate-950/90 border border-slate-800/80 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                      Source Note ({note.id})
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                      {highlightMatch(note.text, searchQuery)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(note.timestamp).toLocaleString()}
                    </span>

                    {matchedFields.length > 0 && (
                      <span className="text-[11px] text-amber-300/90">
                        Matched in: {matchedFields.join(', ')}
                      </span>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
