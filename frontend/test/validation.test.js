import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gabungError, validasiDetailAcara } from '../src/lib/validation.js';

const HARI_INI = '2026-12-17';
const form = (isi) => ({ customerName: '', customerPhone: '', eventDate: '', eventTime: '', fulfillment: 'delivery', address: '', ...isi });

test('nama 1 huruf dan nomor 4 digit ditolak', () => {
  const e = validasiDetailAcara(form({ customerName: 'A', customerPhone: '0812' }), HARI_INI);
  assert.equal(e.customerName, 'Isi nama pemesan, minimal 2 huruf.');
  assert.equal(e.customerPhone, 'Nomor WhatsApp minimal 9 digit.');
});

test('error server yang sudah dibersihkan tidak menimpa error lokal (bug TC-08)', () => {
  const lokal = validasiDetailAcara(form({ customerName: 'A', customerPhone: '0812' }), HARI_INI);
  const gabung = gabungError(lokal, { customerName: undefined, customerPhone: undefined });
  assert.equal(gabung.customerName, 'Isi nama pemesan, minimal 2 huruf.');
  assert.equal(gabung.customerPhone, 'Nomor WhatsApp minimal 9 digit.');
});

test('error dari server tetap ditampilkan bila ada', () => {
  const gabung = gabungError({}, { items: 'Menu tidak tersedia.', customerName: '' });
  assert.deepEqual(gabung, { items: 'Menu tidak tersedia.' });
});
