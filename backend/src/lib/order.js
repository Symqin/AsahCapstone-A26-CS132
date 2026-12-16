import { ApiError } from './ApiError.js';
import { SLUG_PATTERN } from './menuInput.js';

export const MAX_ITEMS = 20;
const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FULFILLMENTS = new Set(['pickup', 'delivery']);
const ribuan = new Intl.NumberFormat('id-ID');

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Satu baris saja supaya isian pelanggan tidak bisa menyisipkan baris palsu di pesan.
function singleLine(value) {
  return value.replace(/\s+/g, ' ').trim();
}

export function formatRupiah(amount) {
  return `Rp${ribuan.format(Math.round(amount))}`;
}

export function todayWIB(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function isRealDate(isoDate) {
  if (!DATE_PATTERN.test(isoDate)) return false;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function formatTanggal(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function normalizePhone(phone) {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

function checkText(value, field, { min = 0, max, required, label }, details) {
  if (value === undefined || value === null) {
    if (required) details.push({ field, message: `${label} wajib diisi.` });
    return null;
  }
  if (typeof value !== 'string') {
    details.push({ field, message: `${label} harus berupa teks.` });
    return null;
  }
  const text = singleLine(value);
  if (required && !text) {
    details.push({ field, message: `${label} wajib diisi.` });
    return null;
  }
  if (text.length < min) {
    details.push({ field, message: `${label} minimal ${min} karakter.` });
    return null;
  }
  if (value.length > max) {
    details.push({ field, message: `${label} maksimal ${max} karakter.` });
    return null;
  }
  return text || null;
}

function checkPhone(value, details) {
  if (typeof value !== 'string' || !value.trim()) {
    details.push({ field: 'customerPhone', message: 'Nomor WhatsApp wajib diisi.' });
    return null;
  }
  if (value.length > 20) {
    details.push({ field: 'customerPhone', message: 'Nomor WhatsApp maksimal 20 karakter.' });
    return null;
  }
  const phone = normalizePhone(value);
  if (phone.length < 9) {
    details.push({ field: 'customerPhone', message: 'Nomor WhatsApp minimal 9 digit.' });
    return null;
  }
  return phone;
}

function checkItems(value, details) {
  if (!Array.isArray(value) || value.length === 0) {
    details.push({ field: 'items', message: 'Pesanan minimal berisi 1 menu.' });
    return null;
  }
  if (value.length > MAX_ITEMS) {
    details.push({ field: 'items', message: `Pesanan maksimal ${MAX_ITEMS} menu.` });
    return null;
  }

  const seen = new Set();
  const items = [];
  value.forEach((item, index) => {
    const field = `items.${index}`;
    if (!isObject(item)) {
      details.push({ field, message: 'Item pesanan tidak valid.' });
      return;
    }
    const { slug, quantity } = item;
    if (typeof slug !== 'string' || slug.length > 60 || !SLUG_PATTERN.test(slug)) {
      details.push({ field: `${field}.slug`, message: 'Kode menu tidak valid.' });
      return;
    }
    if (seen.has(slug)) {
      details.push({ field: `${field}.slug`, message: 'Menu ini sudah ada di pesanan.' });
      return;
    }
    seen.add(slug);
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      details.push({ field: `${field}.quantity`, message: 'Jumlah harus bilangan bulat minimal 1.' });
      return;
    }
    items.push({ index, slug, quantity });
  });
  return items;
}

/**
 * Validasi bentuk request. Mengembalikan pesanan bersih dan semua pelanggaran
 * yang tidak membutuhkan data katalog. Harga dari klien tidak pernah dibaca.
 */
export function parseOrderRequest(body, today = todayWIB()) {
  if (!isObject(body)) {
    throw new ApiError(400, 'BAD_REQUEST', 'Body harus berupa objek JSON.');
  }

  const details = [];
  const customerName = checkText(body.customerName, 'customerName', { min: 2, max: 60, required: true, label: 'Nama pemesan' }, details);
  const customerPhone = checkPhone(body.customerPhone, details);
  const items = checkItems(body.items, details);

  let eventDate = null;
  if (typeof body.eventDate !== 'string' || !isRealDate(body.eventDate)) {
    details.push({ field: 'eventDate', message: 'Pilih tanggal acara yang valid.' });
  } else if (body.eventDate < addDays(today, 2)) {
    details.push({ field: 'eventDate', message: 'Pre-order paling lambat H-2. Pilih tanggal yang lebih jauh.' });
  } else {
    eventDate = body.eventDate;
  }

  let eventTime = null;
  if (typeof body.eventTime !== 'string' || !TIME_PATTERN.test(body.eventTime)) {
    details.push({ field: 'eventTime', message: 'Pilih jam acara (format HH:mm).' });
  } else {
    eventTime = body.eventTime;
  }

  let fulfillment = null;
  if (!FULFILLMENTS.has(body.fulfillment)) {
    details.push({ field: 'fulfillment', message: 'Pilih diantar atau ambil sendiri.' });
  } else {
    fulfillment = body.fulfillment;
  }

  let address = null;
  if (fulfillment === 'delivery') {
    address = checkText(body.address, 'address', { max: 200, required: true, label: 'Alamat pengantaran' }, details);
  } else if (body.address !== undefined && body.address !== null && typeof body.address !== 'string') {
    details.push({ field: 'address', message: 'Alamat harus berupa teks.' });
  }

  const notes = checkText(body.notes, 'notes', { max: 200, required: false, label: 'Catatan' }, details);

  return {
    order: { customerName, customerPhone, items, eventDate, eventTime, fulfillment, address, notes },
    details,
  };
}

/**
 * Cocokkan item dengan katalog server. Menu tidak ada -> 404, tidak tersedia -> 409.
 * Aturan jumlah ditambahkan ke details agar dikirim sekaligus dengan pelanggaran lain.
 */
export function priceItems(items, menuRows, details) {
  const bySlug = new Map(menuRows.map((row) => [row.slug, row]));

  const missing = items.filter((item) => !bySlug.has(item.slug));
  if (missing.length) {
    throw new ApiError(404, 'MENU_NOT_FOUND', 'Ada menu di keranjang yang sudah tidak ada. Hapus dari keranjang lalu coba lagi.', missing.map((item) => ({
      field: `items.${item.index}.slug`,
      message: 'Menu tidak ditemukan.',
    })));
  }

  const unavailable = items.filter((item) => !bySlug.get(item.slug).is_available);
  if (unavailable.length) {
    const names = unavailable.map((item) => bySlug.get(item.slug).name).join(', ');
    throw new ApiError(409, 'MENU_UNAVAILABLE', `${names} sedang tidak tersedia. Hapus dari keranjang lalu coba lagi.`, unavailable.map((item) => ({
      field: `items.${item.index}.slug`,
      message: `${bySlug.get(item.slug).name} sedang tidak tersedia.`,
    })));
  }

  return items.map((item) => {
    const menu = bySlug.get(item.slug);
    const minimum = menu.min_qty;
    const unit = menu.unit;
    if (item.quantity < minimum) {
      details.push({ field: `items.${item.index}.quantity`, message: `Minimal pesan ${menu.name} ${minimum} ${unit}.` });
    } else if (minimum >= 20 && item.quantity % 5 !== 0) {
      details.push({ field: `items.${item.index}.quantity`, message: `Jumlah ${menu.name} harus kelipatan 5 ${unit}.` });
    }
    return {
      slug: menu.slug,
      name: menu.name,
      unit,
      quantity: item.quantity,
      unitPrice: menu.price,
      subtotal: menu.price * item.quantity,
    };
  });
}

// Format sama persis dengan pratinjau di frontend (frontend/src/lib/whatsapp.js).
export function buildMessage({ lines, total, order }) {
  const daftar = lines.map(
    (line, index) => `${index + 1}. ${line.name} × ${line.quantity} ${line.unit} = ${formatRupiah(line.subtotal)}`,
  );
  const pengambilan = order.fulfillment === 'delivery' ? `Diantar ke ${order.address}` : 'Ambil sendiri';
  const baris = [
    'Halo Dee Kitchen, saya mau pesan:',
    '',
    ...daftar,
    '',
    `Estimasi total: ${formatRupiah(total)}`,
    '',
    `Nama: ${order.customerName}`,
    `WhatsApp: ${order.customerPhone}`,
    `Tanggal acara: ${formatTanggal(order.eventDate)}, ${order.eventTime.replace(':', '.')} WIB`,
    `Pengambilan: ${pengambilan}`,
  ];
  if (order.notes) baris.push(`Catatan: ${order.notes}`);
  baris.push('', 'Mohon konfirmasi ketersediaan, harga akhir, dan ongkos kirimnya. Terima kasih.');
  return baris.join('\n');
}

export function buildWhatsappUrl(number, message) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function validationError(details) {
  return new ApiError(422, 'VALIDATION_ERROR', 'Ada isian yang perlu diperbaiki.', details);
}
