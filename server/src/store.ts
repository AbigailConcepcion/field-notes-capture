import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';

export const TRADES = [
  'Electrical',
  'HVAC',
  'Plumbing',
  'Structural',
  'Civil / Site',
  'Safety / QA',
  'General',
] as const;

export type Trade = typeof TRADES[number];

export interface FieldNote {
  id: string;
  text: string;
  trade: Trade;
  location: string;
  timestamp: string;
  synced: boolean;
}

export function normalizeNote(input: Partial<FieldNote>): FieldNote {
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  const location = typeof input.location === 'string'
    ? input.location.trim()
    : '';

  const trade = TRADES.find((item) => item === input.trade);

  if (!text || text.length > 2000) {
    throw new Error('Note must contain 1–2,000 characters.');
  }

  if (!location || location.length > 160) {
    throw new Error('Location must contain 1–160 characters.');
  }

  if (!trade) {
    throw new Error('Choose a valid trade.');
  }

  const id =
    typeof input.id === 'string' &&
    input.id.trim().length > 0 &&
    input.id.length <= 80
      ? input.id
      : randomUUID();

  const timestamp =
    typeof input.timestamp === 'string' &&
    !Number.isNaN(Date.parse(input.timestamp))
      ? new Date(input.timestamp).toISOString()
      : new Date().toISOString();

  return {
    id,
    text,
    trade,
    location,
    timestamp,
    synced: true,
  };
}

export function createStore(filename = ':memory:') {
  const db = new Database(filename);

  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      text TEXT NOT NULL,
      trade TEXT NOT NULL,
      location TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
      text,
      trade,
      location,
      content='notes',
      content_rowid='rowid'
    );

    CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
      INSERT INTO notes_fts(rowid, text, trade, location)
      VALUES (new.rowid, new.text, new.trade, new.location);
    END;

    CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
      INSERT INTO notes_fts(notes_fts, rowid, text, trade, location)
      VALUES ('delete', old.rowid, old.text, old.trade, old.location);
    END;

    CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
      INSERT INTO notes_fts(notes_fts, rowid, text, trade, location)
      VALUES ('delete', old.rowid, old.text, old.trade, old.location);

      INSERT INTO notes_fts(rowid, text, trade, location)
      VALUES (new.rowid, new.text, new.trade, new.location);
    END;
  `);

  const upsert = db.prepare(`
    INSERT INTO notes (id, text, trade, location, timestamp)
    VALUES (@id, @text, @trade, @location, @timestamp)
    ON CONFLICT(id) DO UPDATE SET
      text = excluded.text,
      trade = excluded.trade,
      location = excluded.location,
      timestamp = excluded.timestamp
  `);

  const byId = db.prepare(`
    SELECT id, text, trade, location, timestamp, 1 AS synced
    FROM notes
    WHERE id = ?
  `);

  const list = db.prepare(`
    SELECT id, text, trade, location, timestamp, 1 AS synced
    FROM notes
    WHERE (? = '' OR trade = ?)
    ORDER BY timestamp DESC, id DESC
    LIMIT ? OFFSET ?
  `);

  const searchFts = db.prepare(`
    SELECT n.id, n.text, n.trade, n.location,
           n.timestamp, 1 AS synced
    FROM notes_fts f
    JOIN notes n ON n.rowid = f.rowid
    WHERE notes_fts MATCH ?
    ORDER BY bm25(notes_fts), n.timestamp DESC
    LIMIT ?
  `);

  const searchLike = db.prepare(`
    SELECT id, text, trade, location, timestamp, 1 AS synced
    FROM notes
    WHERE text LIKE @q
       OR trade LIKE @q
       OR location LIKE @q
    ORDER BY timestamp DESC
    LIMIT @limit
  `);

  const saveManyTransaction = db.transaction(
    (inputs: Partial<FieldNote>[]) => {
      const normalized = inputs.map(normalizeNote);

      for (const note of normalized) {
        upsert.run(note);
      }

      return normalized.map(
        (note) => byId.get(note.id) as FieldNote
      );
    }
  );

  return {
    save(input: Partial<FieldNote>): FieldNote {
      const note = normalizeNote(input);
      upsert.run(note);
      return byId.get(note.id) as FieldNote;
    },

    saveMany(inputs: Partial<FieldNote>[]): FieldNote[] {
      return saveManyTransaction(inputs) as FieldNote[];
    },

    list(limit = 100, offset = 0, trade = ''): FieldNote[] {
      const safeLimit = Math.max(1, Math.min(Math.floor(limit), 200));
      const safeOffset = Math.max(0, Math.floor(offset));

      return list.all(
        trade,
        trade,
        safeLimit,
        safeOffset
      ) as FieldNote[];
    },

    search(query: string, limit = 50): FieldNote[] {
      const q = query.trim();

      if (!q) {
        return this.list(limit);
      }

      const terms = q.match(/[\p{L}\p{N}_-]+/gu) ?? [];

      if (!terms.length) {
        return [];
      }

      const expression = terms
        .map((term) => `"${term.replaceAll('"', '""')}"*`)
        .join(' AND ');

      const safeLimit = Math.max(1, Math.min(limit, 100));

      try {
        return searchFts.all(
          expression,
          safeLimit
        ) as FieldNote[];
      } catch {
        return searchLike.all({
          q: `%${q}%`,
          limit: safeLimit,
        }) as FieldNote[];
      }
    },

    close(): void {
      db.close();
    },
  };
}
