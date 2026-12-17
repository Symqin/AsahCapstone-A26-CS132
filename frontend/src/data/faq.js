// Isi FAQ di Beranda. Ubah teks di sini saja; tampilannya ada di components/Faq.jsx.
// Pakai hanya fakta dari pemilik atau keputusan tim (docs/catatan-asumsi.md bagian 1).
// - {minimum} diganti otomatis dengan minimum order terkecil dari data menu.
// - aksi: 'deebot' menambahkan tautan "Tanya Dee Bot" di akhir jawaban.

export const FAQ = [
  {
    judul: 'Pemesanan',
    items: [
      {
        q: 'Berapa minimal pesanan?',
        a: 'Minimal {minimum} porsi per menu. Saat menekan "+ Tambah", jumlah minimum langsung terisi di keranjang.',
      },
      {
        q: 'Paling lambat pesan kapan?',
        a: 'Pre-order paling lambat H-2 sebelum acara. Untuk acara yang lebih mendadak, tanyakan dulu ke pemilik lewat WhatsApp.',
      },
      {
        q: 'Apakah pesanan bisa dibatalkan?',
        a: 'Bisa, paling lambat H+1 setelah pesanan dikirim ke WhatsApp. Sampaikan pembatalan langsung ke pemilik lewat WhatsApp.',
      },
      {
        q: 'Bisa pesan dalam jumlah besar?',
        a: 'Bisa. Dapur Dee Kitchen melayani sampai sekitar 200 porsi per hari untuk semua pesanan. Untuk pesanan besar atau tanggal yang ramai, cek ketersediaan dulu ke pemilik lewat WhatsApp.',
      },
      {
        q: 'Lauknya bisa diganti atau disesuaikan?',
        a: 'Bisa. Tulis permintaanmu di kolom catatan saat mengisi detail acara, atau tanyakan lewat WhatsApp. Kalau bahan diganti, misalnya ayam jadi daging, ada tambahan biaya yang dihitung pemilik.',
      },
      {
        q: 'Perlu daftar akun dulu?',
        a: 'Tidak perlu. Pilih menu, isi detail acara sekali, lalu kirim ringkasan pesanan ke WhatsApp.',
      },
    ],
  },
  {
    judul: 'Pembayaran',
    items: [
      {
        q: 'Bagaimana cara bayarnya?',
        a: 'Pembayaran bisa tunai atau transfer bank. Konfirmasi dulu pesananmu ke pemilik lewat WhatsApp sebelum membayar.',
      },
      {
        q: 'Bisa bayar DP dulu?',
        a: 'Bisa. Bayar DP 50% dari total pesanan lebih dulu, sisanya dilunasi sesuai kesepakatan dengan pemilik.',
      },
    ],
  },
  {
    judul: 'Pengantaran & bantuan',
    items: [
      {
        q: 'Apakah pesanan bisa diantar?',
        a: 'Bisa. Dapur Dee Kitchen ada di Legenda Wisata, Gunung Putri, Bogor. Area sekitar seperti Legenda Wisata dan Kota Wisata diantar langsung oleh tim Dee Kitchen, sedangkan lokasi yang lebih jauh dikirim lewat kurir online. Ongkos kirim dikonfirmasi pemilik.',
      },
      {
        q: 'Bingung pilih menu untuk acara?',
        a: 'Ceritakan jenis acara dan jumlah tamu ke Dee Bot. Dee Bot menyarankan menu dan porsinya, lalu bisa langsung dimasukkan ke keranjang.',
        aksi: 'deebot',
      },
    ],
  },
];

export function isiJawaban(teks, { minimum }) {
  return teks.replaceAll('{minimum}', String(minimum));
}
