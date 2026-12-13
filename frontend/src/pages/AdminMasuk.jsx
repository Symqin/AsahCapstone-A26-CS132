import { useEffect, useState } from 'react';
import Button from '../components/Button.jsx';
import Field from '../components/Field.jsx';
import { Link, navigate } from '../lib/router.jsx';
import { useAdminAuth } from '../store/adminAuth.jsx';

const ERROR_MESSAGES = {
  INVALID_CREDENTIALS: 'Username atau password salah.',
  RATE_LIMITED: 'Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi.',
  NETWORK_ERROR: 'Tidak bisa terhubung ke server. Pastikan backend berjalan.',
  SERVICE_UNAVAILABLE: 'Login admin belum siap di server. Hubungi tim pengembang.',
};

function errorMessage(error) {
  return ERROR_MESSAGES[error.code] ?? error.message ?? 'Terjadi kesalahan. Coba lagi.';
}

function LoginCard() {
  const { login } = useAdminAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    setError('');
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate('/admin/menu', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="admin-card" aria-labelledby="admin-masuk-title">
      <h1 id="admin-masuk-title">Masuk</h1>
      <p className="admin-card-sub">Pakai akun pemilik yang diberikan tim.</p>

      <form className="admin-form" onSubmit={handleSubmit} noValidate>
        <Field
          id="admin-username"
          label="Username"
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          required
          autoFocus
        />
        <Field
          id="admin-password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        {error ? (
          <p className="admin-error" role="alert">
            {error}
          </p>
        ) : null}

        <Button type="submit" fullWidth disabled={submitting}>
          {submitting ? 'Memeriksa…' : 'Masuk'}
        </Button>
      </form>

      <p className="admin-hint">
        Lupa password? Hubungi tim pengembang. Setelah 5 kali salah, tunggu 1 menit sebelum mencoba lagi.
      </p>
    </section>
  );
}

export default function AdminMasuk() {
  const { isAuthenticated } = useAdminAuth();

  useEffect(() => {
    if (isAuthenticated) navigate('/admin/menu', { replace: true });
  }, [isAuthenticated]);

  if (isAuthenticated) return null;

  return (
    <div className="admin-login">
      <aside className="admin-login-aside">
        <Link to="/" className="admin-brand" aria-label="Dee Kitchen, ke beranda">
          <img src="/images/logo-mark.png" alt="" width="44" height="44" />
          <span>Dee Kitchen</span>
        </Link>

        <div className="admin-login-mobile">
          <p className="admin-login-mobile-title">Masuk ke <em>dapur</em></p>
          <p className="admin-login-mobile-sub">Khusus pemilik Dee Kitchen.</p>
        </div>

        <div className="admin-login-copy">
          <p className="admin-hand">dapur belakang</p>
          <h2 className="admin-headline">
            Atur menu tanpa <em>ribet</em>.
          </h2>
          <p className="admin-lead">
            Ubah harga, ganti foto, atau sembunyikan menu yang sedang habis. Katalog dan pesan
            WhatsApp pelanggan langsung ikut harga terbaru.
          </p>
        </div>
      </aside>

      <main className="admin-login-main">
        <LoginCard />
      </main>
    </div>
  );
}
