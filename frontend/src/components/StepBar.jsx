const STEPS = ['Keranjang', 'Detail acara'];

/** StepBar: Keranjang · Detail acara (current 0..1). */
export default function StepBar({ current }) {
  return (
    <ol className="step-bar" aria-label="Langkah pesanan">
      {STEPS.map((label, index) => (
        <li key={label} className={index === current ? 'is-current' : index < current ? 'is-done' : ''} aria-current={index === current ? 'step' : undefined}>
          {index + 1} {label}
          {index < current ? ' ✓' : ''}
        </li>
      ))}
    </ol>
  );
}
