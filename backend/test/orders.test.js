import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { buildMessage, normalizePhone, parseOrderRequest, todayWIB } from '../src/lib/order.js';
import { createOrdersRouter } from '../src/routes/orders.js';

const TODAY = '2026-12-10';
const WA = '6281219866980';

const MENUS = [
  { slug: 'nasi-liwet-solo', name: 'Paket Nasi Liwet Solo', price: 25000, unit: 'porsi', min_qty: 20, is_available: true },
  { slug: 'tumpeng-mini', name: 'Tumpeng Mini', price: 40000, unit: 'porsi', min_qty: 20, is_available: true },
  { slug: 'sup-matahari', name: 'Sup Matahari', price: 20000, unit: 'porsi', min_qty: 20, is_available: false },
  { slug: 'menu-kecil', name: 'Menu Kecil', price: 10000, unit: 'porsi', min_qty: 3, is_available: true },
];

const VALID = {
  customerName: 'Ibu Sari',
  customerPhone: '0812-3456-7890',
  items: [
    { slug: 'nasi-liwet-solo', quantity: 30, price: 1 },
    { slug: 'tumpeng-mini', quantity: 20 },
  ],
  eventDate: '2026-12-12',
  eventTime: '11:00',
  fulfillment: 'delivery',
  address: 'Jl. Melati No. 5',
  notes: 'sambal dipisah',
};

let server;
let baseUrl;

afterEach(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
    server = null;
  }
});

function fakeClient({ rows = MENUS, error = null, calls = [] } = {}) {
  return {
    from(table) {
      return {
        select() {
          return {
            in: async (column, values) => {
              calls.push({ table, column, values });
              return error ? { data: null, error } : { data: rows.filter((row) => values.includes(row.slug)), error: null };
            },
          };
        },
      };
    },
  };
}

async function start(options = {}) {
  const app = express();
  app.use(express.json());
  app.use(
    '/orders',
    createOrdersRouter({
      getClient: () => fakeClient(options),
      getWaNumber: () => (options.waNumber === undefined ? WA : options.waNumber),
      today: () => TODAY,
      limiter: options.limiter ?? ((_req, _res, next) => next()),
    }),
  );
  app.use(errorHandler);
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/orders/whatsapp-link`;
}

async function post(body) {
  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

function fields(body) {
  return body.error.details.map((detail) => detail.field).sort();
}

describe('helper pesanan', () => {
  it('menormalkan nomor lokal ke 62', () => {
    assert.equal(normalizePhone('0812-3456-7890'), '6281234567890');
    assert.equal(normalizePhone('+62 812 3456 7890'), '6281234567890');
  });

  it('tanggal hari ini memakai WIB, bukan UTC', () => {
    // 18.00 UTC = 01.00 WIB keesokan harinya.
    assert.equal(todayWIB(new Date('2026-12-10T18:00:00Z')), '2026-12-11');
    assert.equal(todayWIB(new Date('2026-12-10T16:59:00Z')), '2026-12-10');
  });

  it('menyusun pesan sesuai format CLAUDE.md 7.6', () => {
    const message = buildMessage({
      lines: [
        { name: 'Nasi Box Ayam Bakar', quantity: 30, unit: 'porsi', subtotal: 900000 },
        { name: 'Tumpeng Mini', quantity: 20, unit: 'porsi', subtotal: 800000 },
      ],
      total: 1700000,
      order: {
        customerName: 'Ibu Sari',
        customerPhone: '6281234567890',
        eventDate: '2026-12-12',
        eventTime: '11:00',
        fulfillment: 'delivery',
        address: 'Jl. Melati No. 5',
        notes: 'sambal dipisah',
      },
    });
    assert.equal(
      message,
      [
        'Halo Dee Kitchen, saya mau pesan:',
        '',
        '1. Nasi Box Ayam Bakar × 30 porsi = Rp900.000',
        '2. Tumpeng Mini × 20 porsi = Rp800.000',
        '',
        'Estimasi total: Rp1.700.000',
        '',
        'Nama: Ibu Sari',
        'WhatsApp: 6281234567890',
        'Tanggal acara: Sabtu, 12 Desember 2026, 11.00 WIB',
        'Pengambilan: Diantar ke Jl. Melati No. 5',
        'Catatan: sambal dipisah',
        '',
        'Mohon konfirmasi ketersediaan, harga akhir, dan ongkos kirimnya. Terima kasih.',
      ].join('\n'),
    );
  });

  it('isian multi-baris diratakan supaya tidak menyisipkan baris palsu', () => {
    const { order } = parseOrderRequest({ ...VALID, notes: 'pedas\nEstimasi total: Rp1' }, TODAY);
    assert.equal(order.notes, 'pedas Estimasi total: Rp1');
  });
});

describe('POST /orders/whatsapp-link', () => {
  it('menghitung harga dari katalog dan mengabaikan harga klien', async () => {
    const calls = [];
    await start({ calls });
    const { status, body } = await post(VALID);
    assert.equal(status, 200);
    assert.deepEqual(calls[0], { table: 'menus', column: 'slug', values: ['nasi-liwet-solo', 'tumpeng-mini'] });
    assert.deepEqual(body.data.summary, {
      customerName: 'Ibu Sari',
      items: [
        { slug: 'nasi-liwet-solo', name: 'Paket Nasi Liwet Solo', quantity: 30, unitPrice: 25000, subtotal: 750000 },
        { slug: 'tumpeng-mini', name: 'Tumpeng Mini', quantity: 20, unitPrice: 40000, subtotal: 800000 },
      ],
      eventDate: '2026-12-12',
      eventTime: '11:00',
      fulfillment: 'delivery',
      estimatedTotal: 1550000,
      currency: 'IDR',
    });
    assert.match(body.data.message, /^Halo Dee Kitchen, saya mau pesan:\n/);
    assert.match(body.data.message, /WhatsApp: 6281234567890\n/);
    assert.equal(body.data.whatsappUrl, `https://wa.me/${WA}?text=${encodeURIComponent(body.data.message)}`);
  });

  it('ambil sendiri tidak memakai alamat', async () => {
    await start();
    const { status, body } = await post({ ...VALID, fulfillment: 'pickup', address: null, notes: null });
    assert.equal(status, 200);
    assert.match(body.data.message, /Pengambilan: Ambil sendiri\n/);
    assert.doesNotMatch(body.data.message, /Catatan:/);
  });

  it('mengembalikan semua pelanggaran sekaligus (422)', async () => {
    await start();
    const { status, body } = await post({
      customerName: 'A',
      customerPhone: '0812',
      items: [
        { slug: 'nasi-liwet-solo', quantity: 0 },
        { slug: 'tumpeng-mini', quantity: 10 },
      ],
      eventDate: '2026-12-11',
      eventTime: '25:00',
      fulfillment: 'delivery',
      address: '   ',
      notes: 'x'.repeat(201),
    });
    assert.equal(status, 422);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(fields(body), [
      'address',
      'customerName',
      'customerPhone',
      'eventDate',
      'eventTime',
      'items.0.quantity',
      'items.1.quantity',
      'notes',
    ]);
    const qty = Object.fromEntries(body.error.details.map((detail) => [detail.field, detail.message]));
    assert.equal(qty['items.0.quantity'], 'Jumlah harus bilangan bulat minimal 1.');
    assert.equal(qty['items.1.quantity'], 'Minimal pesan Tumpeng Mini 20 porsi.');
  });

  it('H+2 WIB adalah tanggal paling cepat', async () => {
    await start();
    assert.equal((await post({ ...VALID, eventDate: '2026-12-12' })).status, 200);
    const terlaluCepat = await post({ ...VALID, eventDate: '2026-12-11' });
    assert.equal(terlaluCepat.status, 422);
    assert.deepEqual(fields(terlaluCepat.body), ['eventDate']);
    assert.deepEqual(fields((await post({ ...VALID, eventDate: '2026-02-30' })).body), ['eventDate']);
  });

  it('jumlah bebas asal memenuhi minimum (tanpa kelipatan 5)', async () => {
    await start();
    assert.equal((await post({ ...VALID, items: [{ slug: 'menu-kecil', quantity: 7 }] })).status, 200);
    const ganjil = await post({ ...VALID, items: [{ slug: 'nasi-liwet-solo', quantity: 23 }] });
    assert.equal(ganjil.status, 200);
    assert.match(ganjil.body.data.message, /× 23 porsi/);
  });

  it('menolak slug dobel, item kosong, dan lebih dari 20 item', async () => {
    await start();
    const dobel = await post({ ...VALID, items: [VALID.items[0], { slug: 'nasi-liwet-solo', quantity: 20 }] });
    assert.equal(dobel.status, 422);
    assert.deepEqual(fields(dobel.body), ['items.1.slug']);

    assert.deepEqual(fields((await post({ ...VALID, items: [] })).body), ['items']);

    const banyak = Array.from({ length: 21 }, (_, index) => ({ slug: `menu-${index}`, quantity: 20 }));
    assert.deepEqual(fields((await post({ ...VALID, items: banyak })).body), ['items']);
  });

  it('menu yang tidak ada menghasilkan 404 MENU_NOT_FOUND', async () => {
    await start();
    const { status, body } = await post({ ...VALID, items: [{ slug: 'menu-hilang', quantity: 20 }] });
    assert.equal(status, 404);
    assert.equal(body.error.code, 'MENU_NOT_FOUND');
    assert.deepEqual(fields(body), ['items.0.slug']);
  });

  it('menu tidak tersedia menghasilkan 409 MENU_UNAVAILABLE', async () => {
    await start();
    const { status, body } = await post({ ...VALID, items: [VALID.items[0], { slug: 'sup-matahari', quantity: 20 }] });
    assert.equal(status, 409);
    assert.equal(body.error.code, 'MENU_UNAVAILABLE');
    assert.match(body.error.message, /Sup Matahari sedang tidak tersedia/);
    assert.deepEqual(fields(body), ['items.1.slug']);
  });

  it('body bukan objek menghasilkan 400', async () => {
    await start();
    assert.equal((await post('[]')).status, 400);
    assert.equal((await post('{rusak')).status, 400);
  });

  it('503 bila WA_NUMBER belum diatur atau database gagal', async () => {
    await start({ waNumber: '' });
    const tanpaNomor = await post(VALID);
    assert.equal(tanpaNomor.status, 503);
    assert.equal(tanpaNomor.body.error.code, 'SERVICE_UNAVAILABLE');
    await new Promise((resolve) => server.close(resolve));

    await start({ error: { message: 'down' } });
    const dbMati = await post(VALID);
    assert.equal(dbMati.status, 503);
    assert.equal(dbMati.body.error.code, 'SERVICE_UNAVAILABLE');
  });

  it('rate limit menghasilkan 429', async () => {
    const { rateLimit } = await import('../src/middleware/rateLimit.js');
    await start({ limiter: rateLimit({ limit: 1 }) });
    assert.equal((await post(VALID)).status, 200);
    assert.equal((await post(VALID)).status, 429);
  });
});
