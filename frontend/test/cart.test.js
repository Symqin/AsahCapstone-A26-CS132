import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reducer, stepOf } from '../src/lib/cart.js';

const liwet = { slug: 'nasi-liwet-solo', minimumOrder: 20 };
const tumpeng = { slug: 'tumpeng-mini', minimumOrder: 1 };

test('+ Tambah langsung memasukkan jumlah minimum', () => {
  assert.deepEqual(reducer([], { type: 'add', menu: liwet }), [{ slug: 'nasi-liwet-solo', quantity: 20 }]);
  assert.deepEqual(reducer([], { type: 'add', menu: tumpeng }), [{ slug: 'tumpeng-mini', quantity: 1 }]);
});

test('kelipatan 5 untuk minimum >= 20, 1 untuk satuan', () => {
  assert.equal(stepOf(liwet), 5);
  assert.equal(stepOf(tumpeng), 1);
  const items = reducer([{ slug: 'nasi-liwet-solo', quantity: 20 }], { type: 'inc', menu: liwet });
  assert.deepEqual(items, [{ slug: 'nasi-liwet-solo', quantity: 25 }]);
});

test('kurang di bawah minimum menghapus item', () => {
  assert.deepEqual(reducer([{ slug: 'nasi-liwet-solo', quantity: 20 }], { type: 'dec', menu: liwet }), []);
  assert.deepEqual(reducer([{ slug: 'nasi-liwet-solo', quantity: 25 }], { type: 'dec', menu: liwet }), [
    { slug: 'nasi-liwet-solo', quantity: 20 },
  ]);
  assert.deepEqual(reducer([{ slug: 'tumpeng-mini', quantity: 1 }], { type: 'dec', menu: tumpeng }), []);
});

test('menambah menu yang sudah ada tidak menduplikasi', () => {
  const items = [{ slug: 'tumpeng-mini', quantity: 3 }];
  assert.equal(reducer(items, { type: 'add', menu: tumpeng }), items);
});
