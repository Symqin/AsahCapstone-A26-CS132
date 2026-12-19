import assert from 'node:assert/strict';
import { test } from 'node:test';
import { favoritDulu } from '../src/lib/menuOrder.js';

const menu = (slug, isPopular) => ({ slug, isPopular });

test('favoritDulu menaruh menu favorit di atas dan menjaga urutan asal tiap kelompok', () => {
  const menus = [menu('liwet', false), menu('ayam-bakar', true), menu('tumpeng', false), menu('nasi-kuning', true)];
  assert.deepEqual(favoritDulu(menus).map((m) => m.slug), ['ayam-bakar', 'nasi-kuning', 'liwet', 'tumpeng']);
});

test('favoritDulu tidak mengubah array asal dan aman untuk daftar kosong', () => {
  const menus = [menu('a', false), menu('b', true)];
  favoritDulu(menus);
  assert.deepEqual(menus.map((m) => m.slug), ['a', 'b']);
  assert.deepEqual(favoritDulu([]), []);
});
