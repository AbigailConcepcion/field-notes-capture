import type { FieldNote } from './types';
const DB_NAME = 'fieldnotes-local';
const STORE = 'notes';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open local notes database.'));
  });
}

export async function saveLocal(note: FieldNote & { synced: boolean }): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(note);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not save note locally.'));
  });
  db.close();
}

export async function getLocalNotes(): Promise<(FieldNote & { synced: boolean })[]> {
  const db = await openDb();
  const rows = await new Promise<(FieldNote & { synced: boolean })[]>((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not read local notes.'));
  });
  db.close();
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function markSynced(id: string): Promise<void> {
  const rows = await getLocalNotes();
  const note = rows.find(item => item.id === id);
  if (note) await saveLocal({ ...note, synced: true });
}
