/** Stepper Figma: variant dark (kartu menu) | light (keranjang). */
export default function Stepper({ variant = 'dark', value, onInc, onDec, label }) {
  return (
    <div className={`stepper stepper-${variant}`} role="group" aria-label={`Jumlah ${label}`}>
      <button type="button" onClick={onDec} aria-label={`Kurangi ${label}`}>
        −
      </button>
      <span aria-live="polite">{value}</span>
      <button type="button" onClick={onInc} aria-label={`Tambah ${label}`}>
        +
      </button>
    </div>
  );
}
