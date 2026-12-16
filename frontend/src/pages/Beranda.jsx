import { useState } from 'react';
import Button from '../components/Button.jsx';
import Footer from '../components/Footer.jsx';
import { SiteHeader } from '../components/Header.jsx';
import MenuCard from '../components/MenuCard.jsx';
import DeeBotButton from '../components/DeeBotButton.jsx';
import Faq from '../components/Faq.jsx';
import { formatRupiah, formatTanggal, localISODate } from '../lib/format.js';
import { tanggalMinimal } from '../lib/validation.js';
import { WA_NUMBER } from '../lib/whatsapp.js';
import { useChat } from '../store/chat.jsx';
import { useMenus } from '../store/menus.jsx';

const MAPS_URL = 'https://maps.app.goo.gl/zNDZxu8zsjiJnyMY9';

const JENIS_ACARA =['Arisan', 'Syukuran', 'Rapat kantor', "Jum'at berkah", 'Ulang tahun', 'Lainnya'];

const LANGKAH = [
  ['01', 'Tambah ke keranjang', 'Pilih beberapa menu sekaligus. Jumlah minimum terisi otomatis.'],
  ['02', 'Isi detail acara', 'Nama, nomor WhatsApp, tanggal, jam, dan alamat. Cukup sekali.'],
  ['03', 'Kirim ke WhatsApp', 'Pratinjau pesan tampil di detail acara, lalu kirim ke nomor Dee Kitchen.'],
  ['04', 'Tunggu konfirmasi', 'Pemilik membalas harga akhir, ongkir, dan jadwal antar.'],
];

function CariRekomendasi() {
  const chat = useChat();
  const [form, setForm] = useState({ tanggal: tanggalMinimal(localISODate()), tamu: '50', jenis: 'Arisan' });
  const update = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  function submit(event) {
    event.preventDefault();
    const pesan = `${form.jenis} ${form.tamu} orang, ${formatTanggal(form.tanggal)}. Rekomendasi menunya apa?`;
    chat.openChat(pesan, { autoSend: true });
  }

  return (
    <form className="reco-card" onSubmit={submit}>
      <p className="reco-title">Lagi siapkan acara apa?</p>
      <div className="reco-row">
        <label>
          <span>Tanggal acara</span>
          <input type="date" value={form.tanggal} min={tanggalMinimal(localISODate())} onChange={update('tanggal')} required />
        </label>
        <label>
          <span>Jumlah tamu</span>
          <input type="number" min="1" max="2000" inputMode="numeric" value={form.tamu} onChange={update('tamu')} required />
        </label>
        <label>
          <span>Jenis acara</span>
          <select value={form.jenis} onChange={update('jenis')}>
            {JENIS_ACARA.map((jenis) => (
              <option key={jenis}>{jenis}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary">
          Cek Rekomendasi
        </button>
      </div>
      <p className="reco-hint">Dee Bot menyarankan menu dan porsi, lalu bisa langsung memasukkannya ke keranjang.</p>
    </form>
  );
}

export default function Beranda() {
  const chat = useChat();
  const { status, menus, error, reload } = useMenus();
  const favorit = [...menus.filter((menu) => menu.isPopular), ...menus.filter((menu) => !menu.isPopular)].slice(0, 4);
  const hargaTermurah = menus.length ? Math.min(...menus.map((menu) => menu.price)) : 15000;

  return (
    <div className="page" id="top">
      <p className="info-strip">Pre-order minimal H-2 · Diantar tim Dee Kitchen atau kurir online · Konfirmasi lewat WhatsApp</p>
      <SiteHeader path="/" tagline="homemade with love" />

      <main>
        <section className="hero">
          <div className="hero-text">
            <p className="eyebrow">KATERING RUMAHAN · SEJAK 2020</p>
            <h1 className="hero-title">
              Masakan rumah, <em>disajikan</em> untuk acaramu.
            </h1>
            <p className="hero-lead">
              Nasi box, tumpeng mini, nasi liwet, dan rice bowl dari dapur keluarga Dee Kitchen. Untuk arisan, syukuran, rapat
              kantor, sampai Jum'at berkah.
            </p>
            <p className="badge-harga">Mulai {formatRupiah(hargaTermurah)} per porsi</p>
            <CariRekomendasi />
          </div>
          <div className="hero-visual" aria-hidden="true">
            <img className="hero-arch" src="/images/hero-tumpeng.jpg" alt="" />
            <img className="hero-small" src="/images/hero-ayam-bakar.jpg" alt="" />
            <img className="hero-small" src="/images/hero-nasi-kuning.jpg" alt="" />
          </div>
        </section>

        <div className="menu-strip" aria-hidden="true">
          <div className="menu-strip-track">
            {[...menus, ...menus].map((menu, index) => (
              <span key={`${menu.slug}-${index}`}>
                {menu.name} <span className="strip-star">✺</span>
              </span>
            ))}
          </div>
        </div>

        <section className="section favorit">
          <div className="section-head">
            <div>
              <p className="eyebrow">PALING SERING DIPESAN</p>
              <h2 className="section-title">
                Menu <em>favorit</em>
              </h2>
            </div>
            <Button variant="outline" to="/katalog">
              Lihat semua {menus.length || 9} menu →
            </Button>
          </div>
          {status === 'error' ? (
            <div className="state-box" role="alert">
              <p>{error}</p>
              <Button variant="outline" onClick={reload}>
                Coba lagi
              </Button>
            </div>
          ) : (
            <div className="favorit-grid">
              {status === 'loading'
                ? Array.from({ length: 4 }, (_, index) => <div key={index} className="menu-card skeleton" />)
                : favorit.map((menu) => <MenuCard key={menu.slug} menu={menu} />)}
            </div>
          )}
        </section>

        <section className="cerita" id="cerita-dapur">
          <div className="cerita-text">
            <p className="eyebrow eyebrow-amber">CERITA DAPUR KAMI</p>
            <h2 className="section-title">
              Katering keluarga yang tumbuh dari <em>dapur rumah.</em>
            </h2>
            <p>
              Dee Kitchen hadir sejak 2020 dan menyajikan nasi box, tumpeng mini, nasi liwet, dan rice bowl dengan cita rasa
              rumahan. Pilihan lauk bisa disesuaikan, dan setiap pesanan disiapkan dengan sistem pre-order supaya bahan tetap
              segar.
            </p>
            <dl className="angka">
              <div>
                <dt>2020</dt>
                <dd>mulai memasak</dd>
              </div>
              <div>
                <dt>{menus.length || 9}</dt>
                <dd>menu andalan</dd>
              </div>
              <div>
                <dt>H-2</dt>
                <dd>batas pre-order</dd>
              </div>
            </dl>
          </div>
          <div className="kolase" aria-hidden="true">
            <img src="/images/kolase-1.jpg" alt="" />
            <img src="/images/kolase-2.jpg" alt="" className="kolase-framed" />
            <p className="hand">lauk bisa custom</p>
          </div>
        </section>

        <section className="section cara-pesan" id="cara-pesan">
          <div className="section-head">
            <h2 className="section-title">
              Pesan dalam <em>4 langkah.</em>
            </h2>
            <p className="section-aside">
              Tanpa daftar akun. Kumpulkan menu di keranjang, isi detail acara sekali, lalu kirim lewat WhatsApp.
            </p>
          </div>
          <ol className="langkah">
            {LANGKAH.map(([nomor, judul, isi]) => (
              <li key={nomor}>
                <span className="langkah-no">{nomor}</span>
                <strong>{judul}</strong>
                <p>{isi}</p>
              </li>
            ))}
          </ol>
        </section>

        <Faq />

        <section className="section kontak" id="kontak">
          <div className="kontak-card">
            <div className="kontak-main">
              <h2>Ada acara dalam waktu dekat?</h2>
              <p>Ceritakan kebutuhanmu. Dee Kitchen bantu siapkan hidangan yang pas.</p>
              <div className="kontak-actions">
                <Button variant="whatsapp" href={`https://wa.me/${WA_NUMBER}`} target="_blank" rel="noreferrer">
                  Chat WhatsApp
                </Button>
                <Button variant="outline" onClick={() => chat.openChat()} aria-haspopup="dialog">
                  Tanya Dee Bot
                </Button>
              </div>
            </div>
            <dl className="kontak-info">
              <div>
                <dt>WHATSAPP</dt>
                <dd>+62 812-1986-6980</dd>
              </div>
              <div>
                <dt>INSTAGRAM</dt>
                <dd>
                  <a className="kontak-link" href="https://instagram.com/dee_kitchen24" target="_blank" rel="noreferrer">
                    @dee_kitchen24
                  </a>
                </dd>
              </div>
              <div>
                <dt>ALAMAT</dt>
                <dd>
                  <address className="kontak-alamat">
                    Legenda Wisata, Jl. Zona Vivaldi No. M10 No. 11, Wanaherang, Gunung Putri, Kab. Bogor 16965
                  </address>
                  <a className="link-orange" href={MAPS_URL} target="_blank" rel="noreferrer">
                    Buka di Google Maps
                  </a>
                </dd>
              </div>
              <div>
                <dt>PENGANTARAN</dt>
                <dd>Area sekitar, sesuai konfirmasi</dd>
              </div>
            </dl>
          </div>
        </section>
      </main>

      <Footer />
      <DeeBotButton />
    </div>
  );
}
