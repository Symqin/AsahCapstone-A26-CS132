// Menu favorit (isPopular) tampil lebih dulu; urutan sortOrder dari API tetap dipakai di dalam
// tiap kelompok. Dipakai Beranda (bagian Favorit) dan Katalog, sesuai rekomendasi analisis DS
// agar menu unggulan berada di bagian atas.
export function favoritDulu(menus) {
  return [...menus.filter((menu) => menu.isPopular), ...menus.filter((menu) => !menu.isPopular)];
}
