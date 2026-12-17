import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.js';

const app = express();
const dbPath = process.env.DB_PATH || path.resolve('data/fieldnotes.sqlite');
if (dbPath !== ':memory:') mkdirSync(path.dirname(dbPath), { recursive: true });
const store = createStore(dbPath);
app.use(cors());
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.post('/api/notes', (req, res) => {
  try { res.status(201).json({ note: store.save(req.body ?? {}) }); }
  catch (error) { res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid note.' }); }
});
app.get('/api/notes', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const notes = q ? store.search(q) : store.list();
  res.json({ notes });
});

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '../../dist');
app.use(express.static(dist));
app.get('*', (_req, res, next) => {
  res.sendFile(path.join(dist, 'index.html'), error => { if (error) next(); });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`Fieldnotes API listening on http://localhost:${port}`));
