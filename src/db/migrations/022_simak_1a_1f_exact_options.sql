-- Migration 022: Exact SIPJAKI options & Upload Dokumen (<=5MB / Google Drive / OneDrive) for Simak 1.a.1 - 1.f

-- 1.a.1: Material Rantai Pasok (persis referensi SIPJAKI)
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd,
(VALUES
  ('nama_produsen', 'Nama Produsen Rantai Pasok Material', 'TEXT', TRUE, 1, NULL),
  ('kualifikasi', 'Kualifikasi Produsen', 'SELECT', TRUE, 2, '["UMKK","Menengah","Besar"]'),
  ('nama_pemilik', 'Nama (Pemilik)', 'TEXT', TRUE, 3, NULL),
  ('no_kontak', 'No. Kontak / HP', 'TEXT', TRUE, 4, NULL),
  ('alamat_produsen', 'Alamat Produsen', 'TEXTAREA', TRUE, 5, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 6, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 7, '["Sah","Tidak Sah"]'),
  ('kapasitas', 'Kapasitas Terpasang', 'SELECT', TRUE, 8, '["Sesuai","Tidak Sesuai"]'),
  ('izin_bb', 'Kepemilikan Perizinan Penggunaan Bahan Baku', 'SELECT', TRUE, 9, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_bb', 'Keabsahan Perizinan Penggunaan Bahan Baku', 'SELECT', TRUE, 10, '["Sah","Tidak Sah"]'),
  ('varian_produk', 'Detail Varian Produk Rantai Pasok Material', 'TABLE', FALSE, 11, '{"columns":[{"kunci":"nama_varian","label":"Nama Varian Produk","tipe":"TEXT","wajib":true},{"kunci":"nama_sub_varian","label":"Nama Sub Varian Produk","tipe":"TEXT","wajib":true},{"kunci":"merk","label":"Merk","tipe":"TEXT"},{"kunci":"sertifikat_tkdn","label":"Sertifikat TKDN","tipe":"SELECT","opsi":["Bersertifikat","Tidak Bersertifikat"]},{"kunci":"sertifikat_sni","label":"Sertifikat SNI","tipe":"SELECT","opsi":["Bersertifikat","Tidak Bersertifikat"]},{"kunci":"tercatat_simpk","label":"Tercatat dalam SIMPK","tipe":"SELECT","opsi":["Sudah Dicatatkan","Belum Dicatatkan"]},{"kunci":"no_registrasi","label":"No Registrasi","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen (Maks 5MB / Tautan)","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.1'
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label,
  tipe = EXCLUDED.tipe,
  wajib = EXCLUDED.wajib,
  urutan = EXCLUDED.urutan,
  opsi = EXCLUDED.opsi;

-- 1.a.2: Peralatan Konstruksi
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd,
(VALUES
  ('kualifikasi', 'Kualifikasi Usaha', 'SELECT', TRUE, 2, '["UMKK","Menengah","Besar"]'),
  ('varian_peralatan', 'Detail Varian Peralatan Konstruksi', 'TABLE', FALSE, 8, '{"columns":[{"kunci":"jenis_alat","label":"Jenis Peralatan","tipe":"TEXT","wajib":true},{"kunci":"merk_tipe","label":"Merk / Tipe","tipe":"TEXT"},{"kunci":"kapasitas","label":"Kapasitas","tipe":"TEXT"},{"kunci":"tahun_pembuatan","label":"Tahun","tipe":"TEXT"},{"kunci":"bukti_kepemilikan","label":"Bukti Kepemilikan","tipe":"SELECT","opsi":["Milik Sendiri","Sewa","Kerjasama"]},{"kunci":"tercatat_simpk","label":"Tercatat dalam SIMPK","tipe":"SELECT","opsi":["Sudah Dicatatkan","Belum Dicatatkan"]},{"kunci":"no_registrasi","label":"No Registrasi","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen (Maks 5MB / Tautan)","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.2'
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label, tipe = EXCLUDED.tipe, wajib = EXCLUDED.wajib, urutan = EXCLUDED.urutan, opsi = EXCLUDED.opsi;

-- 1.a.3 s.d. 1.a.6: Tambahkan opsi konsisten & upload dokumen di tabel detail
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT sd.id, 'detail_item', 'Detail Rantai Pasok', 'TABLE', FALSE, 7,
  '{"columns":[{"kunci":"uraian","label":"Uraian / Jenis","tipe":"TEXT","wajib":true},{"kunci":"klasifikasi","label":"Klasifikasi / Kualifikasi","tipe":"TEXT"},{"kunci":"sertifikat","label":"Status Sertifikat","tipe":"SELECT","opsi":["Bersertifikat","Tidak Bersertifikat"]},{"kunci":"tercatat_simpk","label":"Tercatat dalam SIMPK","tipe":"SELECT","opsi":["Sudah Dicatatkan","Belum Dicatatkan"]},{"kunci":"no_registrasi","label":"No Registrasi","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen (Maks 5MB / Tautan)","tipe":"FILE_OR_LINK"}]}'::jsonb
FROM simak_definisi sd
WHERE sd.kode IN ('1.a.3', '1.a.4', '1.a.5', '1.a.6')
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label, tipe = EXCLUDED.tipe, wajib = EXCLUDED.wajib, urutan = EXCLUDED.urutan, opsi = EXCLUDED.opsi;

-- 1.b.1 s.d. 1.f: Update kualifikasi & upload dokumen pada detail SBU/Pemenuhan
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT sd.id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd,
(VALUES
  ('kualifikasi', 'Kualifikasi Usaha', 'SELECT', TRUE, 3, '["UMKK","Kecil","Menengah","Besar","Spesialis"]'),
  ('detail_sbu', 'Detail SBU / Layanan / Pemenuhan', 'TABLE', FALSE, 8, '{"columns":[{"kunci":"subklasifikasi","label":"Subklasifikasi / Aspek","tipe":"TEXT","wajib":true},{"kunci":"nomor_sbu","label":"Nomor SBU / Dokumen","tipe":"TEXT"},{"kunci":"status","label":"Status","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},{"kunci":"dokumen","label":"Upload Dokumen (Maks 5MB / Tautan)","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode IN ('1.b.1', '1.b.2', '1.c', '1.d', '1.e', '1.f')
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label, tipe = EXCLUDED.tipe, wajib = EXCLUDED.wajib, urutan = EXCLUDED.urutan, opsi = EXCLUDED.opsi;
