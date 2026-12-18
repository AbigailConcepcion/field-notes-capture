import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, TriangleAlert } from 'lucide-react';
import { TRADES, type FieldNote, type SearchResultItem } from './types';
import { useNoteSync } from './hooks/useNoteSync';
import { usePersistentState } from './hooks/usePersistentState';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useTheme } from './hooks/useTheme';
import { useNow } from './hooks/useNow';
import { useToasts } from './hooks/useToasts';
import { buildHighlightRegex, matchNote, searchTerms } from './lib/search';
import { dayKey, formatFull, pluralize } from './lib/format';
import { downloadCsv } from './lib/csv';
import { copyText } from './lib/clipboard';
import { TopBar } from './components/TopBar';
import { Overview } from './components/Overview';
import { Composer, type Draft } from './components/Composer';
import { ComposerSheet } from './components/ComposerSheet';
import { Toolbar, type SortOrder, type StatusFilter, type TradeFilter } from './components/Toolbar';
import { NoteList, NoteListSkeleton } from './components/NoteList';
import { EmptyState } from './components/EmptyState';
import { Toasts } from './components/Toasts';

const PAGE_SIZE = 50;
const EMPTY_DRAFT: Draft = { text: '', trade: 'General', location: '' };

export default function App() {
  const { notes, loaded, storageError, isOnline, phase, lastSyncedAt, pendingCount, sync, addNote } =
    useNoteSync();
  const { theme, toggle: toggleTheme } = useTheme();
  const { toasts, push, dismiss } = useToasts();
  const now = useNow();
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const [storedDraft, setDraft] = usePersistentState<Draft>('fieldnotes:draft', EMPTY_DRAFT);
  const draft = TRADES.includes(storedDraft.trade) ? storedDraft : { ...storedDraft, trade: 'General' as const };

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [tradeFilter, setTradeFilter] = useState<TradeFilter>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortOrder>('newest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const composerTextRef = useRef<HTMLTextAreaElement>(null);

  // ---------- Derived data ----------

  const terms = useMemo(() => searchTerms(deferredQuery), [deferredQuery]);
  const highlightRegex = useMemo(() => buildHighlightRegex(terms), [terms]);

  const { results, tradeCounts, facetTotal } = useMemo(() => {
    const base: SearchResultItem[] = [];
    for (const note of notes) {
      if (statusFilter === 'pending' && note.synced) continue;
      const matchedFields = matchNote(note, terms);
      if (matchedFields) base.push({ note, matchedFields });
    }

    const counts: Record<string, number> = {};
    for (const { note } of base) counts[note.trade] = (counts[note.trade] ?? 0) + 1;

    const filtered = tradeFilter === 'All' ? base : base.filter(({ note }) => note.trade === tradeFilter);
    const direction = sort === 'newest' ? -1 : 1;
    filtered.sort(
      (a, b) => direction * (Date.parse(a.note.timestamp) - Date.parse(b.note.timestamp)),
    );

    return { results: filtered, tradeCounts: counts, facetTotal: base.length };
  }, [notes, terms, statusFilter, tradeFilter, sort]);

  const stats = useMemo(() => {
    const today = dayKey(new Date(now));
    const locations = new Set(notes.map((note) => note.location.trim().toLowerCase()));
    return {
      total: notes.length,
      today: notes.filter((note) => dayKey(note.timestamp) === today).length,
      locations: locations.size,
    };
  }, [notes, now]);

  const recentLocations = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const newestFirst = [...notes].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    for (const note of newestFirst) {
      const key = note.location.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push(note.location.trim());
      if (list.length >= 12) break;
    }
    return list;
  }, [notes]);

  const filtersActive = Boolean(terms.length) || tradeFilter !== 'All' || statusFilter !== 'all';
  const visibleResults = results.slice(0, visibleCount);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredQuery, tradeFilter, statusFilter, sort]);

  // Fall back to "all" once nothing is pending any more.
  useEffect(() => {
    if (statusFilter === 'pending' && pendingCount === 0) setStatusFilter('all');
  }, [statusFilter, pendingCount]);

  useEffect(() => {
    if (!isDesktop) return;
    setSheetOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    if (!freshId) return;
    const timer = window.setTimeout(() => setFreshId(null), 2400);
    return () => window.clearTimeout(timer);
  }, [freshId]);

  // ---------- Actions ----------

  const clearFilters = useCallback(() => {
    setQuery('');
    setTradeFilter('All');
    setStatusFilter('all');
  }, []);

  const openComposer = useCallback(() => {
    if (isDesktop) {
      const textarea = composerTextRef.current;
      textarea?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      textarea?.focus({ preventScroll: true });
    } else {
      setSheetOpen(true);
    }
  }, [isDesktop]);

  const handleSave = useCallback(
    async (input: Draft) => {
      try {
        const note = await addNote(input);
        setDraft({ text: '', location: '', trade: input.trade });
        setSheetOpen(false);
        setFreshId(note.id);

        const hidden =
          (tradeFilter !== 'All' && tradeFilter !== note.trade) || matchNote(note, terms) === null;

        push({
          // Offline, this message supersedes the "you're offline" toast.
          key: hidden || navigator.onLine ? 'save' : 'connectivity',
          tone: 'success',
          message: hidden
            ? 'Note saved. It’s hidden by your current filters.'
            : navigator.onLine
              ? 'Note saved.'
              : 'Saved on this device. It will sync when you’re back online.',
          action: hidden ? { label: 'Show all', onClick: clearFilters } : undefined,
        });
        return true;
      } catch {
        push({
          tone: 'error',
          key: 'save',
          message: 'Couldn’t save on this device. Check available storage and try again.',
        });
        return false;
      }
    },
    [addNote, setDraft, push, tradeFilter, terms, clearFilters],
  );

  const handleSync = useCallback(async () => {
    const result = await sync();
    if (result === true) {
      push({ key: 'sync', tone: 'success', message: 'Everything is up to date.' });
    } else if (result === false) {
      push({
        key: 'sync',
        tone: 'error',
        message: 'Couldn’t reach the server. Your notes are safe on this device.',
        action: { label: 'Retry', onClick: () => void sync() },
      });
    }
  }, [sync, push]);

  const handleCopy = useCallback(
    async (note: FieldNote) => {
      const ok = await copyText(
        `${note.text}\n\n${note.trade} · ${note.location} · ${formatFull(note.timestamp)}`,
      );
      push(
        ok
          ? { key: 'copy', tone: 'success', message: 'Note copied to clipboard.' }
          : { key: 'copy', tone: 'error', message: 'Couldn’t copy. Select the text and copy it manually.' },
      );
    },
    [push],
  );

  const handleExport = useCallback(() => {
    if (!results.length) return;
    downloadCsv(results.map(({ note }) => note));
    push({ key: 'export', tone: 'success', message: `Exported ${pluralize(results.length, 'note')} as CSV.` });
  }, [results, push]);

  // ---------- Connectivity toasts ----------

  const pendingRef = useRef(pendingCount);
  pendingRef.current = pendingCount;
  const prevOnline = useRef(isOnline);

  useEffect(() => {
    if (prevOnline.current === isOnline) return;
    prevOnline.current = isOnline;
    const pending = pendingRef.current;
    push(
      isOnline
        ? {
            key: 'connectivity',
            tone: 'success',
            message: pending ? `Back online. Syncing ${pluralize(pending, 'note')}…` : 'Back online.',
          }
        : {
            key: 'connectivity',
            tone: 'warning',
            message: 'You’re offline. New notes will be kept on this device.',
          },
    );
  }, [isOnline, push]);

  // ---------- Keyboard shortcuts ----------

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }

      const target = event.target as HTMLElement | null;
      const typing = target?.closest('input, textarea, select, [contenteditable="true"]');
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('dialog[open]')) return;

      if (event.key === '/') {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        openComposer();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openComposer]);

  // ---------- Render ----------

  const composer = (variant: 'inline' | 'sheet') => (
    <Composer
      variant={variant}
      draft={draft}
      onDraftChange={setDraft}
      recentLocations={recentLocations}
      isOnline={isOnline}
      onSubmit={handleSave}
      onClose={variant === 'sheet' ? () => setSheetOpen(false) : undefined}
      textareaRef={variant === 'inline' ? composerTextRef : undefined}
    />
  );

  const summaryParts: string[] = [];
  if (terms.length) summaryParts.push(`matching “${deferredQuery.trim()}”`);
  if (tradeFilter !== 'All') summaryParts.push(`in ${tradeFilter}`);
  if (statusFilter === 'pending') summaryParts.push('waiting to sync');

  return (
    <div className="app">
      <a className="skip-link" href="#notes">
        Skip to notes
      </a>

      <TopBar
        isOnline={isOnline}
        phase={phase}
        pendingCount={pendingCount}
        lastSyncedAt={lastSyncedAt}
        now={now}
        theme={theme}
        onSync={() => void handleSync()}
        onToggleTheme={toggleTheme}
      />

      <Overview
        total={stats.total}
        today={stats.today}
        pending={pendingCount}
        locations={stats.locations}
        now={now}
      />

      <main className="container layout">
        {isDesktop && (
          <aside className="capture-col" aria-label="Capture a note">
            <div className="card capture-card">{composer('inline')}</div>
          </aside>
        )}

        <section className="log-col" id="notes" aria-labelledby="log-title" tabIndex={-1}>
          <div className="log-head">
            <div>
              <p className="eyebrow eyebrow-dark">
                <span className="eyebrow-line" aria-hidden />
                The site log
              </p>
              <h2 id="log-title">
                Field notes <span className="count">{String(notes.length).padStart(2, '0')}</span>
              </h2>
            </div>
          </div>

          <Toolbar
            query={query}
            onQueryChange={setQuery}
            searchRef={searchRef}
            tradeFilter={tradeFilter}
            onTradeFilterChange={setTradeFilter}
            tradeCounts={tradeCounts}
            facetTotal={facetTotal}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            pendingCount={pendingCount}
            sort={sort}
            onSortChange={setSort}
            onExport={handleExport}
            exportCount={results.length}
            compact={!isDesktop}
          />

          {storageError && (
            <div className="banner banner-error" role="alert">
              <TriangleAlert size={17} aria-hidden />
              <p>
                This browser is blocking on-device storage (private browsing can do this), so notes
                can’t be kept offline here. Try a regular browser window.
              </p>
            </div>
          )}

          {loaded && notes.length > 0 && (
            <div className="results-summary">
              <span>
                {filtersActive ? (
                  <>
                    <strong>{results.length.toLocaleString()}</strong> of{' '}
                    {pluralize(notes.length, 'note')} {summaryParts.join(' ')}
                  </>
                ) : (
                  <>
                    <strong>{notes.length.toLocaleString()}</strong>{' '}
                    {notes.length === 1 ? 'note' : 'notes'},{' '}
                    {sort === 'newest' ? 'newest first' : 'oldest first'}
                  </>
                )}
              </span>
              {filtersActive && (
                <button type="button" className="link-button" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          )}

          {!loaded ? (
            <NoteListSkeleton />
          ) : notes.length === 0 ? (
            <EmptyState kind="first-run" onPrimary={openComposer} />
          ) : results.length === 0 ? (
            <EmptyState
              kind="no-results"
              onPrimary={clearFilters}
              description={`Nothing ${summaryParts.join(' ')}. Try another term or trade.`}
            />
          ) : (
            <>
              <NoteList
                results={visibleResults}
                regex={highlightRegex}
                now={now}
                freshId={freshId}
                onCopy={handleCopy}
              />
              {results.length > visibleCount && (
                <div className="load-more">
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  >
                    Show {Math.min(PAGE_SIZE, results.length - visibleCount)} more
                  </button>
                  <span>
                    Showing {visibleCount.toLocaleString()} of {results.length.toLocaleString()}
                  </span>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <footer className="page-footer">
        <div className="container page-footer-inner">
          <span>Fieldnotes · Less guesswork. Better handovers.</span>
          <span className="shortcut-hints" aria-hidden>
            <kbd>/</kbd> search <kbd>N</kbd> new note <kbd>Esc</kbd> close
          </span>
        </div>
      </footer>

      {!isDesktop && (
        <>
          <button type="button" className="fab" onClick={openComposer}>
            <Plus size={20} aria-hidden />
            New note
          </button>
          <ComposerSheet open={sheetOpen} onClose={() => setSheetOpen(false)}>
            {composer('sheet')}
          </ComposerSheet>
        </>
      )}

      <Toasts toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
