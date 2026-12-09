import { Link } from '../lib/router.jsx';

/** Button Figma: variant primary | outline | whatsapp | dark. */
export default function Button({ variant = 'primary', fullWidth = false, to, href, className = '', children, ...props }) {
  const classes = `btn btn-${variant}${fullWidth ? ' btn-full' : ''}${className ? ` ${className}` : ''}`;
  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={classes} {...props}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" className={classes} {...props}>
      {children}
    </button>
  );
}
