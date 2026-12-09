const ribuan = new Intl.NumberFormat('id-ID');

/** 25000 -> "Rp25.000" (tanpa spasi, titik ribuan). */
export function formatRupiah(amount) {
  return `Rp${ribuan.format(Math.round(amount))}`;
}

/**
 * Tanggal lokal WIB dalam format YYYY-MM-DD. Jangan pakai toISOString(),
 * karena itu UTC dan bergeser sehari setelah 17.00 WIB.
 */
export function localISODate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Tambah n hari ke tanggal "YYYY-MM-DD" tanpa terpengaruh zona waktu. */
export function addDays(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

/** "2026-12-12" -> "Sabtu, 12 Desember 2026". */
export function formatTanggal(isoDate) {
  if (!isoDate) return '';
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** "11:00" -> "11.00". */
export function formatJam(time) {
  return time ? time.replace(':', '.') : '';
}

export function hargaSatuan(menu) {
  return `${formatRupiah(menu.price)} / ${menu.priceUnit}`;
}

export function keteranganMinimum(menu) {
  return menu.minimumOrder > 1 ? `min. ${menu.minimumOrder} ${menu.priceUnit}` : 'bisa satuan';
}
