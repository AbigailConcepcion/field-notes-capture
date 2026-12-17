import type { FieldNote } from '../types';

const DB_NAME = 'fieldnotes-local';
const STORE_NAME = 'notes';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open local database.'));
  });
}

export async function saveLocalNote(note: FieldNote): Promise<void> {
  const db = await openDb();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(note);

      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('Failed to save note.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Save transaction aborted.'));
    });
  } finally {
    db.close();
  }
}

export async function getAllLocalNotes(): Promise<FieldNote[]> {
  const db = await openDb();

  try {
    const notes = await new Promise<FieldNote[]>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).getAll();

      request.onsuccess = () => resolve(request.result as FieldNote[]);
      request.onerror = () =>
        reject(request.error ?? new Error('Failed to read local notes.'));
    });

    return notes.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() -
        new Date(a.timestamp).getTime()
    );
  } finally {
    db.close();
  }
}

export async function bulkUpsertLocalNotes(
  notes: FieldNote[]
): Promise<void> {
  const db = await openDb();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      for (const note of notes) {
        store.put(note);
      }

      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('Failed to sync local notes.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Sync transaction aborted.'));
    });
  } finally {
    db.close();
  }
}

export async function mergeServerNotes(
  serverNotes: FieldNote[]
): Promise<void> {
  const db = await openDb();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      for (const serverNote of serverNotes) {
        const request = store.get(serverNote.id);

        request.onsuccess = () => {
          const localNote = request.result as FieldNote | undefined;

          if (!localNote || localNote.synced) {
            store.put(serverNote);
          }
        };
      }

      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('Failed to merge server notes.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Server note merge aborted.'));
    });
  } finally {
    db.close();
  }
}
