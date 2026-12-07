-- Migration 021: Complete Simak Dynamic Fields & Repeater Table Support (1.a.1 - 1.f, 2.a - 2.d, 3)

ALTER TABLE simak_field DROP CONSTRAINT IF EXISTS simak_field_tipe_check;
ALTER TABLE simak_field
  ADD CONSTRAINT simak_field_tipe_check
  CHECK (tipe IN ('TEXT', 'NUMBER', 'DATE', 'BOOLEAN', 'SELECT', 'TEXTAREA', 'TABLE'));

-- 1.a.1: Material Rantai Pasok (sesuai referensi SIPJAKI)
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd,
(VALUES
  ('nama_produsen', 'Nama Produsen Rantai Pasok Material', 'TEXT', TRUE, 1, NULL),
  ('kualifikasi', 'Kualifikasi Produsen', 'SELECT', TRUE, 2, '["Besar","Menengah","Kecil"]'),
  ('nama_pemilik', 'Nama (Pemilik)', 'TEXT', TRUE, 3, NULL),
  ('no_kontak', 'No. Kontak / HP', 'TEXT', TRUE, 4, NULL),
  ('alamat_produsen', 'Alamat Produsen', 'TEXTAREA', TRUE, 5, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 6, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 7, '["Sah","Tidak Sah"]'),
  ('kapasitas', 'Kapasitas Terpasang', 'TEXT', TRUE, 8, NULL),
  ('izin_bb', 'Kepemilikan Perizinan Penggunaan Bahan Baku', 'SELECT', TRUE, 9, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_bb', 'Keabsahan Perizinan Penggunaan Bahan Baku', 'SELECT', TRUE, 10, '["Sah","Tidak Sah"]'),
  ('varian_produk', 'Detail Varian Produk Rantai Pasok Material', 'TABLE', FALSE, 11, '{"columns":[{"kunci":"nama_varian","label":"Nama Varian Produk","tipe":"TEXT","wajib":true},{"kunci":"nama_sub_varian","label":"Nama Sub Varian Produk","tipe":"TEXT","wajib":true},{"kunci":"merk","label":"Merk","tipe":"TEXT"},{"kunci":"sertifikat_tkdn","label":"Sertifikat TKDN","tipe":"SELECT","opsi":["Ada","Tidak Ada"]},{"kunci":"sertifikat_sni","label":"Sertifikat SNI","tipe":"SELECT","opsi":["Ada","Tidak Ada"]},{"kunci":"tercatat_simpk","label":"Tercatat Dalam SIMPK","tipe":"SELECT","opsi":["Ya","Tidak"]},{"kunci":"no_registrasi","label":"No Registrasi","tipe":"TEXT"}]}')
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
  ('nama_produsen', 'Nama Pemilik / Penyedia Peralatan', 'TEXT', TRUE, 1, NULL),
  ('kualifikasi', 'Kualifikasi Usaha', 'SELECT', TRUE, 2, '["Besar","Menengah","Kecil"]'),
  ('nama_pemilik', 'Nama Penanggung Jawab', 'TEXT', TRUE, 3, NULL),
  ('no_kontak', 'No. Kontak / HP', 'TEXT', TRUE, 4, NULL),
  ('alamat', 'Alamat Usaha', 'TEXTAREA', TRUE, 5, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 6, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 7, '["Sah","Tidak Sah"]'),
  ('varian_peralatan', 'Detail Varian Peralatan Konstruksi', 'TABLE', FALSE, 8, '{"columns":[{"kunci":"jenis_alat","label":"Jenis Peralatan","tipe":"TEXT","wajib":true},{"kunci":"merk_tipe","label":"Merk / Tipe","tipe":"TEXT"},{"kunci":"kapasitas","label":"Kapasitas","tipe":"TEXT"},{"kunci":"tahun_pembuatan","label":"Tahun","tipe":"TEXT"},{"kunci":"bukti_kepemilikan","label":"Bukti Kepemilikan","tipe":"SELECT","opsi":["Milik Sendiri","Sewa","Kerjasama"]},{"kunci":"tercatat_simpk","label":"Tercatat SIMPK","tipe":"SELECT","opsi":["Ya","Tidak"]}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.2'
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label, tipe = EXCLUDED.tipe, wajib = EXCLUDED.wajib, urutan = EXCLUDED.urutan, opsi = EXCLUDED.opsi;

-- 1.a.3 s.d. 1.a.6: Rantai Pasok lainnya
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT sd.id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd,
(VALUES
  ('nama_badan_usaha', 'Nama Badan Usaha / Lembaga', 'TEXT', TRUE, 1, NULL),
  ('nama_pemilik', 'Nama Penanggung Jawab', 'TEXT', TRUE, 2, NULL),
  ('no_kontak', 'No. Kontak / HP', 'TEXT', TRUE, 3, NULL),
  ('alamat', 'Alamat', 'TEXTAREA', TRUE, 4, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 5, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 6, '["Sah","Tidak Sah"]'),
  ('detail_item', 'Detail Rantai Pasok', 'TABLE', FALSE, 7, '{"columns":[{"kunci":"uraian","label":"Uraian / Jenis","tipe":"TEXT","wajib":true},{"kunci":"klasifikasi","label":"Klasifikasi / Kualifikasi","tipe":"TEXT"},{"kunci":"sertifikat","label":"Status Sertifikat","tipe":"SELECT","opsi":["Ada","Tidak Ada"]},{"kunci":"keterangan","label":"Keterangan","tipe":"TEXT"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode IN ('1.a.3', '1.a.4', '1.a.5', '1.a.6')
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label, tipe = EXCLUDED.tipe, wajib = EXCLUDED.wajib, urutan = EXCLUDED.urutan, opsi = EXCLUDED.opsi;

-- 1.b.1 s.d. 1.f: Tertib Usaha BUJK
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT sd.id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd,
(VALUES
  ('nama_bujk', 'Nama Badan Usaha Jasa Konstruksi (BUJK)', 'TEXT', TRUE, 1, NULL),
  ('nib', 'NIB', 'TEXT', TRUE, 2, NULL),
  ('kualifikasi', 'Kualifikasi Usaha', 'SELECT', TRUE, 3, '["Kecil","Menengah","Besar","Spesialis"]'),
  ('kepemilikan_sbu', 'Kepemilikan SBU / Perizinan Berusaha', 'SELECT', TRUE, 4, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_sbu', 'Keabsahan SBU / Perizinan', 'SELECT', TRUE, 5, '["Sah","Tidak Sah"]'),
  ('kesesuaian_persyaratan', 'Kesesuaian Pemenuhan Persyaratan', 'SELECT', TRUE, 6, '["Sesuai","Tidak Sesuai"]'),
  ('catatan', 'Catatan Hasil Pengawasan', 'TEXTAREA', FALSE, 7, NULL),
  ('detail_sbu', 'Detail SBU / Layanan / Pemenuhan', 'TABLE', FALSE, 8, '{"columns":[{"kunci":"subklasifikasi","label":"Subklasifikasi / Aspek","tipe":"TEXT","wajib":true},{"kunci":"nomor_sbu","label":"Nomor SBU / Dokumen","tipe":"TEXT"},{"kunci":"status","label":"Status","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},{"kunci":"keterangan","label":"Keterangan","tipe":"TEXT"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode IN ('1.b.1', '1.b.2', '1.c', '1.d', '1.e', '1.f')
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label, tipe = EXCLUDED.tipe, wajib = EXCLUDED.wajib, urutan = EXCLUDED.urutan, opsi = EXCLUDED.opsi;

-- 2.a s.d. 2.d: Tertib Penyelenggaraan
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT sd.id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd,
(VALUES
  ('nama_paket', 'Nama Paket Pekerjaan', 'TEXT', TRUE, 1, NULL),
  ('nomor_kontrak', 'Nomor Kontrak', 'TEXT', FALSE, 2, NULL),
  ('penerapan_smkk', 'Penerapan Dokumen SMKK', 'SELECT', TRUE, 3, '["Sesuai","Tidak Sesuai","Tidak Berlaku"]'),
  ('kesesuaian_penyelenggaraan', 'Kesesuaian Prosedur Penyelenggaraan', 'SELECT', TRUE, 4, '["Sesuai","Tidak Sesuai"]'),
  ('catatan_lapangan', 'Catatan Lapangan / K4', 'TEXTAREA', FALSE, 5, NULL),
  ('detail_penyelenggaraan', 'Detail Pemeriksaan Penyelenggaraan', 'TABLE', FALSE, 6, '{"columns":[{"kunci":"aspek","label":"Aspek Pemeriksaan","tipe":"TEXT","wajib":true},{"kunci":"hasil","label":"Hasil","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai","N/A"]},{"kunci":"temuan","label":"Temuan / Catatan","tipe":"TEXT"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode IN ('2.a', '2.b', '2.c', '2.d')
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label, tipe = EXCLUDED.tipe, wajib = EXCLUDED.wajib, urutan = EXCLUDED.urutan, opsi = EXCLUDED.opsi;

-- 3: Tertib Pemanfaatan
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT sd.id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd,
(VALUES
  ('nama_bangunan', 'Nama Bangunan Konstruksi', 'TEXT', TRUE, 1, NULL),
  ('lokasi', 'Lokasi Bangunan', 'TEXT', TRUE, 2, NULL),
  ('nama_pemilik', 'Nama Pemilik Bangunan', 'TEXT', TRUE, 3, NULL),
  ('nama_pengelola', 'Nama Pengelola Bangunan', 'TEXT', TRUE, 4, NULL),
  ('fungsi_bangunan', 'Kesesuaian Fungsi Bangunan', 'SELECT', TRUE, 5, '["Sesuai","Tidak Sesuai"]'),
  ('pemeliharaan_berkala', 'Kesesuaian Pemeliharaan & Perawatan', 'SELECT', TRUE, 6, '["Sesuai","Tidak Sesuai"]'),
  ('catatan', 'Catatan Pengawasan Pemanfaatan', 'TEXTAREA', FALSE, 7, NULL),
  ('detail_pemanfaatan', 'Detail Kondisi Pemanfaatan Bangunan', 'TABLE', FALSE, 8, '{"columns":[{"kunci":"komponen","label":"Komponen Bangunan","tipe":"TEXT","wajib":true},{"kunci":"kondisi","label":"Kondisi","tipe":"SELECT","opsi":["Baik","Rusak Ringan","Rusak Berat"]},{"kunci":"keterangan","label":"Keterangan","tipe":"TEXT"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '3'
ON CONFLICT (simak_definisi_id, kunci) DO UPDATE SET
  label = EXCLUDED.label, tipe = EXCLUDED.tipe, wajib = EXCLUDED.wajib, urutan = EXCLUDED.urutan, opsi = EXCLUDED.opsi;
