import { addDays, localISODate } from './format.js';

export function tanggalMinimal(today = localISODate()) {
  return addDays(today, 2);
}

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

// Gabung error lokal dengan error dari server. Error server yang sudah dibersihkan
// (undefined/kosong) tidak boleh menimpa error lokal pada kolom yang sama.
export function gabungError(lokal, dariApi = {}) {
  const hasil = { ...lokal };
  for (const [key, pesan] of Object.entries(dariApi)) if (pesan) hasil[key] = pesan;
  return hasil;
}

export function errorDariApi(details = []) {
  const errors = {};
  for (const detail of details) {
    const field = String(detail.field ?? '').split('.')[0];
    if (field && !errors[field]) errors[field] = detail.message;
  }
  return errors;
}
