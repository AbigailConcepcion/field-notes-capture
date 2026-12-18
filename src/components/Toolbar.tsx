import type { Ref } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, CloudOff, Download, Search, X } from 'lucide-react';
import { TRADES, type TradeType } from '../types';
import { tradeSlug } from '../lib/format';

export type TradeFilter = 'All' | TradeType;
export type StatusFilter = 'all' | 'pending';
export type SortOrder = 'newest' | 'oldest';

interface ToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  searchRef: Ref<HTMLInputElement>;
  tradeFilter: TradeFilter;
  onTradeFilterChange: (value: TradeFilter) => void;
  tradeCounts: Record<string, number>;
  facetTotal: number;
  statusFilter: StatusFilter;
  onStatusFilterChange: (value: StatusFilter) => void;
  pendingCount: number;
  sort: SortOrder;
  onSortChange: (value: SortOrder) => void;
  onExport: () => void;
  exportCount: number;
  compact: boolean;
}

export function Toolbar({
  query,
  onQueryChange,
  searchRef,
  tradeFilter,
  onTradeFilterChange,
  tradeCounts,
  facetTotal,
  statusFilter,
  onStatusFilterChange,
  pendingCount,
  sort,
  onSortChange,
  onExport,
  exportCount,
  compact,
}: ToolbarProps) {
  const showPendingChip = pendingCount > 0 || statusFilter === 'pending';

  return (
    <div className="toolbar">
      <div className="toolbar-row">
        <div className="search-box">
          <Search size={17} aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                if (query) onQueryChange('');
                else event.currentTarget.blur();
              }
            }}
            placeholder={compact ? 'Search notes…' : 'Search notes, trades, locations…'}
            aria-label="Search field notes"
            enterKeyHint="search"
          />
          {query ? (
            <button
              type="button"
              className="input-clear"
              onClick={() => onQueryChange('')}
              aria-label="Clear search"
            >
              <X size={15} aria-hidden />
            </button>
          ) : (
            <kbd className="search-kbd" aria-hidden>
              /
            </kbd>
          )}
        </div>

        <button
          type="button"
          className="tool-button"
          onClick={() => onSortChange(sort === 'newest' ? 'oldest' : 'newest')}
          aria-label={sort === 'newest' ? 'Sorted newest first. Switch to oldest first' : 'Sorted oldest first. Switch to newest first'}
          title={sort === 'newest' ? 'Newest first' : 'Oldest first'}
        >
          {sort === 'newest' ? (
            <ArrowDownWideNarrow size={17} aria-hidden />
          ) : (
            <ArrowUpNarrowWide size={17} aria-hidden />
          )}
          <span className="tool-label">{sort === 'newest' ? 'Newest' : 'Oldest'}</span>
        </button>

        <button
          type="button"
          className="tool-button"
          onClick={onExport}
          disabled={exportCount === 0}
          title={exportCount ? `Export ${exportCount} notes as CSV` : 'Nothing to export'}
          aria-label={`Export ${exportCount} notes as CSV`}
        >
          <Download size={17} aria-hidden />
          <span className="tool-label">Export</span>
        </button>
      </div>

      <div className="chip-row" role="group" aria-label="Filter by trade">
        <button
          type="button"
          className="chip"
          aria-pressed={tradeFilter === 'All'}
          onClick={() => onTradeFilterChange('All')}
        >
          All <span className="chip-count">{facetTotal}</span>
        </button>
        {TRADES.map((trade) => {
          const count = tradeCounts[trade] ?? 0;
          return (
            <button
              key={trade}
              type="button"
              className={`chip${count === 0 ? ' is-empty' : ''}`}
              data-trade={tradeSlug(trade)}
              aria-pressed={tradeFilter === trade}
              onClick={() => onTradeFilterChange(tradeFilter === trade ? 'All' : trade)}
            >
              <i className="trade-dot" aria-hidden />
              {trade} <span className="chip-count">{count}</span>
            </button>
          );
        })}
        {showPendingChip && (
          <>
            <span className="chip-divider" aria-hidden />
            <button
              type="button"
              className="chip chip-pending"
              aria-pressed={statusFilter === 'pending'}
              onClick={() => onStatusFilterChange(statusFilter === 'pending' ? 'all' : 'pending')}
            >
              <CloudOff size={13} aria-hidden />
              Waiting to sync <span className="chip-count">{pendingCount}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
