import { useMemo } from 'react';
import type { FieldNote, SearchResultItem } from '../types';
import { dayKey, formatDayLabel, pluralize } from '../lib/format';
import { NoteCard } from './NoteCard';

interface NoteListProps {
  results: SearchResultItem[];
  regex: RegExp | null;
  now: number;
  freshId: string | null;
  onCopy: (note: FieldNote) => unknown;
}

export function NoteList({ results, regex, now, freshId, onCopy }: NoteListProps) {
  const groups = useMemo(() => {
    const byDay: Array<{ key: string; items: SearchResultItem[] }> = [];
    for (const item of results) {
      const key = dayKey(item.note.timestamp);
      const last = byDay[byDay.length - 1];
      if (last && last.key === key) last.items.push(item);
      else byDay.push({ key, items: [item] });
    }
    return byDay;
  }, [results]);

  const today = new Date(now);

  return (
    <div className="note-groups">
      {groups.map((group) => (
        <section key={group.key} className="day-group" aria-labelledby={`day-${group.key}`}>
          <h3 className="day-label" id={`day-${group.key}`}>
            <span>{formatDayLabel(group.key, today)}</span>
            <span className="day-count">{pluralize(group.items.length, 'note')}</span>
          </h3>
          <ol className="note-list">
            {group.items.map(({ note, matchedFields }) => (
              <li key={note.id}>
                <NoteCard
                  note={note}
                  regex={regex}
                  matchedFields={matchedFields}
                  isFresh={note.id === freshId}
                  onCopy={onCopy}
                />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

export function NoteListSkeleton() {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Loading notes">
      {[0, 1, 2].map((i) => (
        <div key={i} className="note skeleton">
          <div className="skeleton-line w-30" />
          <div className="skeleton-line w-90" />
          <div className="skeleton-line w-70" />
        </div>
      ))}
    </div>
  );
}
