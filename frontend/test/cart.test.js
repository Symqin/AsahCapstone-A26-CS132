import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextDown, nextUp, normalizeQty, reducer, stepOf } from '../src/lib/cart.js';

const liwet = { slug: 'nasi-liwet-solo', minimumOrder: 20 };
const tumpeng = { slug: 'tumpeng-mini', minimumOrder: 20 };
const satuan = { slug: 'menu-satuan', minimumOrder: 1 };

test('+ Tambah langsung memasukkan jumlah minimum', () => {
  assert.deepEqual(reducer([], { type: 'add', menu: liwet }), [{ slug: 'nasi-liwet-solo', quantity: 20 }]);
  assert.deepEqual(reducer([], { type: 'add', menu: tumpeng }), [{ slug: 'tumpeng-mini', quantity: 20 }]);
  assert.deepEqual(reducer([], { type: 'add', menu: satuan }), [{ slug: 'menu-satuan', quantity: 1 }]);
});

test('tombol + loncat 5 untuk minimum >= 20, 1 untuk minimum < 20', () => {
  assert.equal(stepOf(liwet), 5);
  assert.equal(stepOf(satuan), 1);
  const items = reducer([{ slug: 'nasi-liwet-solo', quantity: 20 }], { type: 'inc', menu: liwet });
  assert.deepEqual(items, [{ slug: 'nasi-liwet-solo', quantity: 25 }]);
});

test('tombol +/− dari angka ketikan merapat ke kelipatan 5 terdekat', () => {
  assert.equal(nextUp(23, liwet), 25);
  assert.equal(nextUp(25, liwet), 30);
  assert.equal(nextDown(23, liwet), 20);
  assert.equal(nextDown(25, liwet), 20);
  assert.equal(nextUp(4, satuan), 5);
  assert.equal(nextDown(4, satuan), 3);
});

test('kurang di bawah minimum menghapus item', () => {
  assert.deepEqual(reducer([{ slug: 'nasi-liwet-solo', quantity: 20 }], { type: 'dec', menu: liwet }), []);
  assert.deepEqual(reducer([{ slug: 'nasi-liwet-solo', quantity: 25 }], { type: 'dec', menu: liwet }), [
    { slug: 'nasi-liwet-solo', quantity: 20 },
  ]);
  assert.deepEqual(reducer([{ slug: 'nasi-liwet-solo', quantity: 22 }], { type: 'dec', menu: liwet }), [
    { slug: 'nasi-liwet-solo', quantity: 20 },
  ]);
  assert.deepEqual(reducer([{ slug: 'menu-satuan', quantity: 1 }], { type: 'dec', menu: satuan }), []);
});

test('jumlah bisa diketik bebas; di bawah minimum naik ke minimum', () => {
  const items = [{ slug: 'nasi-liwet-solo', quantity: 20 }];
  assert.deepEqual(reducer(items, { type: 'set', menu: liwet, quantity: 21 }), [{ slug: 'nasi-liwet-solo', quantity: 21 }]);
  assert.deepEqual(reducer(items, { type: 'set', menu: liwet, quantity: 133 }), [{ slug: 'nasi-liwet-solo', quantity: 133 }]);
  assert.deepEqual(reducer(items, { type: 'set', menu: liwet, quantity: 7 }), [{ slug: 'nasi-liwet-solo', quantity: 20 }]);
});

test('menambah menu yang sudah ada tidak menduplikasi', () => {
  const items = [{ slug: 'tumpeng-mini', quantity: 25 }];
  assert.equal(reducer(items, { type: 'add', menu: tumpeng }), items);
});

test('keranjang lama hanya dinaikkan ke minimum, jumlah lain dibiarkan', () => {
  assert.equal(normalizeQty(3, tumpeng), 20);
  assert.equal(normalizeQty(23, tumpeng), 23);
  assert.equal(normalizeQty(30, tumpeng), 30);
  assert.equal(normalizeQty(4, satuan), 4);
});
