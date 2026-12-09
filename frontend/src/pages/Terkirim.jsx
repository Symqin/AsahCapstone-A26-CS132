import { useState } from 'react';
import Button from '../components/Button.jsx';
import { SimpleHeader } from '../components/Header.jsx';
import { Link } from '../lib/router.jsx';
import { SENT_KEY } from './DetailAcara.jsx';

function loadSent() {
  try {
    return JSON.parse(window.sessionStorage.getItem(SENT_KEY) ?? 'null');
  } catch {
    return null;
  }
}

const LANGKAH = [
  ['Kirim pesan di WhatsApp', 'Kalau WhatsApp belum terbuka, pakai tombol di bawah.'],
  ['Tunggu konfirmasi pemilik', 'Harga akhir, ongkir, dan ketersediaan jadwal.'],
  ['Pesanan disiapkan', 'Dimasak sesuai jadwal, lalu diantar atau diambil.'],
];

export default function Terkirim() {
  const [sent] = useState(loadSent);
  const [copied, setCopied] = useState('');

  async function salin() {
    try {
      await navigator.clipboard.writeText(sent.message);
      setCopied('Pesan tersalin.');
    } catch {
      setCopied('Gagal menyalin. Salin manual dari WhatsApp.');
    }
  }

  return (
    <div className="page">
      <SimpleHeader />
      <main className="terkirim">
        <div className="terkirim-check">
          <img src="/icons/check.svg" alt="" width="46" height="46" />
        </div>
        <h1 className="terkirim-title">
          Pesananmu sudah dibuka di <em>WhatsApp</em>
        </h1>
        <p className="terkirim-lead">
          Tekan kirim di WhatsApp. Bu Dee akan membalas harga akhir, ongkir, dan jadwal antar.
          <br />
          Keranjangmu sudah dikosongkan.
        </p>
        <ol className="terkirim-steps">
          {LANGKAH.map(([judul, isi], index) => (
            <li key={judul}>
              <span className="langkah-no">{index + 1}</span>
              <div>
                <strong>{judul}</strong>
                <p>{isi}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="terkirim-actions">
          {sent ? (
            <>
              <Button variant="whatsapp" href={sent.whatsappUrl} target="_blank" rel="noreferrer">
                Buka WhatsApp lagi
              </Button>
              <Button variant="outline" onClick={salin}>
                Salin pesan
              </Button>
            </>
          ) : null}
          <Link to="/" className="link-orange">
            Kembali ke beranda
          </Link>
        </div>
        <p className="sr-status" role="status">
          {copied}
        </p>
        <p className="hand terkirim-hand">terima kasih sudah pesan ✿</p>
      </main>
    </div>
  );
}
