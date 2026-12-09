import { addDays, localISODate } from './format.js';

export function tanggalMinimal(today = localISODate()) {
  return addDays(today, 2);
}

/** Validasi detail acara (docs/CLAUDE.md §7.4). Mengembalikan { field: pesan }. */
export function validasiDetailAcara(form, today = localISODate()) {
  const errors = {};
  const nama = form.customerName?.trim() ?? '';
  if (nama.length < 2) errors.customerName = 'Isi nama pemesan, minimal 2 huruf.';

  const digit = (form.customerPhone ?? '').replace(/\D/g, '');
  if (!digit) errors.customerPhone = 'Wajib diisi supaya Dee Kitchen bisa membalas.';
  else if (digit.length < 9) errors.customerPhone = 'Nomor WhatsApp minimal 9 digit.';

  if (!form.eventDate) errors.eventDate = 'Pilih tanggal acara.';
  else if (form.eventDate < tanggalMinimal(today)) errors.eventDate = 'Pre-order paling lambat H-2. Pilih tanggal yang lebih jauh.';

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.eventTime ?? '')) errors.eventTime = 'Pilih jam acara.';

  if (form.fulfillment === 'delivery' && !form.address?.trim()) {
    errors.address = 'Alamat wajib diisi kalau pesanan diantar.';
  }
  return errors;
}

/** Ubah details API (field: "customerPhone", "items.0.quantity") ke error per field form. */
export function errorDariApi(details = []) {
  const errors = {};
  for (const detail of details) {
    const field = String(detail.field ?? '').split('.')[0];
    if (field && !errors[field]) errors[field] = detail.message;
  }
  return errors;
}
