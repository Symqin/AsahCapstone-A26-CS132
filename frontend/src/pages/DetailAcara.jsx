import { useEffect, useMemo, useState } from 'react';
import Button from '../components/Button.jsx';
import Field from '../components/Field.jsx';
import { FlowHeader } from '../components/Header.jsx';
import { createWhatsAppLink } from '../lib/api.js';
import { formatRupiah, localISODate } from '../lib/format.js';
import { navigate } from '../lib/router.jsx';
import { errorDariApi, gabungError, tanggalMinimal, validasiDetailAcara } from '../lib/validation.js';
import { susunPesan, waUrl } from '../lib/whatsapp.js';
import { useCart } from '../store/cart.jsx';
import { useMenus } from '../store/menus.jsx';

const FORM_KEY = 'dk_order_form_v1';
export const SENT_KEY = 'dk_last_order_v1';

const EMPTY = {
  customerName: '',
  customerPhone: '',
  eventDate: '',
  eventTime: '',
  fulfillment: 'delivery',
  address: '',
  notes: '',
};

function loadForm() {
  try {
    return { ...EMPTY, ...JSON.parse(window.sessionStorage.getItem(FORM_KEY) ?? '{}') };
  } catch {
    return EMPTY;
  }
}

export default function DetailAcara() {
  const cart = useCart();
  const { status } = useMenus();
  const [form, setForm] = useState(loadForm);
  const [touched, setTouched] = useState({});
  const [showAll, setShowAll] = useState(false);
  const [apiErrors, setApiErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(FORM_KEY, JSON.stringify(form));
    } catch {
    }
  }, [form]);

  useEffect(() => {
    if (status === 'ready' && cart.count === 0 && !sending) navigate('/katalog', { replace: true });
  }, [status, cart.count, sending]);

  const today = localISODate();
  const errors = useMemo(() => gabungError(validasiDetailAcara(form, today), apiErrors), [form, today, apiErrors]);
  const valid = Object.keys(validasiDetailAcara(form, today)).length === 0;
  const errorOf = (key) => (showAll || touched[key] ? errors[key] : undefined);
  const pesan = susunPesan({ lines: cart.lines, total: cart.total, form });

  const update = (key) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
    setApiErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };
  const blur = (key) => () => setTouched((prev) => ({ ...prev, [key]: true }));

  async function kirim(event) {
    event.preventDefault();
    setShowAll(true);
    setSubmitError('');
    if (!valid || cart.lines.length === 0) {
      const first = document.querySelector('[aria-invalid="true"]');
      first?.focus();
      return;
    }

    const order = {
      customerName: form.customerName.trim(),
      customerPhone: form.customerPhone.trim(),
      items: cart.lines.map((line) => ({ slug: line.slug, quantity: line.quantity })),
      eventDate: form.eventDate,
      eventTime: form.eventTime,
      fulfillment: form.fulfillment,
      address: form.fulfillment === 'delivery' ? form.address.trim() : null,
      notes: form.notes.trim() || null,
    };

    setSending(true);
    const waTab = window.open('', '_blank');
    if (waTab) waTab.opener = null;
    const batal = (message) => {
      waTab?.close();
      setSubmitError(message);
      setSending(false);
    };

    let result;
    try {
      result = await createWhatsAppLink(order);
    } catch (error) {
      if (error.code === 'VALIDATION_ERROR') {
        setApiErrors(errorDariApi(error.details));
        // Error jumlah menu tidak punya kolom di form; tampilkan di atas tombol kirim.
        const errorMenu = (error.details ?? [])
          .filter((detail) => String(detail.field ?? '').startsWith('items'))
          .map((detail) => detail.message);
        batal(errorMenu.length ? `${errorMenu.join(' ')} Ubah jumlahnya di keranjang.` : error.message);
        return;
      }
      if (error.status === 503 || error.code === 'NETWORK_ERROR') {
        result = { message: pesan, whatsappUrl: waUrl(pesan) };
      } else {
        batal(error.message);
        return;
      }
    }

    try {
      window.sessionStorage.setItem(SENT_KEY, JSON.stringify({ message: result.message, whatsappUrl: result.whatsappUrl }));
      window.sessionStorage.removeItem(FORM_KEY);
    } catch {
    }
    if (waTab) waTab.location.href = result.whatsappUrl;
    else window.open(result.whatsappUrl, '_blank', 'noopener');
    cart.clear();
    navigate('/terkirim');
  }

  return (
    <div className="page">
      <FlowHeader step={1} />
      <form className="detail" onSubmit={kirim} noValidate>
        <div className="detail-form">
          <div>
            <h1 className="section-title detail-title">
              Detail <em>acaramu</em>
            </h1>
            <p className="muted">Diisi sekali untuk semua menu di keranjang. Pre-order paling lambat H-2.</p>
          </div>

          <div className="field-row">
            <Field
              id="customerName"
              label="Nama pemesan"
              value={form.customerName}
              onChange={update('customerName')}
              onBlur={blur('customerName')}
              error={errorOf('customerName')}
              autoComplete="name"
              maxLength={60}
            />
            <Field
              id="customerPhone"
              label="Nomor WhatsApp"
              type="tel"
              inputMode="tel"
              value={form.customerPhone}
              onChange={update('customerPhone')}
              onBlur={blur('customerPhone')}
              error={errorOf('customerPhone')}
              autoComplete="tel"
              maxLength={20}
              placeholder="0812 3456 7890"
            />
          </div>
          <div className="field-row">
            <Field
              id="eventDate"
              label="Tanggal acara"
              type="date"
              min={tanggalMinimal(today)}
              value={form.eventDate}
              onChange={update('eventDate')}
              onBlur={blur('eventDate')}
              error={errorOf('eventDate')}
            />
            <Field
              id="eventTime"
              label="Jam antar"
              type="time"
              value={form.eventTime}
              onChange={update('eventTime')}
              onBlur={blur('eventTime')}
              error={errorOf('eventTime')}
            />
          </div>

          <fieldset className="toggle-group">
            <legend>Pengambilan</legend>
            {[
              ['delivery', 'Diantar'],
              ['pickup', 'Ambil sendiri'],
            ].map(([value, label]) => (
              <label key={value} className={`toggle${form.fulfillment === value ? ' is-active' : ''}`}>
                <input type="radio" name="fulfillment" value={value} checked={form.fulfillment === value} onChange={update('fulfillment')} />
                {label}
              </label>
            ))}
          </fieldset>

          {form.fulfillment === 'delivery' ? (
            <Field
              id="address"
              label="Alamat pengantaran"
              value={form.address}
              onChange={update('address')}
              onBlur={blur('address')}
              error={errorOf('address')}
              autoComplete="street-address"
              maxLength={200}
            />
          ) : null}
          <Field
            id="notes"
            label="Catatan (opsional)"
            value={form.notes}
            onChange={update('notes')}
            placeholder="Contoh: sambal dipisah, 10 box tidak pedas"
            maxLength={200}
          />
        </div>

        <aside className="summary" aria-labelledby="ringkasan-title">
          <div className="summary-head">
            <h2 id="ringkasan-title">Ringkasan</h2>
            <button type="button" className="link-orange" onClick={cart.openPanel}>
              Ubah keranjang
            </button>
          </div>
          <ul className="summary-lines">
            {cart.lines.map((line) => (
              <li key={line.slug}>
                <span>
                  {line.name} × {line.quantity} {line.unit}
                </span>
                <strong>{formatRupiah(line.subtotal)}</strong>
              </li>
            ))}
          </ul>
          <div className="summary-total">
            <span>Estimasi total</span>
            <strong>{formatRupiah(cart.total)}</strong>
          </div>
          <div className="wa-preview">
            <p className="eyebrow-muted">PRATINJAU PESAN WHATSAPP</p>
            <p className="wa-bubble">{pesan}</p>
          </div>
          {submitError ? (
            <p className="field-error" role="alert">
              {submitError}
            </p>
          ) : null}
          <Button variant="whatsapp" fullWidth type="submit" aria-disabled={!valid || sending} disabled={sending} className="summary-send">
            {sending ? 'Membuka WhatsApp…' : 'Kirim ke WhatsApp'}
          </Button>
          <p className="summary-note">
            {valid ? 'Belum ada pembayaran di website. Ongkir dan total akhir dikonfirmasi pemilik lewat WhatsApp.' : 'Tombol aktif setelah semua isian wajib benar.'}
          </p>
        </aside>

        <div className="mobile-send-bar">
          <div>
            <span>
              {cart.count} menu · {cart.totalQty} item
            </span>
            <strong>{formatRupiah(cart.total)}</strong>
          </div>
          <Button variant="whatsapp" type="submit" aria-disabled={!valid || sending} disabled={sending}>
            Kirim ke WhatsApp
          </Button>
        </div>
      </form>
    </div>
  );
}
