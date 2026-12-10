-- Data awal katalog Dee Kitchen. Jalankan setelah schema.sql.
-- Sumber: folder aset menu tim (menus.csv/menus.json). Harga mengikuti docs/CLAUDE.md
-- bagian 5 dan masih contoh; pemilik mengonfirmasi harga akhir.
-- Semua menu minimum 20 porsi (arahan pemilik, Des 2026).
-- is_popular masih tebakan awal tim untuk bagian Favorit beranda; konfirmasi ke pemilik.
-- image_url diisi dengan public URL foto di bucket Storage menu-images setelah diunggah.
-- Baris yang slug-nya sudah ada tidak ditimpa, sehingga perubahan pemilik aman.

insert into public.menus
  (slug, name, category, price, min_qty, unit, description, is_popular, sort_order)
values
  ('nasi-liwet-solo', 'Paket Nasi Liwet Solo', 'liwet', 25000, 20, 'porsi',
   'Nasi gurih, sambal goreng labu siam, telur pindang, ayam suwir ketumbar.', true, 1),
  ('nasi-box-ayam-bakar', 'Nasi Box Ayam Bakar', 'box', 30000, 20, 'porsi',
   'Nasi putih, ayam bakar, tahu atau tempe goreng, lalap, sambal.', true, 2),
  ('nasi-box-nasi-kuning', 'Nasi Box Nasi Kuning', 'box', 35000, 20, 'porsi',
   'Nasi kuning, ayam serundeng, telur balado, sambal goreng kentang ati, kering tempe.', false, 3),
  ('tumpeng-mini', 'Tumpeng Mini', 'tumpeng', 40000, 20, 'porsi',
   'Nasi kuning, ayam serundeng, telur balado, kentang ati, kering tempe, lalapan.', true, 4),
  ('rice-bowl-bento', 'Rice Bowl Bento', 'bowl', 15000, 20, 'porsi',
   'Nasi putih, mixed vegetable, chicken atau shrimp roll, saus sambal.', false, 5),
  ('nasi-box-ayam-goreng', 'Nasi Box Ayam Goreng', 'box', 25000, 20, 'porsi',
   'Nasi putih, ayam goreng, lalap, sambal.', false, 6),
  ('rice-bowl-ayam-suwir', 'Rice Bowl Ayam Suwir Pedas Kemangi', 'bowl', 15000, 20, 'porsi',
   'Nasi putih, tumis kacang panjang tempe, ayam suwir pedas kemangi, lalap.', false, 7),
  ('nasi-box-katsu', 'Nasi Box Katsu', 'box', 20000, 20, 'porsi',
   'Nasi putih, chicken katsu, salad sayur, tahu teriyaki, saus sambal.', false, 8),
  ('sup-matahari', 'Sup Matahari', 'lain', 20000, 20, 'porsi',
   'Ayam giling, wortel, jamur hitam dan putih, dadar telur, kacang polong.', false, 9)
on conflict (slug) do nothing;
