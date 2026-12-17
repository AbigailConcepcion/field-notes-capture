# Field Notes Capture

A TypeScript/React field-notes app built for intermittent site connectivity. Crews capture notes on any device, keep working offline, and sync to a central SQLite-backed API when they're back in range.

## Features

**Capture**
- Quick-capture composer: trade picker, location, and note text, with an automatic timestamp.
- Large touch-friendly trade chips, colour-coded per trade.
- Recent locations as one-tap suggestions.
- Drafts are kept on the device, so a reload or an accidental close never loses a half-written note. The last-used trade is remembered.
- Inline validation, a character counter (2,000 max), and <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>Enter</kbd> to save.
- Desktop: a composer that stays beside the log. Phones and tablets: a floating "New note" button that opens a bottom sheet.

**Offline-first sync**
- Every note is written to IndexedDB first with a stable ID, then synced in batches of up to 200.
- Syncs on load, on reconnect, and when the app returns to the foreground. When the server is unreachable it retries automatically with backoff.
- A status pill always shows the sync state: *Synced · 2 min ago*, *Syncing…*, *3 waiting*, *Offline*, or *Sync paused*.
- Pending notes are clearly badged and can be filtered with *Waiting to sync*.
- A service worker caches the app shell, so the app opens with no signal (production builds only).

**Find & review**
- Instant multi-word search across note text, trade, and location, with highlighted matches.
- Trade filter chips with live counts, plus a newest/oldest sort.
- Notes grouped by day (*Today*, *Yesterday*, …). Long notes collapse with *Show more*.
- Copy a note (with its trade, location, and time) for handovers.
- Export the current view to CSV, Excel-friendly and protected against spreadsheet formula injection.

**Polish**
- Light and dark themes: follows the OS until you pick one.
- Keyboard shortcuts: <kbd>/</kbd> or <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>K</kbd> search, <kbd>N</kbd> new note, <kbd>Esc</kbd> clear/close.
- Accessible: semantic landmarks, skip link, visible focus rings, labelled controls, native `<dialog>` focus handling, reduced-motion support, 16px inputs (no iOS zoom).
- Self-hosted fonts, with no third-party requests.

## Technology stack

React 18 · TypeScript · Vite · Express · SQLite (better-sqlite3, FTS5) · IndexedDB · Service Worker

## Getting started

Requires Node.js 22 (recommended) and npm.

```bash
git clone https://github.com/AbigailConcepcion/field-notes-capture.git
cd field-notes-capture
npm ci
npm run dev
```

`npm run dev` starts the Vite dev server on port **5173** and the API on port **4000**; Vite proxies `/api` to the API.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Frontend and API with hot reload |
| `npm run build` | Type-check frontend and server, then build the frontend into `dist/` |
| `npm start` | Run the API, which also serves `dist/` when it exists |
| `npm test` | Backend tests |

## Production

```bash
npm ci
npm run build
DB_PATH=/var/lib/fieldnotes/fieldnotes.sqlite PORT=4000 npm start
```

After a build, the Express server serves the frontend and the API from one origin, with long-lived caching for hashed assets and an SPA fallback. Point `DB_PATH` at persistent, writable storage. It defaults to `server/data/fieldnotes.sqlite`.

The service worker registers only in production builds and only on a secure origin (HTTPS or `localhost`).

## Architecture

### Frontend (`src/`)

```
src/
├── App.tsx                 # Composition, filters, shortcuts, toasts
├── components/             # TopBar, Overview, Composer(+Sheet), Toolbar, NoteList/Card, EmptyState, Toasts
├── hooks/
│   ├── useNoteSync.ts      # IndexedDB + server sync engine (download → merge → upload, retry/backoff)
│   ├── usePersistentState.ts, useTheme.ts, useMediaQuery.ts, useNow.ts, useToasts.ts
├── lib/                    # search, formatting, CSV export, clipboard, IDs
├── db/offlineStore.ts      # IndexedDB access
└── styles.css              # Design tokens (light/dark), components, responsive rules
```

Sync downloads server notes page by page and merges them without overwriting unsynced local edits. It then uploads pending notes in batches of up to 200. Requests that arrive during a sync are queued and run as soon as it finishes.

### Backend (`server/`)

The Express API validates notes and exposes:

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | API availability |
| GET | `/api/notes?limit=&offset=&trade=` | Paginated notes (max 200 per page), optional trade filter |
| GET | `/api/notes?q=term` | Full-text search (FTS5, `LIKE` fallback), capped at 100 matches |
| POST | `/api/notes/sync` | Upsert a batch of up to 200 notes: `{ "notes": [...] }` |

Writes are transactional and idempotent: IDs are primary keys, upserted with `ON CONFLICT(id) DO UPDATE`.
