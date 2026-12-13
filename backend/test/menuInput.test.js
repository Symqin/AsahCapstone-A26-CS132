import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  parseCreateMenu,
  parseUpdateMenu,
  toMenuInsert,
  toMenuRow,
} from '../src/lib/menuInput.js';

const VALID = {
  slug: 'menu-baru',
  name: 'Menu Baru',
  category: 'box',
  description: 'Nasi dan lauk.',
  price: 25000,
  priceUnit: 'porsi',
  minimumOrder: 20,
};

describe('parseCreateMenu', () => {
  it('mengisi default dan mengembalikan bentuk API', () => {
    const menu = parseCreateMenu(VALID);
    assert.deepEqual(menu, {
      ...VALID,
      imageUrl: null,
      available: true,
      isPopular: false,
      sortOrder: 0,
    });
  });

  it('menerima imageUrl http(s) dan nilai boolean', () => {
    const menu = parseCreateMenu({
      ...VALID,
      imageUrl: 'https://example.test/foto.png',
      available: false,
      isPopular: true,
      sortOrder: 4,
    });
    assert.equal(menu.available, false);
    assert.equal(menu.isPopular, true);
    assert.equal(menu.sortOrder, 4);
  });

  it('mengumpulkan semua field wajib yang salah', () => {
    assert.throws(
      () => parseCreateMenu({}),
      (error) => {
        assert.equal(error.status, 422);
        assert.equal(error.code, 'VALIDATION_ERROR');
        const fields = error.details.map((detail) => detail.field);
        for (const field of ['slug', 'name', 'category', 'description', 'price', 'priceUnit', 'minimumOrder']) {
          assert.ok(fields.includes(field), `harus menandai ${field}`);
        }
        return true;
      },
    );
  });

  it('menolak slug, kategori, satuan, dan harga yang tidak valid', () => {
    assert.throws(
      () => parseCreateMenu({
        ...VALID,
        slug: 'Menu Baru',
        category: 'pizza',
        priceUnit: 'kg',
        price: 0,
      }),
      (error) => {
        const fields = error.details.map((detail) => detail.field);
        assert.deepEqual(fields, ['slug', 'category', 'price', 'priceUnit']);
        return true;
      },
    );
  });

  it('menolak field yang tidak dikenal', () => {
    assert.throws(
      () => parseCreateMenu({ ...VALID, leadTimeHours: 2 }),
      (error) => {
        assert.equal(error.details[0].field, 'leadTimeHours');
        return true;
      },
    );
  });

  it('menolak imageUrl yang bukan http(s)', () => {
    assert.throws(
      () => parseCreateMenu({ ...VALID, imageUrl: 'javascript:alert(1)' }),
      (error) => {
        assert.equal(error.details[0].field, 'imageUrl');
        return true;
      },
    );
  });
});

describe('parseUpdateMenu', () => {
  it('hanya mengembalikan field yang dikirim', () => {
    assert.deepEqual(parseUpdateMenu({ price: 27000, available: false }), {
      price: 27000,
      available: false,
    });
  });

  it('menolak slug dan name sebagai field tidak bisa diubah', () => {
    assert.throws(
      () => parseUpdateMenu({ name: 'Nama Baru' }),
      (error) => {
        assert.equal(error.code, 'VALIDATION_ERROR');
        assert.match(error.details[0].message, /tidak bisa diubah/i);
        return true;
      },
    );
  });

  it('menerima perubahan kategori statis', () => {
    assert.deepEqual(parseUpdateMenu({ category: 'tumpeng' }), { category: 'tumpeng' });
  });

  it('menolak body kosong', () => {
    assert.throws(
      () => parseUpdateMenu({}),
      (error) => {
        assert.equal(error.details[0].field, 'body');
        return true;
      },
    );
  });

  it('menolak nilai yang salah', () => {
    assert.throws(
      () => parseUpdateMenu({ price: -1, priceUnit: 'liter' }),
      (error) => {
        const fields = error.details.map((detail) => detail.field);
        assert.deepEqual(fields, ['price', 'priceUnit']);
        return true;
      },
    );
  });
});

describe('pemetaan kolom database', () => {
  it('mengubah camelCase API ke kolom snake_case', () => {
    assert.deepEqual(
      toMenuRow({ priceUnit: 'pcs', minimumOrder: 1, imageUrl: null, isPopular: true }),
      { unit: 'pcs', min_qty: 1, image_url: null, is_popular: true },
    );
  });

  it('insert memuat slug, name, category, dan default', () => {
    assert.deepEqual(toMenuInsert(parseCreateMenu(VALID)), {
      slug: 'menu-baru',
      name: 'Menu Baru',
      category: 'box',
      description: 'Nasi dan lauk.',
      price: 25000,
      unit: 'porsi',
      min_qty: 20,
      image_url: null,
      is_available: true,
      is_popular: false,
      sort_order: 0,
    });
  });
});
