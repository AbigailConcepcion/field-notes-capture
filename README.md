Field Notes Capture

A TypeScript/React field-notes application designed for intermittent site connectivity. Crew members can capture notes, save them locally while offline, and synchronize them with a central SQLite-backed API.

Features

- Capture notes with text, trade, location, and an automatically generated timestamp.
- Save notes immediately in browser IndexedDB.
- Continue capturing notes while offline.
- Retry synchronization when connectivity returns.
- Synchronize notes with a central SQLite database.
- Search note text, trade, and location using SQLite FTS5, with a SQL LIKE fallback.
- Display original source notes and their metadata in search results.
- Filter notes by trade.
- Show connection and synchronization status.
- Retrieve server notes using pagination.

Technology Stack

- React 18
- TypeScript
- Vite
- Express
- SQLite
- better-sqlite3
- SQLite FTS5
- IndexedDB

Architecture

Frontend

The React application uses IndexedDB as its local storage layer.

New notes are saved locally first with a stable ID and "synced=false". When online, pending notes are submitted to the backend in batches of up to 200.

Server notes are downloaded and merged with local notes. Unsynchronized local notes are preserved until successfully uploaded.

Backend

The Express API validates incoming notes and provides endpoints for health checks, note retrieval, search, and synchronization.

Database

The backend uses SQLite through "better-sqlite3".

- Database writes use SQLite transactions for batch operations.
- Note IDs are primary keys.
- Repeated IDs are handled through "ON CONFLICT(id) DO UPDATE".
- SQLite FTS5 indexes note text, trade, and location.
- Search falls back to SQL LIKE queries if FTS search fails.

The default database location is "server/data/fieldnotes.sqlite".

Set "DB_PATH" to override the database location.

Requirements

- Node.js 22 recommended
- npm

Installation

git clone https://github.com/AbigailConcepcion/field-notes-capture.git
cd field-notes-capture
npm ci

Development

Start the frontend and backend together:

npm run dev

The Vite development server runs on port 5173 and proxies "/api" requests to the backend on port 4000.

API Endpoints

Method| Endpoint| Description
GET| "/api/health"| Check API availability
GET| "/api/notes"| Retrieve notes with pagination and optional trade filtering
GET| "/api/notes?q=term"| Search notes
POST| "/api/notes/sync"| Synchronize a batch of notes

The synchronization endpoint accepts a JSON body containing a "notes" array. Batches are limited to 200 notes.

Search results are capped at 100 matches.

Validation

Run the backend tests:

npm test

Run the production build:

npm run build

Production Notes

The application requires a persistent writable location for its SQLite database. Ensure "DB_PATH" points to persistent storage in production.

The Vite development proxy is for local development. Production deployments must configure frontend and API routing appropriately.
