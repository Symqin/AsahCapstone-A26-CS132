import { useEffect } from 'react';

// Kunci scroll halaman selama panel/dialog terbuka, supaya halaman di belakangnya
// tidak ikut bergeser saat pelanggan menggulir di HP. Dihitung bertumpuk agar
// dua panel yang terbuka bersamaan tidak saling membuka kunci.
let terkunci = 0;
let simpan = null;

export function kunciScroll() {
  if (terkunci++ > 0) return;
  const { body, documentElement: html } = document;
  const lebarScrollbar = window.innerWidth - html.clientWidth;
  simpan = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
  body.style.overflow = 'hidden';
  if (lebarScrollbar > 0) body.style.paddingRight = `${lebarScrollbar}px`;
}

export function bukaScroll() {
  if (terkunci === 0 || --terkunci > 0) return;
  document.body.style.overflow = simpan?.overflow ?? '';
  document.body.style.paddingRight = simpan?.paddingRight ?? '';
  simpan = null;
}

export function useScrollLock(aktif) {
  useEffect(() => {
    if (!aktif) return undefined;
    kunciScroll();
    return bukaScroll;
  }, [aktif]);
}
