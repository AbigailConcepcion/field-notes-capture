import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, normalizeNote } from '../src/store.js';

test('normalizes and validates required note fields', () => {
  const note = normalizeNote({
    text: '  Checked panel  ',
    trade: 'Electrical',
    location: ' Level 2 ',
  });

  assert.equal(note.text, 'Checked panel');
  assert.equal(note.location, 'Level 2');
  assert.ok(!Number.isNaN(Date.parse(note.timestamp)));
  assert.equal(note.synced, true);

  assert.throws(() =>
    normalizeNote({
      text: '',
      trade: 'Electrical',
      location: 'Site',
    })
  );

  assert.throws(() =>
    normalizeNote({
      text: 'ok',
      trade: 'Unknown' as never,
      location: 'Site',
    })
  );
});

test('persists notes and returns the original source note in search', () => {
  const store = createStore();

  try {
    const saved = store.save({
      id: 'n-1',
      text: 'Replaced a leaking copper elbow',
      trade: 'Plumbing',
      location: 'North wing',
    });

    assert.equal(saved.id, 'n-1');

    const found = store.search('copper');

    assert.equal(found.length, 1);
    assert.equal(found[0].text, 'Replaced a leaking copper elbow');
    assert.equal(found[0].location, 'North wing');
  } finally {
    store.close();
  }
});

test('is idempotent for offline sync retries', () => {
  const store = createStore();

  try {
    const input = {
      id: 'retry-1',
      text: 'Breaker labeled',
      trade: 'Electrical' as const,
      location: 'Plant room',
      timestamp: '2026-01-01T00:00:00.000Z',
    };

    store.save(input);
    store.save(input);

    assert.equal(store.search('Breaker').length, 1);
  } finally {
    store.close();
  }
});

test('empty search returns recent notes and punctuation does not crash search', () => {
  const store = createStore();

  try {
    store.save({
      id: 'x',
      text: 'Door closer adjusted',
      trade: 'General',
      location: 'Lobby',
    });

    assert.equal(store.search('').length, 1);
    assert.deepEqual(store.search('!!!'), []);
  } finally {
    store.close();
  }
});

test('saveMany stores multiple notes atomically', () => {
  const store = createStore();

  try {
    const saved = store.saveMany([
      {
        id: 'batch-1',
        text: 'Cable tray inspected',
        trade: 'Electrical',
        location: 'Level 1',
      },
      {
        id: 'batch-2',
        text: 'Pipe support checked',
        trade: 'Plumbing',
        location: 'Level 2',
      },
    ]);

    assert.equal(saved.length, 2);
    assert.equal(store.list().length, 2);
  } finally {
    store.close();
  }
});
