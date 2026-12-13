import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import express from 'express';
import { signAdminToken } from '../src/auth/adminToken.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createMenusRouter, nextSortOrder } from '../src/routes/menus.js';

const JWT_SECRET = 'rahasia-jwt-uji-menu';
let server;
let baseUrl;
let token;

const DB_ROW = {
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
  updated_at: '2026-12-13T00:00:00+00:00',
};

const VALID_BODY = {
  slug: 'menu-baru',
  name: 'Menu Baru',
  category: 'box',
  description: 'Nasi dan lauk.',
  price: 25000,
  priceUnit: 'porsi',
  minimumOrder: 20,
};

beforeEach(async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  token = await signAdminToken({ username: 'deekitchen' });
});

afterEach(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
    server = null;
  }
});

async function start(router) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/menus', router);
  app.use(errorHandler);
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/menus`;
}

function send(method, path, { body, auth = true } = {}) {
  const headers = {};
  if (body) headers['content-type'] = 'application/json';
  if (auth) headers.authorization = `Bearer ${token}`;
  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (res) => ({ status: res.status, headers: res.headers, body: await res.json().catch(() => null) }));
}

function insertClient(handler) {
  return {
    from: () => ({
      select() {
        return {
          order() {
            return {
              limit: () => ({ maybeSingle: async () => ({ data: { sort_order: -2 }, error: null }) }),
            };
          },
        };
      },
      insert(row) {
        return { select: () => ({ maybeSingle: async () => handler(row) }) };
      },
    }),
  };
}

function updateClient(handler) {
  return {
    from: () => ({
      update(row) {
        return { eq: () => ({ select: () => ({ maybeSingle: async () => handler(row) }) }) };
      },
    }),
  };
}

function deleteClient(data) {
  return {
    from: () => ({
      delete() {
        return { eq: () => ({ select: async () => ({ data, error: null }) }) };
      },
    }),
  };
}

describe('POST /menus', () => {
  it('menolak tanpa token', async () => {
    await start(createMenusRouter({ getAdminClient: () => insertClient(() => ({ data: DB_ROW, error: null })) }));
    const { status, body } = await send('POST', '/', { body: VALID_BODY, auth: false });
    assert.equal(status, 401);
    assert.equal(body.error.code, 'UNAUTHORIZED');
  });

  it('menyimpan menu baru paling atas dan mengembalikan bentuk API', async () => {
    let inserted = null;
    const client = insertClient((row) => {
      inserted = row;
      return { data: { ...DB_ROW, ...row }, error: null };
    });
    await start(createMenusRouter({ getAdminClient: () => client }));

    const { status, body } = await send('POST', '/', { body: VALID_BODY });
    assert.equal(status, 201);
    assert.equal(body.data.slug, 'menu-baru');
    assert.equal(body.data.priceUnit, 'porsi');
    assert.equal(body.data.minimumOrder, 20);
    assert.deepEqual(inserted, {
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
      sort_order: -3,
    });
  });

  it('memakai sort order 0 jika tabel menu masih kosong', async () => {
    const client = {
      from: () => ({
        select: () => ({
          order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        }),
      }),
    };
    assert.equal(await nextSortOrder(client), 0);
  });

  it('menghitung sort order sebagai nilai terkecil dikurangi satu', async () => {
    const client = {
      from: () => ({
        select: () => ({
          order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: { sort_order: -4 }, error: null }) }) }),
        }),
      }),
    };
    assert.equal(await nextSortOrder(client), -5);
  });

  it('menjawab 409 SLUG_TAKEN untuk slug duplikat', async () => {
    const client = insertClient(() => ({ data: null, error: { code: '23505', message: 'duplicate key' } }));
    await start(createMenusRouter({ getAdminClient: () => client }));

    const { status, body } = await send('POST', '/', { body: VALID_BODY });
    assert.equal(status, 409);
    assert.equal(body.error.code, 'SLUG_TAKEN');
  });

  it('menolak body tidak valid sebelum menyentuh database', async () => {
    const client = insertClient(() => {
      throw new Error('database tidak boleh dipanggil');
    });
    await start(createMenusRouter({ getAdminClient: () => client }));

    const { status, body } = await send('POST', '/', { body: { ...VALID_BODY, price: 0 } });
    assert.equal(status, 422);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.equal(body.error.details[0].field, 'price');
  });

  it('menolak sortOrder dari klien karena urutan dibuat server', async () => {
    const client = insertClient(() => {
      throw new Error('database tidak boleh dipanggil');
    });
    await start(createMenusRouter({ getAdminClient: () => client }));
    const { status, body } = await send('POST', '/', { body: { ...VALID_BODY, sortOrder: 500 } });
    assert.equal(status, 422);
    assert.equal(body.error.details[0].field, 'sortOrder');
  });
});

describe('PATCH /menus/:slug', () => {
  it('mengubah hanya field yang dikirim', async () => {
    let updated = null;
    const client = updateClient((row) => {
      updated = row;
      return { data: { ...DB_ROW, ...row }, error: null };
    });
    await start(createMenusRouter({ getAdminClient: () => client }));

    const { status, body } = await send('PATCH', '/menu-baru', { body: { price: 27000, available: false } });
    assert.equal(status, 200);
    assert.deepEqual(updated, { price: 27000, is_available: false });
    assert.equal(body.data.price, 27000);
  });

  it('mengubah nama menu', async () => {
    let updated;
    const client = updateClient((row) => {
      updated = row;
      return { data: { ...DB_ROW, ...row }, error: null };
    });
    await start(createMenusRouter({ getAdminClient: () => client }));
    const { status, body } = await send('PATCH', '/menu-baru', { body: { name: 'Nama Baru' } });
    assert.equal(status, 200);
    assert.deepEqual(updated, { name: 'Nama Baru' });
    assert.equal(body.data.name, 'Nama Baru');
  });

  it('mengubah kategori menu', async () => {
    let updated;
    const client = updateClient((row) => {
      updated = row;
      return { data: { ...DB_ROW, ...row }, error: null };
    });
    await start(createMenusRouter({ getAdminClient: () => client }));
    const { status, body } = await send('PATCH', '/menu-baru', { body: { category: 'tumpeng' } });
    assert.equal(status, 200);
    assert.deepEqual(updated, { category: 'tumpeng' });
    assert.equal(body.data.category, 'tumpeng');
  });

  it('menjawab 404 jika slug tidak ada', async () => {
    await start(createMenusRouter({ getAdminClient: () => updateClient(() => ({ data: null, error: null })) }));
    const { status, body } = await send('PATCH', '/tidak-ada', { body: { price: 27000 } });
    assert.equal(status, 404);
    assert.equal(body.error.code, 'MENU_NOT_FOUND');
  });
});

describe('DELETE /menus/:slug', () => {
  it('menghapus menu dan menjawab 204 tanpa body', async () => {
    await start(createMenusRouter({ getAdminClient: () => deleteClient([{ slug: 'menu-baru' }]) }));
    const res = await fetch(`${baseUrl}/menu-baru`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 204);
    assert.equal(await res.text(), '');
  });

  it('menjawab 404 jika menu tidak ditemukan', async () => {
    await start(createMenusRouter({ getAdminClient: () => deleteClient([]) }));
    const { status, body } = await send('DELETE', '/tidak-ada');
    assert.equal(status, 404);
    assert.equal(body.error.code, 'MENU_NOT_FOUND');
  });
});

describe('cache daftar menu', () => {
  function listClient() {
    const chain = {
      eq() {
        return chain;
      },
      order() {
        return chain;
      },
      then(resolve, reject) {
        return Promise.resolve({ data: [DB_ROW], error: null }).then(resolve, reject);
      },
    };
    return { from: () => ({ select: () => chain }) };
  }

  it('memakai cache publik tanpa Authorization', async () => {
    await start(createMenusRouter({ getClient: listClient }));
    const { status, headers, body } = await send('GET', '/', { auth: false });
    assert.equal(status, 200);
    assert.equal(headers.get('cache-control'), 'public, max-age=60');
    assert.equal(body.meta.count, 1);
  });

  it('memakai no-store saat ada Authorization agar tabel admin segar', async () => {
    await start(createMenusRouter({ getClient: listClient }));
    const { headers } = await send('GET', '/');
    assert.equal(headers.get('cache-control'), 'private, no-store');
  });
});
