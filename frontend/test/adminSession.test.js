import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  STORAGE_KEY,
  clearAdminSession,
  isSessionExpired,
  readAdminSession,
  saveAdminSession,
} from '../src/lib/adminSession.js';

function memoryStore() {
  const items = new Map();
  return {
    items,
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
}

test('menyimpan token dengan masa berlaku dari expiresIn', () => {
  const store = memoryStore();
  const session = saveAdminSession(
    { accessToken: 'token-abc', username: 'deekitchen', expiresIn: 43200 },
    { now: 1_000, store },
  );

  assert.equal(session.accessToken, 'token-abc');
  assert.equal(session.username, 'deekitchen');
  assert.equal(session.expiresAt, 1_000 + 43_200_000);
  assert.equal(JSON.parse(store.items.get(STORAGE_KEY)).accessToken, 'token-abc');
});

test('membaca sesi yang masih berlaku', () => {
  const store = memoryStore();
  saveAdminSession({ accessToken: 'token-abc', expiresIn: 60 }, { now: 1_000, store });

  const session = readAdminSession(2_000, store);
  assert.equal(session.accessToken, 'token-abc');
});

test('sesi kedaluwarsa dihapus dan dianggap tidak ada', () => {
  const store = memoryStore();
  saveAdminSession({ accessToken: 'token-abc', expiresIn: 60 }, { now: 1_000, store });

  assert.equal(readAdminSession(1_000 + 60_000, store), null);
  assert.equal(store.items.has(STORAGE_KEY), false);
});

test('data rusak diabaikan dan dibersihkan', () => {
  const store = memoryStore();
  store.setItem(STORAGE_KEY, '{rusak');

  assert.equal(readAdminSession(1_000, store), null);
  assert.equal(store.items.has(STORAGE_KEY), false);
});

test('logout menghapus sesi', () => {
  const store = memoryStore();
  saveAdminSession({ accessToken: 'token-abc', expiresIn: 60 }, { now: 1_000, store });

  clearAdminSession(store);
  assert.equal(readAdminSession(1_000, store), null);
});

test('tanpa penyimpanan tetap tidak melempar error', () => {
  assert.equal(readAdminSession(1_000, null), null);
  assert.doesNotThrow(() => clearAdminSession(null));
  assert.equal(isSessionExpired(null), true);
});
