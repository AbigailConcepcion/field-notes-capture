import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, normalizeNote } from './store.js';
import type { FieldNote } from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.resolve(__dirname, '../data/fieldnotes.sqlite');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const store = createStore(dbPath);
const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/notes', (req, res) => {
  const q = String(req.query.q || '').trim();
  const tradeFilter = String(req.query.trade || '').trim();
  const requestedLimit = Number(req.query.limit ?? 200);
  const requestedOffset = Number(req.query.offset ?? 0);

  if (
    !Number.isInteger(requestedLimit) ||
    requestedLimit < 1 ||
    !Number.isInteger(requestedOffset) ||
    requestedOffset < 0
  ) {
    res.status(400).json({ error: 'Invalid pagination parameters.' });
    return;
  }

  const limit = Math.min(requestedLimit, 200);

  if (q) {
    const notes = store.search(q, 100);
    const filtered = tradeFilter && tradeFilter !== 'All'
      ? notes.filter((note) => note.trade === tradeFilter)
      : notes;

    res.json({ notes: filtered.slice(requestedOffset, requestedOffset + limit) });
    return;
  }

  const trade = tradeFilter === 'All' ? '' : tradeFilter;
  const notes = store.list(limit, requestedOffset, trade);

  res.json({ notes });
});

app.post('/api/notes/sync', (req, res) => {
  const incoming = req.body?.notes;

  if (!Array.isArray(incoming)) {
    res.status(400).json({ error: 'Invalid notes payload.' });
    return;
  }

  if (incoming.length > 200) {
    res.status(400).json({ error: 'Maximum 200 notes per sync.' });
    return;
  }

  let normalized: FieldNote[];

  try {
    normalized = incoming.map((item: unknown) => {
      if (!item || typeof item !== 'object') {
        throw new Error('Invalid note item.');
      }

      const candidate = item as Partial<FieldNote>;

      if (
        typeof candidate.id !== 'string' ||
        !candidate.id.trim() ||
        candidate.id.length > 80
      ) {
        throw new Error('Each note must have a valid ID.');
      }

      if (
        typeof candidate.timestamp !== 'string' ||
        Number.isNaN(Date.parse(candidate.timestamp))
      ) {
        throw new Error('Each note must have a valid timestamp.');
      }

      return normalizeNote(candidate);
    });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Invalid note data.',
    });
    return;
  }

  try {
    const saved = store.saveMany(normalized);
    res.json({ notes: saved });
  } catch (error) {
    console.error('Failed to save notes:', error);
    res.status(500).json({ error: 'Failed to save notes.' });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

// Serve the built frontend (after `npm run build`) so one process runs the app.
const distDir = path.resolve(__dirname, '../../dist');
const indexHtml = path.join(distDir, 'index.html');

if (fs.existsSync(indexHtml)) {
  app.use(
    express.static(distDir, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );

  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexHtml);
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Field Notes API running on port ${PORT}`);
  console.log(`SQLite database: ${dbPath}`);
});
