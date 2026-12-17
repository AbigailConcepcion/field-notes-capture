import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { FieldNote } from '../src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, 'notes-data.json');

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

let writeQueue: Promise<void> = Promise.resolve();

function enqueueWrite(task: () => void): Promise<void> {
  writeQueue = writeQueue.then(task).catch((err) => {
    console.error('Failed persisting field notes:', err);
  });
  return writeQueue;
}

function readNotes(): FieldNote[] {
  if (!fs.existsSync(DATA_FILE)) {
    const seedNotes: FieldNote[] = [
      {
        id: 'seed-101',
        text: 'Main switchgear conduit pressure-tested and tagged; ready for Phase 2 wire pull.',
        trade: 'Electrical',
        location: 'Building B - Utility Room 2',
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
        synced: true,
      },
      {
        id: 'seed-102',
        text: 'Chilled water riser flange leak isolated on north manifold; replacement gasket installed.',
        trade: 'HVAC',
        location: 'Tower A - Level 4 Mechanical',
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
        synced: true,
      },
    ];
    fs.writeFileSync(DATA_FILE, JSON.stringify(seedNotes, null, 2), 'utf-8');
    return seedNotes;
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  return JSON.parse(raw) as FieldNote[];
}

function writeNotes(notes: FieldNote[]): void {
  fs.writeFileSync(DATA_FILE, JSON.stringify(notes, null, 2), 'utf-8');
}

app.get('/api/notes', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const tradeFilter = String(req.query.trade || '').trim();
  const notes = readNotes();

  const filtered = notes
    .filter((note) => {
      if (tradeFilter && tradeFilter !== 'All' && note.trade !== tradeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        note.text.toLowerCase().includes(q) ||
        note.trade.toLowerCase().includes(q) ||
        note.location.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  res.json({ notes: filtered });
});

app.post('/api/notes/sync', async (req, res) => {
  const incoming = (req.body?.notes || []) as FieldNote[];
  if (!Array.isArray(incoming)) {
    res.status(400).json({ error: 'Invalid notes payload' });
    return;
  }

  let merged: FieldNote[] = [];
  await enqueueWrite(() => {
    const existing = readNotes();
    const noteMap = new Map<string, FieldNote>();

    for (const item of existing) {
      noteMap.set(item.id, item);
    }

    for (const item of incoming) {
      if (!item.id || !item.text || !item.trade || !item.location || !item.timestamp) {
        continue;
      }
      noteMap.set(item.id, {
        ...item,
        synced: true,
      });
    }

    merged = Array.from(noteMap.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    writeNotes(merged);
  });

  res.json({ notes: merged });
});

app.listen(PORT, () => {
  console.log(`Field Notes API running at http://localhost:${PORT}`);
});
