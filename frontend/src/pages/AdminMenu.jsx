import { useEffect, useMemo, useRef, useState } from 'react';
import Button from '../components/Button.jsx';
import Field from '../components/Field.jsx';
import { Link, navigate } from '../lib/router.jsx';
import {
  createMenu,
  deleteMenu,
  getAdminMenus,
  updateMenu,
  uploadMenuImage,
} from '../lib/adminApi.js';
import {
  CATEGORY_FILTERS,
  CATEGORY_LABELS,
  filterMenuList,
  sortMenuList,
  toMenuFormValues,
  updateMenuFormValue,
  validateImageFile,
  validateMenuForm,
} from '../lib/adminMenuForm.js';
import { formatRupiah } from '../lib/format.js';
import { useAdminAuth } from '../store/adminAuth.jsx';

const ERROR_MESSAGES = {
  UNAUTHORIZED: 'Sesi berakhir. Silakan masuk lagi.',
  SLUG_TAKEN: 'Kode menu sudah dipakai menu lain.',
  VALIDATION_ERROR: 'Ada isian yang perlu diperbaiki.',
  NETWORK_ERROR: 'Tidak bisa terhubung ke server.',
  SERVICE_UNAVAILABLE: 'Server belum siap. Coba lagi sebentar.',
};

function messageFor(error) {
  return ERROR_MESSAGES[error.code] ?? error.message ?? 'Terjadi kesalahan. Coba lagi.';
}

function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`admin-switch${checked ? ' is-on' : ''}`}
      onClick={onChange}
      disabled={disabled}
    >
      <span />
    </button>
  );
}

function Star({ active, label, onClick, disabled }) {
  return (
    <button
      type="button"
      className={`admin-star${active ? ' is-active' : ''}`}
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M10 2.6l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.9l5-.7L10 2.6Z"
          fill={active ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

function MenuPanel({ mode, menu, onClose, onSave, onRequestDelete, saving, error }) {
  const [values, setValues] = useState(() => toMenuFormValues(menu));
  const [slugEdited, setSlugEdited] = useState(false);
  const [errors, setErrors] = useState({});
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [preview, setPreview] = useState(menu?.imageUrl ?? '');
  const objectUrlRef = useRef(null);
  const firstFieldRef = useRef(null);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    firstFieldRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  function update(field) {
    return (event) => {
      const value = event.target.value;
      setValues((current) => updateMenuFormValue(current, field, value, { mode, slugEdited }));
    };
  }

  function updateSlug(event) {
    setSlugEdited(true);
    setValues((current) => updateMenuFormValue(current, 'slug', event.target.value, { mode, slugEdited: true }));
  }

  function handleFile(event) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    const problem = validateImageFile(selected);
    if (problem) {
      setFileError(problem);
      return;
    }
    setFileError('');
    setFile(selected);
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = URL.createObjectURL(selected);
    setPreview(objectUrlRef.current);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const result = validateMenuForm(values, { mode });
    setErrors(result.errors);
    if (!result.payload) return;
    onSave(result.payload, file);
  }

  return (
    <div
      className="admin-drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <aside className="admin-drawer" role="dialog" aria-modal="true" aria-labelledby="admin-panel-title">
        <header className="admin-drawer-head">
          <button type="button" className="admin-drawer-back" onClick={onClose} disabled={saving} aria-label="Kembali ke daftar menu">
            ←
          </button>
          <h2 id="admin-panel-title">{mode === 'create' ? 'Tambah menu' : 'Ubah menu'}</h2>
          <button type="button" className="icon-btn admin-drawer-close" onClick={onClose} disabled={saving} aria-label="Tutup panel">
            ✕
          </button>
        </header>

        <form className="admin-drawer-form" onSubmit={handleSubmit} noValidate>
          <div className="admin-drawer-body">
            <div className="admin-photo-row">
              <div className="admin-photo-preview">
                {preview ? <img src={preview} alt="Pratinjau foto menu" /> : <span>Belum ada foto</span>}
              </div>
              <div className="admin-photo-actions">
                <input
                  id="admin-photo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={handleFile}
                />
                <label htmlFor="admin-photo" className="btn btn-outline btn-sm">
                  {preview ? 'Ganti foto' : 'Pilih foto'}
                </label>
                <p className="admin-hint">JPG atau PNG, rasio 1:1, maks. 2 MB. Pakai foto asli masakan.</p>
                {fileError ? <p className="field-error" role="alert">{fileError}</p> : null}
              </div>
            </div>

            {mode === 'edit' ? (
              <>
              <div className="admin-readonly">
                <span>Kode menu: {menu.slug} · kode tidak bisa diubah</span>
              </div>
              <Field
                id="admin-name"
                label="Nama menu"
                value={values.name}
                onChange={update('name')}
                error={errors.name}
              />
              <Field
                as="select"
                id="admin-category"
                label="Kategori"
                value={values.category}
                onChange={update('category')}
                error={errors.category}
              >
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </Field>
              </>
            ) : (
              <>
                <Field
                  id="admin-name"
                  label="Nama menu"
                  value={values.name}
                  onChange={update('name')}
                  error={errors.name}
                  ref={firstFieldRef}
                />
                <Field
                  id="admin-slug"
                  label="Kode menu"
                  placeholder="nasi-box-ayam-bakar"
                  hint="Terisi otomatis dari nama dan masih bisa diedit sebelum menu disimpan."
                  value={values.slug}
                  onChange={updateSlug}
                  error={errors.slug}
                />
                <Field
                  as="select"
                  id="admin-category"
                  label="Kategori"
                  value={values.category}
                  onChange={update('category')}
                  error={errors.category}
                >
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Field>
              </>
            )}

            <div className="admin-price-grid">
              <div className="admin-area-price">
              <Field
                id="admin-price"
                label="Harga (Rp)"
                inputMode="numeric"
                value={values.price}
                onChange={update('price')}
                error={errors.price}
              />
              </div>
              <div className="field admin-area-unit">
                <span className="admin-field-label">Satuan</span>
                <div className="admin-segment" role="group" aria-label="Satuan harga">
                  {['porsi', 'pcs'].map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      className={values.priceUnit === unit ? 'is-active' : ''}
                      aria-pressed={values.priceUnit === unit}
                      onClick={() => setValues((current) => ({ ...current, priceUnit: unit }))}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
                {errors.priceUnit ? <p className="field-error" role="alert">{errors.priceUnit}</p> : null}
              </div>
              <div className="admin-area-min">
            <Field
              id="admin-minimum"
              label="Minimal pesan"
              inputMode="numeric"
              hint="Pelanggan menambah per kelipatan 5 untuk minimal 20."
              value={values.minimumOrder}
              onChange={update('minimumOrder')}
              error={errors.minimumOrder}
            />
              </div>
            </div>

            <Field
              as="textarea"
              id="admin-description"
              label="Deskripsi"
              rows={4}
              required
              maxLength={160}
              hint={`${values.description.length}/160`}
              value={values.description}
              onChange={update('description')}
              error={errors.description}
            />

            <div className="admin-toggle-row">
              <div>
                <strong>Tersedia di katalog</strong>
                <p className="admin-hint">Matikan kalau bahan sedang habis.</p>
              </div>
              <Switch
                checked={values.available}
                label="Tersedia di katalog"
                onChange={() => setValues((current) => ({ ...current, available: !current.available }))}
              />
            </div>

            <div className="admin-toggle-row">
              <div>
                <strong>Tampil di Favorit</strong>
                <p className="admin-hint">Muncul di bagian menu favorit beranda.</p>
              </div>
              <Switch
                checked={values.isPopular}
                label="Tampil di Favorit"
                onChange={() => setValues((current) => ({ ...current, isPopular: !current.isPopular }))}
              />
            </div>

            {mode === 'edit' && onRequestDelete ? (
              <button type="button" className="admin-danger-link admin-delete-in-panel" onClick={onRequestDelete} disabled={saving}>
                Hapus menu ini
              </button>
            ) : null}

            {error ? <p className="admin-error" role="alert">{error}</p> : null}
          </div>

          <footer className="admin-drawer-foot">
            <Button variant="outline" className="admin-foot-cancel" onClick={onClose} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Menyimpan…' : mode === 'create' ? 'Tambah menu' : 'Simpan perubahan'}
            </Button>
          </footer>
        </form>
      </aside>
    </div>
  );
}

function ConfirmDelete({ menu, onClose, onHide, onDelete, busy, error }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  return (
    <div
      className="admin-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="admin-modal" role="alertdialog" aria-modal="true" aria-labelledby="admin-delete-title">
        <h2 id="admin-delete-title">Hapus {menu.name}?</h2>
        <p className="admin-modal-text">
          Menu ini hilang dari katalog dan tidak bisa dikembalikan. Kalau cuma habis sementara,
          cukup sembunyikan.
        </p>
        {error ? <p className="admin-error" role="alert">{error}</p> : null}
        <div className="admin-modal-actions">
          <Button variant="outline" onClick={onHide} disabled={busy}>
            Sembunyikan saja
          </Button>
          <Button variant="danger" onClick={onDelete} disabled={busy}>
            {busy ? 'Memproses…' : 'Hapus permanen'}
          </Button>
        </div>
        <button type="button" className="link-muted admin-modal-cancel" onClick={onClose} disabled={busy}>
          Batal
        </button>
      </div>
    </div>
  );
}

export default function AdminMenu() {
  const { session, isAuthenticated, logout } = useAdminAuth();
  const token = session?.accessToken;

  const [menus, setMenus] = useState([]);
  const [status, setStatus] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [panel, setPanel] = useState(null);
  const [panelError, setPanelError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [confirmError, setConfirmError] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [busySlug, setBusySlug] = useState(null);

  function leaveToLogin() {
    logout();
    navigate('/admin', { replace: true });
  }

  function handleApiError(error) {
    if (error.status === 401) {
      leaveToLogin();
      return true;
    }
    return false;
  }

  async function loadMenus() {
    setStatus('loading');
    setLoadError('');
    try {
      const data = await getAdminMenus(token);
      setMenus(sortMenuList(data));
      setStatus('ready');
    } catch (error) {
      if (handleApiError(error)) return;
      setLoadError(messageFor(error));
      setStatus('error');
    }
  }

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/admin', { replace: true });
      return;
    }
    loadMenus();
  }, [isAuthenticated, token]);

  const shown = useMemo(
    () => filterMenuList(menus, { query, category }),
    [menus, query, category],
  );

  const availableCount = menus.filter((menu) => menu.available).length;

  function replaceMenu(updated) {
    setMenus((current) => sortMenuList(current.map((item) => (
      item.slug === updated.slug ? updated : item
    ))));
  }

  async function toggle(menu, field) {
    if (busySlug) return;
    setBusySlug(menu.slug);
    setNotice('');
    try {
      const updated = await updateMenu(token, menu.slug, { [field]: !menu[field] });
      replaceMenu(updated);
    } catch (error) {
      if (!handleApiError(error)) setNotice(messageFor(error));
    } finally {
      setBusySlug(null);
    }
  }

  async function handleSave(payload, file) {
    setSaving(true);
    setPanelError('');
    try {
      let imageUrl = panel.menu?.imageUrl ?? null;
      if (file) {
        const uploaded = await uploadMenuImage(token, file);
        imageUrl = uploaded.imageUrl;
      }
      const body = { ...payload, imageUrl };

      if (panel.mode === 'create') {
        const created = await createMenu(token, body);
        setMenus((current) => sortMenuList([...current, created]));
        setNotice('Menu baru ditambahkan ke katalog.');
      } else {
        const updated = await updateMenu(token, panel.menu.slug, body);
        replaceMenu(updated);
        setNotice('Perubahan menu disimpan.');
      }
      setPanel(null);
    } catch (error) {
      if (!handleApiError(error)) setPanelError(messageFor(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleHide() {
    setConfirmBusy(true);
    setConfirmError('');
    try {
      const updated = await updateMenu(token, confirming.slug, { available: false });
      replaceMenu(updated);
      setConfirming(null);
      setPanel(null);
      setNotice('Menu disembunyikan dari katalog.');
    } catch (error) {
      if (!handleApiError(error)) setConfirmError(messageFor(error));
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleDelete() {
    setConfirmBusy(true);
    setConfirmError('');
    try {
      await deleteMenu(token, confirming.slug);
      setMenus((current) => current.filter((item) => item.slug !== confirming.slug));
      setConfirming(null);
      setPanel(null);
      setNotice('Menu dihapus permanen.');
    } catch (error) {
      if (!handleApiError(error)) setConfirmError(messageFor(error));
    } finally {
      setConfirmBusy(false);
    }
  }

  function handleLogout() {
    logout();
    navigate('/admin', { replace: true });
  }

  if (!isAuthenticated) return null;

  return (
    <div className="admin-page">
      <header className="admin-top">
        <div className="admin-top-brand">
          <Link to="/" className="admin-brand" aria-label="Dee Kitchen, ke beranda">
            <img src="/images/logo-mark.png" alt="" width="40" height="40" />
            <span>Dee Kitchen</span>
          </Link>
          <span className="admin-badge">ADMIN</span>
        </div>
        <div className="admin-top-actions">
          <Link to="/katalog" className="admin-top-link">Lihat katalog</Link>
          <button type="button" className="btn btn-outline btn-sm admin-logout" onClick={handleLogout}>
            Keluar
          </button>
        </div>
      </header>

      <main className="admin-main">
        <div className="admin-head">
          <div>
            <h1 className="admin-title">Kelola <em>menu</em></h1>
            <p className="admin-summary">
              {menus.length} menu · {availableCount} tampil · {menus.length - availableCount} disembunyikan
            </p>
            <p className="admin-sub">
              Perubahan langsung tampil di katalog. Harga di sini jadi patokan pesan WhatsApp pelanggan.
            </p>
          </div>
          <div className="admin-head-cta">
            <Button fullWidth onClick={() => { setPanelError(''); setPanel({ mode: 'create', menu: null }); }}>
              + Tambah menu
            </Button>
          </div>
        </div>

        {notice ? (
          <p className="admin-banner" role="status">
            {notice}{' '}
            <button type="button" className="link-muted" onClick={() => setNotice('')}>Tutup</button>
          </p>
        ) : null}

        <div className="admin-stats">
          <div className="admin-stat"><strong>{menus.length}</strong> menu</div>
          <div className="admin-stat"><strong>{availableCount}</strong> tersedia</div>
          <div className="admin-stat admin-stat-warn"><strong>{menus.length - availableCount}</strong> disembunyikan</div>
        </div>

        <div className="admin-toolbar">
          <div className="chips" role="group" aria-label="Filter kategori admin">
            {CATEGORY_FILTERS.map((filter) => (
              <button
                key={filter.value || 'semua'}
                type="button"
                className={`chip${category === filter.value ? ' is-active' : ''}`}
                aria-pressed={category === filter.value}
                onClick={() => setCategory(filter.value)}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <div className="admin-search">
            <label htmlFor="admin-search">Cari</label>
            <input
              id="admin-search"
              type="search"
              placeholder="Nama menu"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        {status === 'loading' ? (
          <p className="admin-loading" role="status">Memuat menu…</p>
        ) : status === 'error' ? (
          <div className="state-box" role="alert">
            <p>{loadError}</p>
            <Button variant="outline" onClick={loadMenus}>Coba lagi</Button>
          </div>
        ) : (
          <>
          <ul className="admin-cards" aria-label="Daftar menu">
            {shown.length === 0 ? (
              <li className="admin-empty">{menus.length === 0 ? 'Belum ada menu. Tambahkan menu pertama.' : 'Tidak ada menu yang cocok.'}</li>
            ) : shown.map((menu) => (
              <li key={menu.slug} className={`admin-card-item${menu.available ? '' : ' is-hidden'}`}>
                <div className="admin-card-thumb">
                  {menu.imageUrl ? <img src={menu.imageUrl} alt="" loading="lazy" /> : <span>Foto</span>}
                </div>
                <div className="admin-card-info">
                  <span className="admin-card-name">{menu.name}</span>
                  <span className="admin-card-price">{formatRupiah(menu.price)} / {menu.priceUnit} · min. {menu.minimumOrder}</span>
                  <button
                    type="button"
                    className="admin-card-edit"
                    onClick={() => { setPanelError(''); setPanel({ mode: 'edit', menu }); }}
                  >
                    Ubah<span className="sr-only"> {menu.name}</span>
                  </button>
                </div>
                <div className="admin-card-toggle">
                  <Switch
                    checked={menu.available}
                    label={`Tampil di katalog: ${menu.name}`}
                    disabled={busySlug === menu.slug}
                    onChange={() => toggle(menu, 'available')}
                  />
                  <span aria-hidden="true">{menu.available ? 'Tampil' : 'Sembunyi'}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Foto</th>
                  <th scope="col">Menu</th>
                  <th scope="col">Kategori</th>
                  <th scope="col">Harga</th>
                  <th scope="col">Minimal</th>
                  <th scope="col">Tersedia</th>
                  <th scope="col">Favorit</th>
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="admin-empty">
                      {menus.length === 0 ? 'Belum ada menu. Tambahkan menu pertama.' : 'Tidak ada menu yang cocok.'}
                    </td>
                  </tr>
                ) : shown.map((menu) => (
                  <tr key={menu.slug}>
                    <td>
                      <div className="admin-thumb">
                        {menu.imageUrl ? <img src={menu.imageUrl} alt="" loading="lazy" /> : <span>Foto</span>}
                      </div>
                    </td>
                    <td>
                      <span className="admin-menu-name">{menu.name}</span>
                      <span className="admin-menu-slug">{menu.slug}</span>
                    </td>
                    <td>{CATEGORY_LABELS[menu.category] ?? menu.category}</td>
                    <td className="admin-price">{formatRupiah(menu.price)} / {menu.priceUnit}</td>
                    <td>{menu.minimumOrder} {menu.priceUnit}</td>
                    <td>
                      <div className="admin-toggle-cell">
                        <Switch
                          checked={menu.available}
                          label={`Tersedia: ${menu.name}`}
                          disabled={busySlug === menu.slug}
                          onChange={() => toggle(menu, 'available')}
                        />
                        <span className={menu.available ? 'admin-status-on' : 'admin-status-off'}>
                          {menu.available ? 'Tampil' : 'Disembunyikan'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <Star
                        active={menu.isPopular}
                        label={`Favorit: ${menu.name}`}
                        disabled={busySlug === menu.slug}
                        onClick={() => toggle(menu, 'isPopular')}
                      />
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => { setPanelError(''); setPanel({ mode: 'edit', menu }); }}
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="admin-danger-link"
                          onClick={() => { setConfirmError(''); setConfirming(menu); }}
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        <p className="admin-footnote">
          Menu yang dimatikan “Tersedia” tetap tersimpan, hanya disembunyikan dari katalog.
          Bintang = tampil di bagian Favorit beranda.
        </p>
      </main>

      {panel ? (
        <MenuPanel
          mode={panel.mode}
          menu={panel.menu}
          saving={saving}
          error={panelError}
          onClose={() => { if (!saving) setPanel(null); }}
          onSave={handleSave}
          onRequestDelete={() => { setConfirmError(''); setConfirming(panel.menu); }}
        />
      ) : null}

      {confirming ? (
        <ConfirmDelete
          menu={confirming}
          busy={confirmBusy}
          error={confirmError}
          onClose={() => { if (!confirmBusy) setConfirming(null); }}
          onHide={handleHide}
          onDelete={handleDelete}
        />
      ) : null}
    </div>
  );
}
