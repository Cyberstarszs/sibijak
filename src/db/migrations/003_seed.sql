-- SIPJAKI Kabupaten Pamekasan - Seed Data Awal (v1.1)

INSERT INTO konfigurasi_wilayah (id, provinsi, kabupaten)
VALUES (1, 'Jawa Timur', 'Kabupaten Pamekasan')
ON CONFLICT (id) DO NOTHING;

INSERT INTO konfigurasi_tahun (tahun, aktif) VALUES
  (2024, TRUE),
  (2025, TRUE),
  (2026, TRUE),
  (2027, TRUE)
ON CONFLICT (tahun) DO NOTHING;

INSERT INTO master_kualifikasi_usaha (kode, nama, dalam_kewenangan_kabupaten) VALUES
  ('KECIL', 'Kualifikasi Kecil', TRUE),
  ('MENENGAH', 'Kualifikasi Menengah', TRUE),
  ('BESAR', 'Kualifikasi Besar', FALSE),
  ('SPESIALIS', 'Kualifikasi Spesialis', TRUE),
  ('PERORANGAN', 'Usaha Orang Perseorangan', TRUE)
ON CONFLICT (kode) DO NOTHING;

INSERT INTO master_sumber_dana (kode, nama, dalam_kewenangan_kabupaten) VALUES
  ('APBD_KAB', 'APBD Kabupaten', TRUE),
  ('DAU', 'Dana Alokasi Umum (DAU)', TRUE),
  ('DBHP', 'Dana Bagi Hasil Pajak / Cukai (DBHP)', TRUE),
  ('NON_APBN_APBD', 'Non-APBN/APBD (Swasta/Masyarakat)', TRUE),
  ('APBD_PROV', 'APBD Provinsi', FALSE),
  ('APBN', 'APBN', FALSE)
ON CONFLICT (kode) DO NOTHING;

INSERT INTO master_jenis_kontrak (kode, nama) VALUES
  ('HARGA_SATUAN', 'Harga Satuan'),
  ('LUMSUM', 'Lumsum'),
  ('GABUNGAN', 'Gabungan Lumsum dan Harga Satuan'),
  ('TERIMA_JADI', 'Terima Jadi'),
  ('PAYUNG', 'Kontrak Payung')
ON CONFLICT (kode) DO NOTHING;

INSERT INTO master_kategori_peraturan (kode, nama) VALUES
  ('UU', 'Undang-Undang'),
  ('PP', 'Peraturan Pemerintah'),
  ('PERPRES', 'Peraturan Presiden'),
  ('PERMEN', 'Peraturan Menteri'),
  ('PERDA', 'Peraturan Daerah'),
  ('PERBUP', 'Peraturan Bupati'),
  ('SE', 'Surat Edaran')
ON CONFLICT (kode) DO NOTHING;

INSERT INTO master_metode_pelatihan (kode, nama) VALUES
  ('DISTANCE_LEARNING', 'Pembelajaran Jarak Jauh'),
  ('HYBRID', 'Campuran (Hibrida)'),
  ('IBM', 'IBM'),
  ('LEMBAGA_PEMASYARAKATAN', 'Lembaga Pemasyarakatan'),
  ('MTU', 'MTU'),
  ('ON_THE_JOB_TRAINING', 'Praktik Kerja Lapangan'),
  ('REGULER', 'Reguler')
ON CONFLICT (kode) DO NOTHING;

-- Katalog 17 Simak (Lampiran B: 1.a.1, 2.a, 3 dengan kolom catatan menu; 14 lainnya UNVERIFIED)
INSERT INTO simak_definisi (kode, jenis_tertib, judul, status_verifikasi_definisi) VALUES
  ('1.a.1', 'USAHA', 'Pemenuhan persyaratan usaha rantai pasok sumber daya konstruksi (Material)', 'UNVERIFIED'),
  ('1.a.2', 'USAHA', 'Pemenuhan persyaratan usaha rantai pasok sumber daya konstruksi (Peralatan)', 'UNVERIFIED'),
  ('1.a.3', 'USAHA', 'Pemenuhan persyaratan usaha rantai pasok sumber daya konstruksi (Teknologi)', 'UNVERIFIED'),
  ('1.a.4', 'USAHA', 'Pemenuhan persyaratan usaha rantai pasok sumber daya konstruksi (Kategori 4)', 'UNVERIFIED'),
  ('1.a.5', 'USAHA', 'Pemenuhan persyaratan usaha rantai pasok sumber daya konstruksi (Kategori 5)', 'UNVERIFIED'),
  ('1.a.6', 'USAHA', 'Pemenuhan persyaratan usaha rantai pasok sumber daya konstruksi (Kategori 6)', 'UNVERIFIED'),
  ('1.b.1', 'USAHA', 'Kesesuaian jenis, sifat, klasifikasi, dan layanan usaha BUJK (Lampiran II)', 'UNVERIFIED'),
  ('1.b.2', 'USAHA', 'Kesesuaian bentuk dan kualifikasi usaha BUJK (Lampiran II)', 'UNVERIFIED'),
  ('1.c', 'USAHA', 'Pemenuhan persyaratan usaha jasa konstruksi (Lampiran II)', 'UNVERIFIED'),
  ('1.d', 'USAHA', 'Pelaksanaan pengembangan usaha berkelanjutan (Lampiran II)', 'UNVERIFIED'),
  ('1.e', 'USAHA', 'Pemenuhan sertifikasi badan usaha dan SKK (Lampiran II)', 'UNVERIFIED'),
  ('1.f', 'USAHA', 'Tertib usaha jasa konstruksi lainnya (Lampiran II)', 'UNVERIFIED'),
  ('2.a', 'PENYELENGGARAAN', 'Pemenuhan standar keamanan, keselamatan, kesehatan, keberlanjutan konstruksi', 'UNVERIFIED'),
  ('2.b', 'PENYELENGGARAAN', 'Pemilihan penyedia jasa konstruksi (Lampiran II)', 'UNVERIFIED'),
  ('2.c', 'PENYELENGGARAAN', 'Penyusunan dan pelaksanaan kontrak kerja konstruksi (Lampiran II)', 'UNVERIFIED'),
  ('2.d', 'PENYELENGGARAAN', 'Pengelolaan tenaga kerja dan produk konstruksi (Lampiran II)', 'UNVERIFIED'),
  ('3', 'PEMANFAATAN', 'Pemanfaatan produk konstruksi terhadap bangunan konstruksi', 'UNVERIFIED')
ON CONFLICT (kode) DO NOTHING;

-- Field Simak 1.a.1 (Lampiran B catatan menu)
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan
FROM simak_definisi sd,
(VALUES
  ('kualifikasi', 'Kualifikasi', 'TEXT', TRUE, 1),
  ('nama_produsen', 'Nama Produsen', 'TEXT', TRUE, 2),
  ('nama_pemilik', 'Nama Pemilik', 'TEXT', TRUE, 3),
  ('no_kontak', 'Nomor Kontak', 'TEXT', TRUE, 4),
  ('tanggal', 'Tanggal', 'DATE', TRUE, 5),
  ('kepemilikan_izin', 'Kepemilikan Izin', 'BOOLEAN', TRUE, 6),
  ('keabsahan_izin', 'Keabsahan Izin', 'BOOLEAN', TRUE, 7),
  ('kapasitas', 'Kapasitas', 'TEXT', TRUE, 8),
  ('izin_bb', 'Izin Bahan Baku (BB)', 'BOOLEAN', TRUE, 9),
  ('keabsahan_bb', 'Keabsahan Bahan Baku (BB)', 'BOOLEAN', TRUE, 10)
) AS v(kunci, label, tipe, wajib, urutan)
WHERE sd.kode = '1.a.1'
ON CONFLICT (simak_definisi_id, kunci) DO NOTHING;

-- Field Simak 2.a & 3 (Lampiran B catatan menu; master paket dirujuk FK pada 2.a)
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan
FROM simak_definisi sd,
(VALUES
  ('catatan_lapangan', 'Catatan Lapangan K4', 'TEXTAREA', FALSE, 1),
  ('penerapan_smkk', 'Penerapan Dokumen SMKK', 'BOOLEAN', TRUE, 2)
) AS v(kunci, label, tipe, wajib, urutan)
WHERE sd.kode = '2.a'
ON CONFLICT (simak_definisi_id, kunci) DO NOTHING;

INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan
FROM simak_definisi sd,
(VALUES
  ('nama_bangunan', 'Nama Bangunan', 'TEXT', TRUE, 1),
  ('lokasi', 'Lokasi Bangunan', 'TEXT', TRUE, 2),
  ('nama_pemilik', 'Nama Pemilik', 'TEXT', TRUE, 3),
  ('nama_pengelola', 'Nama Pengelola', 'TEXT', TRUE, 4),
  ('fungsi_bangunan', 'Kesesuaian Fungsi Bangunan', 'BOOLEAN', TRUE, 5)
) AS v(kunci, label, tipe, wajib, urutan)
WHERE sd.kode = '3'
ON CONFLICT (simak_definisi_id, kunci) DO NOTHING;

-- Butir Penilaian Default (placeholder sampai Lampiran II resmi diisi pada M0)
INSERT INTO simak_butir (simak_definisi_id, kode_butir, uraian_butir, bobot_skor, urutan)
SELECT id, 'B-01', 'Kepatuhan persyaratan administratif/teknis utama sesuai Lampiran II [UNVERIFIED]', 100, 1
FROM simak_definisi
ON CONFLICT (simak_definisi_id, kode_butir) DO NOTHING;

-- Sasaran Wajib Default per Simak
INSERT INTO simak_definisi_sasaran (simak_definisi_id, jenis_pemohon, wajib)
SELECT id, 'RANTAI_PASOK', TRUE FROM simak_definisi WHERE kode LIKE '1.a.%'
ON CONFLICT (simak_definisi_id, jenis_pemohon) DO NOTHING;

INSERT INTO simak_definisi_sasaran (simak_definisi_id, jenis_pemohon, wajib)
SELECT id, 'BUJK', TRUE FROM simak_definisi WHERE kode IN ('1.b.1','1.b.2','1.c','1.d','1.e','1.f','2.a')
ON CONFLICT (simak_definisi_id, jenis_pemohon) DO NOTHING;

INSERT INTO simak_definisi_sasaran (simak_definisi_id, jenis_pemohon, wajib)
SELECT id, 'PENGGUNA_JASA_PPK', TRUE FROM simak_definisi WHERE kode IN ('2.a','2.b','2.c','2.d')
ON CONFLICT (simak_definisi_id, jenis_pemohon) DO NOTHING;

INSERT INTO simak_definisi_sasaran (simak_definisi_id, jenis_pemohon, wajib)
SELECT id, 'PEMILIK_BANGUNAN', TRUE FROM simak_definisi WHERE kode = '3'
ON CONFLICT (simak_definisi_id, jenis_pemohon) DO NOTHING;
