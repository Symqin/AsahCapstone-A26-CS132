import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, formatJam, formatRupiah, formatTanggal, localISODate } from '../src/lib/format.js';
import { errorDariApi, tanggalMinimal, validasiDetailAcara } from '../src/lib/validation.js';
import { normalisasiNomor, susunPesan, waUrl } from '../src/lib/whatsapp.js';

test('formatRupiah memakai titik ribuan tanpa spasi', () => {
  assert.equal(formatRupiah(25000), 'Rp25.000');
  assert.equal(formatRupiah(1080000), 'Rp1.080.000');
  assert.equal(formatRupiah(0), 'Rp0');
});

test('localISODate memakai tanggal WIB, bukan UTC', () => {
  // 18.30 WIB = 11.30 UTC; 23.30 WIB = 16.30 UTC masih tanggal yang sama.
  assert.equal(localISODate(new Date('2026-12-09T16:30:00Z')), '2026-12-09');
  // 01.00 WIB tanggal 10 = 18.00 UTC tanggal 9.
  assert.equal(localISODate(new Date('2026-12-09T18:00:00Z')), '2026-12-10');
});

test('addDays dan tanggalMinimal H+2', () => {
  assert.equal(addDays('2026-12-30', 2), '2027-01-01');
  assert.equal(tanggalMinimal('2026-12-09'), '2026-12-11');
});

test('formatTanggal dan formatJam', () => {
  assert.equal(formatTanggal('2026-12-12'), 'Sabtu, 12 Desember 2026');
  assert.equal(formatJam('11:00'), '11.00');
});

const formValid = {
  customerName: 'Ibu Sari',
  customerPhone: '0812-3456-7890',
  eventDate: '2026-12-12',
  eventTime: '11:00',
  fulfillment: 'delivery',
  address: 'Jl. Melati No. 5',
  notes: '',
};

test('validasi detail acara lolos untuk isian benar', () => {
  assert.deepEqual(validasiDetailAcara(formValid, '2026-12-09'), {});
});

test('validasi menandai semua field yang salah sekaligus', () => {
  const errors = validasiDetailAcara(
    { ...formValid, customerName: '', customerPhone: '0812', eventDate: '2026-12-10', eventTime: '25:00', address: ' ' },
    '2026-12-09',
  );
  assert.deepEqual(Object.keys(errors).sort(), ['address', 'customerName', 'customerPhone', 'eventDate', 'eventTime']);
});

test('alamat tidak wajib untuk ambil sendiri', () => {
  assert.deepEqual(validasiDetailAcara({ ...formValid, fulfillment: 'pickup', address: '' }, '2026-12-09'), {});
});

test('errorDariApi memetakan details server ke field form', () => {
  assert.deepEqual(
    errorDariApi([
      { field: 'customerPhone', message: 'Nomor WhatsApp minimal 9 digit.' },
      { field: 'items.0.quantity', message: 'Minimal 20 porsi.' },
    ]),
    { customerPhone: 'Nomor WhatsApp minimal 9 digit.', items: 'Minimal 20 porsi.' },
  );
});

test('susunPesan mengikuti format §7.6', () => {
  const lines = [
    { name: 'Nasi Box Ayam Bakar', quantity: 30, unit: 'porsi', subtotal: 900000 },
    { name: 'Tumpeng Mini', quantity: 2, unit: 'pcs', subtotal: 80000 },
  ];
  const pesan = susunPesan({ lines, total: 980000, form: { ...formValid, notes: 'sambal dipisah' } });
  assert.equal(
    pesan,
    [
      'Halo Dee Kitchen, saya mau pesan:',
      '',
      '1. Nasi Box Ayam Bakar × 30 porsi = Rp900.000',
      '2. Tumpeng Mini × 2 pcs = Rp80.000',
      '',
      'Estimasi total: Rp980.000',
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
  const pickup = susunPesan({ lines, total: 980000, form: { ...formValid, fulfillment: 'pickup' } });
  assert.match(pickup, /Pengambilan: Ambil sendiri\n/);
  assert.doesNotMatch(pickup, /Catatan/);
});

test('waUrl meng-encode pesan sekali dan nomor 08 jadi 62', () => {
  assert.equal(normalisasiNomor('0812 3456 7890'), '6281234567890');
  assert.equal(waUrl('a b\nc', '62811'), 'https://wa.me/62811?text=a%20b%0Ac');
});
