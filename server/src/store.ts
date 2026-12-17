import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';

export type Trade = 'Electrical' | 'Plumbing' | 'HVAC' | 'Carpentry' | 'General' | 'Other';
export interface FieldNote {
  id: string;
  text: string;
  trade: Trade;
  location: string;
  createdAt: string;
}

export function normalizeNote(input: Partial<FieldNote>): FieldNote {
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  const location = typeof input.location === 'string' ? input.location.trim() : '';
  const allowed: Trade[] = ['Electrical', 'Plumbing', 'HVAC', 'Carpentry', 'General', 'Other'];
  const trade = allowed.includes(input.trade as Trade) ? input.trade as Trade : null;
  if (!text || text.length > 2000) throw new Error('Note must contain 1–2,000 characters.');
  if (!location || location.length > 160) throw new Error('Location must contain 1–160 characters.');
  if (!trade) throw new Error('Choose a valid trade.');
  return {
    id: typeof input.id === 'string' && input.id.length <= 80 ? input.id : randomUUID(),
    text, trade, location,
    createdAt: typeof input.createdAt === 'string' && !Number.isNaN(Date.parse(input.createdAt))
      ? new Date(input.createdAt).toISOString() : new Date().toISOString(),
  };
}

export function createStore(filename = ':memory:') {
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY, text TEXT NOT NULL, trade TEXT NOT NULL,
      location TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
      text, trade, location, content='notes', content_rowid='rowid'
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

  const insert = db.prepare(`INSERT INTO notes (id, text, trade, location, created_at)
    VALUES (@id, @text, @trade, @location, @createdAt)
    ON CONFLICT(id) DO NOTHING`);
  const byId = db.prepare('SELECT id, text, trade, location, created_at AS createdAt FROM notes WHERE id = ?');
  const list = db.prepare('SELECT id, text, trade, location, created_at AS createdAt FROM notes ORDER BY created_at DESC LIMIT ?');
  const searchFts = db.prepare(`SELECT n.id, n.text, n.trade, n.location, n.created_at AS createdAt
    FROM notes_fts f JOIN notes n ON n.rowid = f.rowid
    WHERE notes_fts MATCH ? ORDER BY bm25(notes_fts), n.created_at DESC LIMIT ?`);
  const searchLike = db.prepare(`SELECT id, text, trade, location, created_at AS createdAt FROM notes
    WHERE text LIKE @q OR trade LIKE @q OR location LIKE @q
    ORDER BY created_at DESC LIMIT @limit`);

  return {
    save(input: Partial<FieldNote>) {
      const note = normalizeNote(input);
      insert.run(note);
      return byId.get(note.id) as FieldNote;
    },
    list(limit = 100) { return list.all(Math.max(1, Math.min(limit, 200))) as FieldNote[]; },
    search(query: string, limit = 50) {
      const q = query.trim();
      if (!q) return this.list(limit);
      // FTS phrase syntax is built from safely quoted user terms, not raw operators.
      const terms = q.match(/[\p{L}\p{N}_-]+/gu) ?? [];
      if (!terms.length) return [];
      const expression = terms.map(term => `"${term.replaceAll('"', '""')}"*`).join(' AND ');
      try { return searchFts.all(expression, Math.max(1, Math.min(limit, 100))) as FieldNote[]; }
      catch { return searchLike.all({ q: `%${q}%`, limit: Math.max(1, Math.min(limit, 100)) }) as FieldNote[]; }
    },
    close() { db.close(); },
  };
}
