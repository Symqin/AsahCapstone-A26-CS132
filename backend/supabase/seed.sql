-- Data awal katalog Dee Kitchen. Jalankan setelah schema.sql.
-- Harga mengikuti docs/CLAUDE.md bagian 5 dan masih contoh; pemilik mengonfirmasi
-- harga akhir. Deskripsi adalah placeholder yang perlu diganti dengan teks pemilik.
-- image_url diisi belakangan dengan public URL dari bucket Storage menu-images.
-- Baris yang slug-nya sudah ada tidak ditimpa, sehingga perubahan pemilik aman.

insert into public.menus
  (slug, name, category, price, min_qty, unit, description, sort_order)
values
  ('nasi-liwet-solo', 'Paket Nasi Liwet Solo', 'liwet', 25000, 20, 'porsi',
   'Nasi liwet gurih dengan lauk pendamping untuk acara keluarga.', 1),
  ('nasi-box-ayam-bakar', 'Nasi Box Ayam Bakar', 'box', 30000, 20, 'porsi',
   'Nasi box dengan ayam bakar dan lauk pelengkap.', 2),
  ('nasi-box-nasi-kuning', 'Nasi Box Nasi Kuning', 'box', 35000, 20, 'porsi',
   'Nasi kuning dalam box dengan lauk lengkap.', 3),
  ('tumpeng-mini', 'Tumpeng Mini', 'tumpeng', 40000, 1, 'pcs',
   'Tumpeng ukuran kecil untuk syukuran sederhana.', 4),
  ('rice-bowl-bento', 'Rice Bowl Bento', 'bowl', 15000, 20, 'porsi',
   'Rice bowl ala bento untuk acara dan kegiatan sekolah.', 5),
  ('nasi-box-ayam-goreng', 'Nasi Box Ayam Goreng', 'box', 25000, 20, 'porsi',
   'Nasi box dengan ayam goreng dan lauk pelengkap.', 6),
  ('rice-bowl-ayam-suwir', 'Rice Bowl Ayam Suwir Pedas Kemangi', 'bowl', 15000, 1, 'pcs',
   'Rice bowl ayam suwir pedas dengan daun kemangi.', 7),
  ('nasi-box-katsu', 'Nasi Box Katsu', 'box', 20000, 20, 'porsi',
   'Nasi box dengan chicken katsu.', 8),
  ('sup-matahari', 'Sup Matahari', 'lain', 20000, 1, 'pcs',
   'Sup matahari khas hidangan acara keluarga.', 9)
on conflict (slug) do nothing;
