import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CATEGORY_LABELS,
  filterMenuList,
  sortMenuList,
  slugFromMenuName,
  toMenuFormValues,
  updateMenuFormValue,
  validateImageFile,
  validateMenuForm,
} from '../src/lib/adminMenuForm.js';

const VALUES = {
  slug: 'menu-baru',
  name: 'Menu Baru',
  category: 'box',
  description: 'Nasi dan lauk.',
  price: '25000',
  priceUnit: 'porsi',
  minimumOrder: '20',
  available: true,
  isPopular: false,
};

const MENUS = [
  { slug: 'b', name: 'Tumpeng Mini', category: 'tumpeng', sortOrder: 2 },
  { slug: 'a', name: 'Nasi Box Ayam', category: 'box', sortOrder: 1 },
  { slug: 'c', name: 'Nasi Box Katsu', category: 'box', sortOrder: 1 },
];

test('nilai form awal dari menu yang ada', () => {
  const values = toMenuFormValues({
    slug: 'nasi-box-katsu',
    name: 'Nasi Box Katsu',
    category: 'box',
    description: 'Katsu.',
    price: 20000,
    priceUnit: 'porsi',
    minimumOrder: 20,
    available: false,
    isPopular: true,
  });

  assert.equal(values.price, '20000');
  assert.equal(values.minimumOrder, '20');
  assert.equal(values.available, false);
  assert.equal(values.isPopular, true);
});

test('validasi create mengubah angka dan memakai default', () => {
  const { errors, payload } = validateMenuForm(VALUES, { mode: 'create' });
  assert.deepEqual(errors, {});
  assert.deepEqual(payload, {
    slug: 'menu-baru',
    name: 'Menu Baru',
    category: 'box',
    description: 'Nasi dan lauk.',
    price: 25000,
    priceUnit: 'porsi',
    minimumOrder: 20,
    available: true,
    isPopular: false,
  });
});

test('validasi create menandai semua isian salah', () => {
  const { errors, payload } = validateMenuForm(
    {
      ...VALUES,
      slug: 'Menu Baru',
      name: ' ',
      category: 'pizza',
      price: '0',
      priceUnit: 'kg',
      minimumOrder: '0',
      description: 'x'.repeat(161),
    },
    { mode: 'create' },
  );

  assert.equal(payload, null);
  assert.deepEqual(Object.keys(errors).sort(), [
    'category',
    'description',
    'minimumOrder',
    'name',
    'price',
    'slug',
  ]);
});

test('satuan selalu porsi walau nilai lama berbeda', () => {
  const { payload } = validateMenuForm({ ...VALUES, priceUnit: 'pcs' }, { mode: 'create' });
  assert.equal(payload.priceUnit, 'porsi');
});

test('validasi edit mengirim name dan category tetapi tidak mengirim slug', () => {
  const { errors, payload } = validateMenuForm(
    { ...VALUES, name: 'Nama Lain', available: false },
    { mode: 'edit' },
  );

  assert.deepEqual(errors, {});
  assert.equal('slug' in payload, false);
  assert.equal(payload.name, 'Nama Lain');
  assert.equal(payload.category, 'box');
  assert.equal(payload.available, false);
});

test('filter berdasarkan pencarian dan kategori', () => {
  assert.deepEqual(
    filterMenuList(MENUS, { query: 'ayam' }).map((menu) => menu.slug),
    ['a'],
  );
  assert.deepEqual(
    filterMenuList(MENUS, { category: 'box' }).map((menu) => menu.slug),
    ['a', 'c'],
  );
  assert.deepEqual(
    filterMenuList(MENUS, { query: 'box', category: 'box' }).map((menu) => menu.slug),
    ['a', 'c'],
  );
  assert.equal(filterMenuList(MENUS, { query: 'tidak ada' }).length, 0);
});

test('kode menu otomatis mengikuti nama dan aman untuk slug', () => {
  assert.equal(slugFromMenuName('Nasi Box Ayam Bakar'), 'nasi-box-ayam-bakar');
  assert.equal(slugFromMenuName('  Es Teh & Jeruk  '), 'es-teh-jeruk');
});

test('kode berhenti mengikuti nama setelah diedit manual', () => {
  const initial = { name: '', slug: '' };
  const generated = updateMenuFormValue(initial, 'name', 'Nasi Box Ayam', { mode: 'create' });
  const manual = updateMenuFormValue(generated, 'slug', 'paket-ayam', { mode: 'create', slugEdited: true });
  const renamed = updateMenuFormValue(manual, 'name', 'Nasi Box Ayam Bakar', { mode: 'create', slugEdited: true });
  assert.equal(renamed.name, 'Nasi Box Ayam Bakar');
  assert.equal(renamed.slug, 'paket-ayam');
});

test('deskripsi kosong ditolak', () => {
  const { errors, payload } = validateMenuForm({ ...VALUES, description: '   ' }, { mode: 'create' });
  assert.equal(payload, null);
  assert.equal(errors.description, 'Deskripsi wajib diisi.');
});

test('pengurutan memakai sortOrder lalu slug', () => {
  assert.deepEqual(
    sortMenuList(MENUS).map((menu) => menu.slug),
    ['a', 'c', 'b'],
  );
});

test('label kategori tersedia untuk semua nilai kontrak', () => {
  assert.deepEqual(Object.keys(CATEGORY_LABELS).sort(), ['bowl', 'box', 'lain', 'liwet', 'tumpeng']);
});

test('validasi foto menolak tipe dan ukuran yang salah', () => {
  assert.equal(validateImageFile(null), 'Pilih foto terlebih dahulu.');
  assert.equal(validateImageFile({ type: 'image/gif', size: 10 }), 'Gunakan foto JPG, PNG, atau WebP.');
  assert.equal(validateImageFile({ type: 'image/png', size: 3 * 1024 * 1024 }), 'Ukuran foto maksimal 2 MB.');
  assert.equal(validateImageFile({ type: 'image/webp', size: 1024 }), '');
});
