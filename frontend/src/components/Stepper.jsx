import { useEffect, useRef, useState } from 'react';

// Angka di tengah bisa diketik; disimpan saat Enter atau keluar dari kolom.
export default function Stepper({ variant = 'dark', value, onInc, onDec, onSet, label }) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  const batal = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [value, editing]);

  function commit() {
    setEditing(false);
    if (batal.current) {
      batal.current = false;
      setDraft(String(value));
      return;
    }
    const qty = Number.parseInt(draft, 10);
    if (Number.isInteger(qty) && qty > 0 && qty !== value) onSet(qty);
    else setDraft(String(value));
  }

  return (
    <div className={`stepper stepper-${variant}`} role="group" aria-label={`Jumlah ${label}`}>
      <button type="button" onClick={onDec} aria-label={`Kurangi ${label}`}>
        −
      </button>
      {onSet ? (
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          className="stepper-input"
          aria-label={`Jumlah ${label}, bisa diketik`}
          value={draft}
          onFocus={(event) => {
            setEditing(true);
            event.target.select();
          }}
          onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              batal.current = true;
              event.currentTarget.blur();
            }
          }}
        />
      ) : (
        <span aria-live="polite">{value}</span>
      )}
      <button type="button" onClick={onInc} aria-label={`Tambah ${label}`}>
        +
      </button>
    </div>
  );
}
