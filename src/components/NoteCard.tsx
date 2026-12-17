import { memo, useLayoutEffect, useRef, useState } from 'react';
import { Check, CloudOff, Copy, MapPin } from 'lucide-react';
import type { FieldNote } from '../types';
import { formatFull, formatTime, tradeSlug } from '../lib/format';
import type { MatchField } from '../lib/search';
import { Highlight } from './Highlight';

interface NoteCardProps {
  note: FieldNote;
  regex: RegExp | null;
  matchedFields: MatchField[];
  isFresh: boolean;
  onCopy: (note: FieldNote) => unknown;
}

export const NoteCard = memo(function NoteCard({
  note,
  regex,
  matchedFields,
  isFresh,
  onCopy,
}: NoteCardProps) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  // While searching, show the full text so every match is visible.
  const clamped = !expanded && !regex;

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || !clamped) return;

    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [note.text, clamped]);

  const showToggle = !regex && (overflows || expanded);
  const matchedOnlyInMeta = Boolean(regex) && matchedFields.length > 0 && !matchedFields.includes('text');
  const showFoot = !note.synced || showToggle || matchedOnlyInMeta;

  return (
    <article className={`note${isFresh ? ' is-fresh' : ''}`} data-trade={tradeSlug(note.trade)}>
      <header className="note-head">
        <span className="trade-tag">
          <i className="trade-dot" aria-hidden />
          <Highlight text={note.trade} regex={regex} />
        </span>

        <span className="note-location">
          <MapPin size={13} aria-hidden />
          <span>
            <Highlight text={note.location} regex={regex} />
          </span>
        </span>

        <div className="note-meta">
          <time dateTime={note.timestamp} title={formatFull(note.timestamp)}>
            {formatTime(note.timestamp)}
          </time>
          {note.synced ? (
            <span className="sync-tick" title="Synced to the server">
              <Check size={14} aria-hidden />
              <span className="sr-only">Synced</span>
            </span>
          ) : (
            <span className="sync-tick is-pending" title="Waiting to sync">
              <CloudOff size={14} aria-hidden />
              <span className="sr-only">Waiting to sync</span>
            </span>
          )}
          <button
            type="button"
            className="icon-button icon-button-sm"
            onClick={() => onCopy(note)}
            aria-label="Copy note"
            title="Copy note"
          >
            <Copy size={14} aria-hidden />
          </button>
        </div>
      </header>

      <p ref={textRef} className={`note-text${clamped ? ' is-clamped' : ''}`}>
        <Highlight text={note.text} regex={regex} />
      </p>

      {showFoot && (
        <footer className="note-foot">
          {!note.synced && (
            <span className="pending-badge">
              <CloudOff size={13} aria-hidden />
              Saved on this device · waiting to sync
            </span>
          )}
          {matchedOnlyInMeta && (
            <span className="match-hint">Matched {matchedFields.join(' & ')}</span>
          )}
          {showToggle && (
            <button
              type="button"
              className="link-button note-toggle"
              onClick={() => setExpanded((value) => !value)}
              aria-expanded={expanded}
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}
        </footer>
      )}
    </article>
  );
});
