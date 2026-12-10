import { formatJam, formatRupiah, formatTanggal } from './format.js';

export const WA_NUMBER = import.meta.env?.VITE_WA_NUMBER ?? '6281219866980';

export function normalisasiNomor(phone) {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

export function susunPesan({ lines, total, form }) {
  const daftar = lines.map(
    (line, index) =>
      `${index + 1}. ${line.name} × ${line.quantity} ${line.unit} = ${formatRupiah(line.subtotal)}`,
  );
  const tanggal = form.eventDate ? formatTanggal(form.eventDate) : '-';
  const jam = form.eventTime ? `, ${formatJam(form.eventTime)} WIB` : '';
  const pengambilan =
    form.fulfillment === 'delivery'
      ? `Diantar ke ${form.address?.trim() || '-'}`
      : 'Ambil sendiri';

  const baris = [
    'Halo Dee Kitchen, saya mau pesan:',
    '',
    ...daftar,
    '',
    `Estimasi total: ${formatRupiah(total)}`,
    '',
    `Nama: ${form.customerName?.trim() || '-'}`,
    `WhatsApp: ${normalisasiNomor(form.customerPhone) || '-'}`,
    `Tanggal acara: ${tanggal}${jam}`,
    `Pengambilan: ${pengambilan}`,
  ];
  if (form.notes?.trim()) baris.push(`Catatan: ${form.notes.trim()}`);
  baris.push('', 'Mohon konfirmasi ketersediaan, harga akhir, dan ongkos kirimnya. Terima kasih.');
  return baris.join('\n');
}

export function waUrl(message, number = WA_NUMBER) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
