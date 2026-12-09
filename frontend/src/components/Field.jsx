/** Field Figma: label, kotak isian, error (border oranye tua + pesan role="alert"), hint. */
export default function Field({ id, label, error, hint, as = 'input', className = '', ...props }) {
  const Control = as;
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${error ? ' has-error' : ''}${className ? ` ${className}` : ''}`}>
      <label htmlFor={id}>{label}</label>
      <Control id={id} name={id} aria-invalid={error ? 'true' : undefined} aria-describedby={describedBy} {...props} />
      {hint ? (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
