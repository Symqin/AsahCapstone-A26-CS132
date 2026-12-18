import { useEffect, useState } from 'react';

export function navigate(to, { replace = false } = {}) {
  if (replace) window.history.replaceState({}, '', to);
  else window.history.pushState({}, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0 });
}

export function useLocation() {
  const read = () => ({ path: window.location.pathname, search: window.location.search });
  const [location, setLocation] = useState(read);
  useEffect(() => {
    const onChange = () => setLocation((current) => {
      const next = read();
      return next.path === current.path && next.search === current.search ? current : next;
    });
    window.addEventListener('popstate', onChange);
    // Effect halaman (anak) berjalan sebelum effect ini, jadi navigate() di sana bisa
    // terjadi sebelum listener terpasang. Baca ulang URL agar perpindahan itu tidak
    // terlewat (dulu halaman admin jadi kosong sampai di-refresh).
    onChange();
    return () => window.removeEventListener('popstate', onChange);
  }, []);
  return location;
}

export function Link({ to, children, onClick, ...props }) {
  return (
    <a
      href={to}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        navigate(to);
      }}
      {...props}
    >
      {children}
    </a>
  );
}
