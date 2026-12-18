import type { FieldNote } from '../types';
import { dayKey, formatFull } from './format';

function escapeCell(value: string): string {
  // Neutralise spreadsheet formula injection, then quote per RFC 4180.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function notesToCsv(notes: FieldNote[]): string {
  const header = ['Date & time', 'Trade', 'Location', 'Note', 'Sync status', 'ID', 'Timestamp (UTC)'];
  const rows = notes.map((note) => [
    formatFull(note.timestamp),
    note.trade,
    note.location,
    note.text,
    note.synced ? 'Synced' : 'Waiting to sync',
    note.id,
    note.timestamp,
  ]);

  return [header, ...rows]
    .map((row) => row.map((cell) => escapeCell(String(cell))).join(','))
    .join('\r\n');
}

export function downloadCsv(notes: FieldNote[]): void {
  // BOM so Excel opens the file as UTF-8.
  const blob = new Blob(['\uFEFF', notesToCsv(notes)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `fieldnotes-${dayKey(new Date())}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
