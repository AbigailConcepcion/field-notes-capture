# Fieldnotes — Field Notes Capture

A small TypeScript/React field-notes app designed for intermittent site connectivity.

## Features
- Capture a note with text, trade, location, and an automatically generated timestamp.
- Persist immediately in browser IndexedDB so a note survives refreshes and offline sessions.
- Queue unsynced notes and retry when the browser comes back online. Stable note IDs make retries idempotent.
- Store server-side in SQLite and search full note text, trade, and location with SQLite FTS5.
- Search results render the original source note and its metadata, not just a match fragment.
- Trade filtering, empty states, validation, and connection/sync status.

## Architecture
- **Client:** React 18 + TypeScript + Vite. IndexedDB is the local-first source of truth for the UI.
- **API:** Express + TypeScript. `POST /api/notes` validates and stores notes; `GET /api/notes?q=...` searches; `GET /api/health` checks availability.
- **Database:** SQLite via `better-sqlite3`, with an FTS5 virtual table maintained by triggers. Search terms are tokenized and quoted before being sent to FTS, avoiding raw FTS operator injection.
- **Offline sync:** Each note is saved locally first with a UUID and `synced=false`. The client posts pending notes when online; the server uses `ON CONFLICT(id) DO NOTHING`, so repeated sync attempts do not duplicate records.

## Requirements
- Node.js 20+
- npm

## Run locally
```bash
npm install
npm run dev
```
The Vite client runs at `http://localhost:5173`; API runs at `http://localhost:4000`.

## Verify
```bash
npm test
npm run build
```

## API
- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/notes` with `{ "id?", "text", "trade", "location", "createdAt?" }` → `{ "note": FieldNote }`
- `GET /api/notes?q=panel` → `{ "notes": FieldNote[] }`
- `GET /api/notes` → latest notes

Valid trades: `Electrical`, `Plumbing`, `HVAC`, `Carpentry`, `General`, `Other`.

## Production note
Use a persistent disk for `DB_PATH` when deploying the API. IndexedDB is device/browser-local; offline notes on one device sync to the server once connectivity and the API are available. For a multi-device production deployment, add authentication and per-user/site authorization before exposing crew data.
