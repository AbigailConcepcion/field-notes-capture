import type { FieldNote, SearchResultItem } from '../types';

export type MatchField = SearchResultItem['matchedFields'][number];

/** Splits a query into lowercase terms. Every term must match somewhere in a note. */
export function searchTerms(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean);
}

export function matchNote(note: FieldNote, terms: string[]): MatchField[] | null {
  if (terms.length === 0) return [];

  const fields: Record<MatchField, string> = {
    text: note.text.toLowerCase(),
    trade: note.trade.toLowerCase(),
    location: note.location.toLowerCase(),
  };

  const matched = new Set<MatchField>();

  for (const term of terms) {
    let found = false;
    for (const key of Object.keys(fields) as MatchField[]) {
      if (fields[key].includes(term)) {
        matched.add(key);
        found = true;
      }
    }
    if (!found) return null;
  }

  return [...matched];
}

export function buildHighlightRegex(terms: string[]): RegExp | null {
  if (terms.length === 0) return null;
  const escaped = [...new Set(terms)]
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(${escaped.join('|')})`, 'gi');
}
