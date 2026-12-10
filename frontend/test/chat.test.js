import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reducer } from '../src/lib/cart.js';
import { fromApiMessage } from '../src/lib/chat.js';

const liwet = { slug: 'nasi-liwet-solo', minimumOrder: 20, available: true };
const ayam = { slug: 'nasi-box-ayam-bakar', minimumOrder: 20, available: true };
const habis = { slug: 'tumpeng-mini', minimumOrder: 20, available: false };

test('addMany memasukkan usulan Dee Bot dengan minimum dan kelipatan 5', () => {
  const items = reducer([{ slug: 'nasi-liwet-solo', quantity: 30 }], {
    type: 'addMany',
    entries: [
      { menu: liwet, quantity: 50 },
      { menu: ayam, quantity: 12 },
      { menu: habis, quantity: 20 },
    ],
  });
  assert.deepEqual(items, [
    { slug: 'nasi-liwet-solo', quantity: 50 },
    { slug: 'nasi-box-ayam-bakar', quantity: 20 },
  ]);
});

test('addMany membulatkan jumlah ganjil ke kelipatan 5 berikutnya', () => {
  assert.deepEqual(reducer([], { type: 'addMany', entries: [{ menu: liwet, quantity: 23 }] }), [
    { slug: 'nasi-liwet-solo', quantity: 25 },
  ]);
});

test('fromApiMessage: respons POST dan riwayat jadi bentuk pesan yang sama', () => {
  const action = { type: 'add_to_cart', items: [{ slug: 'nasi-liwet-solo', quantity: 50 }] };
  assert.deepEqual(fromApiMessage({ role: 'assistant', reply: 'Siap', action, recommendation: null }), {
    role: 'assistant', text: 'Siap', recommendation: null, action,
  });
  assert.deepEqual(fromApiMessage({ role: 'assistant', content: 'Siap', action }), {
    role: 'assistant', text: 'Siap', recommendation: null, action,
  });
  assert.deepEqual(fromApiMessage({ role: 'user', content: 'mau pesan' }), { role: 'user', text: 'mau pesan' });
});
