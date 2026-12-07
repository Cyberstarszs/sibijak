-- Migration 023: Official SIPJAKI form schemas for all 17 Daftar Simak (1.a.1-1.f, 2.a-2.d, 3)

-- Helper: clear old generic fields on these 17 definitions (simak_isian.jawaban is JSONB, no FK to simak_field)
DELETE FROM simak_field
WHERE simak_definisi_id IN (
  SELECT id FROM simak_definisi WHERE kode IN (
    '1.a.1','1.a.2','1.a.3','1.a.4','1.a.5','1.a.6',
    '1.b.1','1.b.2','1.c','1.d','1.e','1.f',
    '2.a','2.b','2.c','2.d','3'
  )
);

-- 1.a.1: Produsen Rantai Pasok Material
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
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
  ('varian_produk', 'Detail Varian Produk Rantai Pasok Material', 'TABLE', FALSE, 11, '{"columns":[{"kunci":"nama_varian","label":"Nama Varian Produk","tipe":"TEXT","wajib":true},{"kunci":"nama_sub_varian","label":"Nama Sub Varian Produk","tipe":"TEXT","wajib":true},{"kunci":"merk","label":"Merk","tipe":"TEXT"},{"kunci":"sertifikat_tkdn","label":"Sertifikat TKDN","tipe":"SELECT","opsi":["Bersertifikat","Tidak Bersertifikat"]},{"kunci":"sertifikat_sni","label":"Sertifikat SNI","tipe":"SELECT","opsi":["Bersertifikat","Tidak Bersertifikat"]},{"kunci":"tercatat_simpk","label":"Tercatat dalam SIMPK","tipe":"SELECT","opsi":["Sudah Dicatatkan","Belum Dicatatkan"]},{"kunci":"no_registrasi","label":"No Registrasi","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.1';

-- 1.a.2: Distributor Rantai Pasok Material
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_distributor', 'Nama Distributor Rantai Pasok Material', 'TEXT', TRUE, 1, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 2, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 3, '["Sah","Tidak Sah"]'),
  ('varian_produk', 'Detail Varian Produk Distributor Material', 'TABLE', FALSE, 4, '{"columns":[{"kunci":"nama_varian","label":"Nama Varian Produk","tipe":"TEXT","wajib":true},{"kunci":"nama_sub_varian","label":"Nama Sub Varian Produk","tipe":"TEXT","wajib":true},{"kunci":"merk_produk","label":"Merk Produk","tipe":"TEXT"},{"kunci":"sertifikat_tkdn","label":"Sertifikat TKDN","tipe":"SELECT","opsi":["Bersertifikat","Tidak Bersertifikat"]},{"kunci":"sertifikat_sni","label":"Sertifikat SNI","tipe":"SELECT","opsi":["Bersertifikat","Tidak Bersertifikat"]},{"kunci":"tercantum_simpk","label":"Tercantum dalam SIMPK","tipe":"SELECT","opsi":["Sudah Dicatatkan","Belum Dicatatkan"]},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.2';

-- 1.a.3: Pemilik Peralatan BUJK
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_pemilik_alat', 'Nama Pemilik Peralatan BUJK', 'TEXT', TRUE, 1, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 2, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 3, '["Sah","Tidak Sah"]'),
  ('varian_peralatan', 'Detail Varian Peralatan BUJK', 'TABLE', FALSE, 4, '{"columns":[{"kunci":"nama_varian","label":"Nama Varian Peralatan","tipe":"TEXT","wajib":true},{"kunci":"nama_sub_varian","label":"Nama Sub Varian Peralatan","tipe":"TEXT"},{"kunci":"merk_peralatan","label":"Merk Peralatan","tipe":"TEXT"},{"kunci":"jumlah_unit","label":"Jumlah Unit","tipe":"NUMBER"},{"kunci":"surat_k3","label":"Surat K3","tipe":"SELECT","opsi":["Ada","Tidak Ada"]},{"kunci":"bukti_kepemilikan","label":"Bukti Kepemilikan","tipe":"SELECT","opsi":["Milik Sendiri","Sewa","Kerjasama"]},{"kunci":"tercatat_simpk","label":"Tercatat dalam SIMPK","tipe":"SELECT","opsi":["Sudah Dicatatkan","Belum Dicatatkan"]},{"kunci":"nomor_simpk","label":"Nomor SIMPK","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.3';

-- 1.a.4: Usaha Penyewaan Peralatan
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_usaha_sewa', 'Nama Usaha Penyewaan Peralatan', 'TEXT', TRUE, 1, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 2, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 3, '["Sah","Tidak Sah"]'),
  ('varian_peralatan', 'Detail Varian Peralatan Sewa', 'TABLE', FALSE, 4, '{"columns":[{"kunci":"nama_varian","label":"Nama Varian Peralatan","tipe":"TEXT","wajib":true},{"kunci":"nama_sub_varian","label":"Nama Sub Varian Peralatan","tipe":"TEXT"},{"kunci":"merk_peralatan","label":"Merk Peralatan","tipe":"TEXT"},{"kunci":"jumlah_unit","label":"Jumlah Unit","tipe":"NUMBER"},{"kunci":"surat_k3","label":"Surat K3","tipe":"SELECT","opsi":["Ada","Tidak Ada"]},{"kunci":"bukti_kepemilikan","label":"Bukti Kepemilikan","tipe":"SELECT","opsi":["Milik Sendiri","Sewa","Kerjasama"]},{"kunci":"pencatatan_simpk","label":"Pencatatan SIMPK","tipe":"SELECT","opsi":["Sudah Dicatatkan","Belum Dicatatkan"]},{"kunci":"nomor_simpk","label":"Nomor SIMPK","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.4';

-- 1.a.5: Distributor / Agen Tunggal Peralatan
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_distributor', 'Nama Distributor / Agen Tunggal', 'TEXT', TRUE, 1, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 2, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 3, '["Sah","Tidak Sah"]'),
  ('varian_peralatan', 'Detail Varian Peralatan Distributor/Agen', 'TABLE', FALSE, 4, '{"columns":[{"kunci":"nama_varian","label":"Nama Varian Peralatan","tipe":"TEXT","wajib":true},{"kunci":"nama_sub_varian","label":"Nama Sub Varian Peralatan","tipe":"TEXT"},{"kunci":"merk_peralatan","label":"Merk Peralatan","tipe":"TEXT"},{"kunci":"jumlah_unit","label":"Jumlah Unit","tipe":"NUMBER"},{"kunci":"surat_k3","label":"Surat K3","tipe":"SELECT","opsi":["Ada","Tidak Ada"]},{"kunci":"bukti_kepemilikan","label":"Bukti Kepemilikan","tipe":"SELECT","opsi":["Milik Sendiri","Sewa","Kerjasama"]},{"kunci":"tercantum_simpk","label":"Tercantum dalam SIMPK","tipe":"SELECT","opsi":["Sudah Dicatatkan","Belum Dicatatkan"]},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.5';

-- 1.a.6: Badan Usaha Rantai Pasok Teknologi
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_badan_usaha', 'Nama Badan Usaha Rantai Pasok Teknologi', 'TEXT', TRUE, 1, NULL),
  ('kepemilikan_izin', 'Kepemilikan Perizinan Berusaha', 'SELECT', TRUE, 2, '["Memiliki","Tidak Memiliki"]'),
  ('keabsahan_izin', 'Keabsahan Perizinan Berusaha', 'SELECT', TRUE, 3, '["Sah","Tidak Sah"]'),
  ('daftar_teknologi', 'Detail Teknologi Konstruksi', 'TABLE', FALSE, 4, '{"columns":[{"kunci":"nama_teknologi","label":"Nama Teknologi","tipe":"TEXT","wajib":true},{"kunci":"bidang_usaha","label":"Bidang Usaha Teknologi","tipe":"TEXT"},{"kunci":"tercantum_haki","label":"Tercantum dalam HAKI","tipe":"SELECT","opsi":["Tercantum","Tidak Tercantum"]},{"kunci":"nomor_haki","label":"Nomor HAKI","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.a.6';

-- 1.b.1: Kesesuaian Jenis, Sifat, Klasifikasi, dan Layanan Usaha BUJK
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_badan_usaha', 'Nama Badan Usaha', 'TEXT', TRUE, 1, NULL),
  ('status_perizinan', 'Status Perizinan Berusaha', 'SELECT', TRUE, 2, '["Terverifikasi","Belum Terverifikasi"]'),
  ('nib', 'Nomor Induk Berusaha (NIB)', 'TEXT', TRUE, 3, NULL),
  ('detail_kesesuaian', 'Detail Kesesuaian Paket & SBU', 'TABLE', FALSE, 4, '{"columns":[{"kunci":"nama_paket","label":"Nama Paket Pekerjaan","tipe":"TEXT","wajib":true},{"kunci":"jenis","label":"Jenis","tipe":"TEXT"},{"kunci":"sifat","label":"Sifat","tipe":"TEXT"},{"kunci":"subklasifikasi","label":"Subklasifikasi","tipe":"TEXT"},{"kunci":"layanan_usaha","label":"Layanan Usaha","tipe":"TEXT"},{"kunci":"kesesuaian_jenis","label":"Kesesuaian Jenis","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},{"kunci":"kesesuaian_sifat","label":"Kesesuaian Sifat","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},{"kunci":"kesesuaian_subklasifikasi","label":"Kesesuaian Subklasifikasi","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},{"kunci":"kesesuaian_layanan","label":"Kesesuaian Layanan","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.b.1';

-- 1.b.2: Kesesuaian Bentuk dan Kualifikasi Usaha BUJK
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_badan_usaha', 'Nama Badan Usaha', 'TEXT', TRUE, 1, NULL),
  ('status_perizinan', 'Status Perizinan Berusaha', 'SELECT', TRUE, 2, '["Terverifikasi","Belum Terverifikasi"]'),
  ('nib', 'Nomor Induk Berusaha (NIB)', 'TEXT', TRUE, 3, NULL),
  ('detail_bentuk_kualifikasi', 'Detail Bentuk & Kualifikasi Usaha', 'TABLE', FALSE, 4, '{"columns":[{"kunci":"nama_paket","label":"Nama Paket Pekerjaan","tipe":"TEXT","wajib":true},{"kunci":"bentuk","label":"Bentuk Usaha","tipe":"TEXT"},{"kunci":"kualifikasi","label":"Kualifikasi","tipe":"TEXT"},{"kunci":"kesesuaian_bentuk","label":"Kesesuaian Bentuk","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},{"kunci":"kesesuaian_kualifikasi","label":"Kesesuaian Kualifikasi","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.b.2';

-- 1.c: Pemenuhan Persyaratan Usaha BUJK (Sertifikat Standar)
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_badan_usaha', 'Nama Badan Usaha', 'TEXT', TRUE, 1, NULL),
  ('detail_persyaratan', 'Detail Pemeriksaan Sertifikat Standar BUJK', 'TABLE', FALSE, 2, '{"columns":[{"kunci":"nama_bujk","label":"Nama BUJK","tipe":"TEXT","wajib":true},{"kunci":"nib","label":"NIB","tipe":"TEXT"},{"kunci":"pjbu","label":"PJBU","tipe":"TEXT"},{"kunci":"jenis_usaha","label":"Jenis Usaha","tipe":"TEXT"},{"kunci":"klasifikasi","label":"Klasifikasi/Subklasifikasi","tipe":"TEXT"},{"kunci":"nomor_sertifikat","label":"Nomor Sertifikat Standar","tipe":"TEXT"},{"kunci":"kesimpulan","label":"Kesimpulan","tipe":"SELECT","opsi":["Memenuhi","Belum Memenuhi"]},{"kunci":"catatan","label":"Catatan Pemeriksaan","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.c';

-- 1.d: Pemenuhan Persyaratan Tenaga Kerja Konstruksi (PJBU / PJTBU / PJSKBU)
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_badan_usaha', 'Nama Badan Usaha', 'TEXT', TRUE, 1, NULL),
  ('nib', 'NIB', 'TEXT', TRUE, 2, NULL),
  ('detail_pjbu', 'Detail PJBU', 'TABLE', FALSE, 3, '{"columns":[{"kunci":"nama","label":"Nama","tipe":"TEXT","wajib":true},{"kunci":"alamat","label":"Alamat/Kota","tipe":"TEXT"},{"kunci":"no_identitas","label":"No Identitas","tipe":"TEXT"},{"kunci":"kesimpulan","label":"Kesimpulan","tipe":"SELECT","opsi":["Memenuhi","Belum Memenuhi"]},{"kunci":"catatan","label":"Catatan Pemeriksaan","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}'),
  ('detail_pjtbu', 'Detail PJTBU & PJSKBU (SKK)', 'TABLE', FALSE, 4, '{"columns":[{"kunci":"nama","label":"Nama","tipe":"TEXT","wajib":true},{"kunci":"alamat","label":"Alamat/Kota","tipe":"TEXT"},{"kunci":"klasifikasi_bu","label":"Klasifikasi Badan Usaha","tipe":"TEXT"},{"kunci":"kualifikasi","label":"Kualifikasi","tipe":"TEXT"},{"kunci":"skk","label":"Sertifikat Kompetensi Kerja","tipe":"TEXT"},{"kunci":"kompetensi","label":"Kompetensi (Keahlian)","tipe":"TEXT"},{"kunci":"jenjang","label":"Jenjang Keahlian","tipe":"TEXT"},{"kunci":"no_reg_skk","label":"No. Reg. SKK","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.d';

-- 1.e: Pemegang Sertifikat Standar & Klasifikasi
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('detail_pemegang', 'Detail Pemegang Sertifikat Standar', 'TABLE', FALSE, 1, '{"columns":[{"kunci":"nomor_sertifikat","label":"Nomor Sertifikat Standar","tipe":"TEXT","wajib":true},{"kunci":"nib","label":"NIB","tipe":"TEXT"},{"kunci":"pemegang","label":"Pemegang Sertifikat Standar","tipe":"TEXT"},{"kunci":"klasifikasi","label":"Klasifikasi/Subklasifikasi","tipe":"TEXT"},{"kunci":"kesimpulan","label":"Kesimpulan","tipe":"SELECT","opsi":["Memenuhi","Belum Memenuhi"]},{"kunci":"catatan","label":"Catatan Pemeriksaan","tipe":"TEXT"},{"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.e';

-- 1.f: Pengembangan Usaha Berkelanjutan
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_badan_usaha', 'Nama Badan Usaha', 'TEXT', TRUE, 1, NULL),
  ('nib', 'NIB', 'TEXT', TRUE, 2, NULL),
  ('detail_pengembangan', 'Detail Pengembangan Usaha Berkelanjutan', 'TABLE', FALSE, 3, '{"columns":[{"kunci":"pengembangan","label":"Pengembangan Usaha Berkelanjutan","tipe":"TEXT","wajib":true},{"kunci":"indikator","label":"Indikator / Sub Indikator","tipe":"TEXT"},{"kunci":"dokumen_diperiksa","label":"Dokumen yang Diperiksa","tipe":"TEXT"},{"kunci":"cara_pemeriksaan","label":"Cara Pemeriksaan","tipe":"TEXT"},{"kunci":"hasil_pemeriksaan","label":"Hasil Pemeriksaan","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai","Tidak Berlaku"]},{"kunci":"catatan","label":"Catatan Pemeriksaan","tipe":"TEXT"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '1.f';

-- 2.a: Tertib Penyelenggaraan - Pemilihan Penyedia / SMKK
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_proyek', 'Nama Proyek Konstruksi', 'TEXT', TRUE, 1, NULL),
  ('nomor_kontrak', 'Nomor Kontrak', 'TEXT', TRUE, 2, NULL),
  ('nilai_proyek', 'Nilai Proyek', 'TEXT', FALSE, 3, NULL),
  ('waktu_pelaksanaan', 'Waktu Pelaksanaan', 'TEXT', TRUE, 4, NULL),
  ('penyedia_jasa', 'Penyedia Jasa', 'TEXT', TRUE, 5, NULL),
  ('nama_skpd', 'Nama SKPD', 'TEXT', TRUE, 6, NULL),
  ('detail_pengawasan', 'Detail Lingkup & Indikator Pengawasan', 'TABLE', FALSE, 7, '{"columns":[{"kunci":"lingkup","label":"Lingkup Pengawasan","tipe":"TEXT","wajib":true},{"kunci":"indikator","label":"Indikator","tipe":"TEXT"},{"kunci":"dokumen_diperiksa","label":"Dokumen yang Diperiksa","tipe":"TEXT"},{"kunci":"cara_pemeriksaan","label":"Cara Pemeriksaan","tipe":"TEXT"},{"kunci":"dokumen","label":"Dokumen / Link","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '2.a';

-- 2.b: Tertib Penyelenggaraan - Pengadaan
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_proyek', 'Nama Proyek Konstruksi', 'TEXT', TRUE, 1, NULL),
  ('nomor_kontrak', 'Nomor Kontrak', 'TEXT', TRUE, 2, NULL),
  ('nilai_proyek', 'Nilai Proyek', 'TEXT', FALSE, 3, NULL),
  ('waktu_pelaksanaan', 'Waktu Pelaksanaan', 'TEXT', TRUE, 4, NULL),
  ('penyedia_jasa', 'Penyedia Jasa', 'TEXT', TRUE, 5, NULL),
  ('nama_satker', 'Nama Satuan Kerja', 'TEXT', TRUE, 6, NULL),
  ('perangkat_daerah', 'Perangkat Daerah', 'TEXT', TRUE, 7, NULL),
  ('detail_pengawasan', 'Detail Lingkup & Indikator Pengawasan', 'TABLE', FALSE, 8, '{"columns":[{"kunci":"lingkup","label":"Lingkup Pengawasan","tipe":"TEXT","wajib":true},{"kunci":"indikator","label":"Indikator","tipe":"TEXT"},{"kunci":"dokumen_diperiksa","label":"Dokumen yang Diperiksa","tipe":"TEXT"},{"kunci":"cara_pemeriksaan","label":"Cara Pemeriksaan","tipe":"TEXT"},{"kunci":"dokumen","label":"Dokumen / Link","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '2.b';

-- 2.c & 2.d: Tertib Penyelenggaraan - Kontrak & Tenaga Kerja/Produk
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT sd.id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_proyek', 'Nama Proyek Konstruksi', 'TEXT', TRUE, 1, NULL),
  ('nomor_kontrak', 'Nomor Kontrak / Perjanjian', 'TEXT', TRUE, 2, NULL),
  ('nilai_proyek', 'Nilai Proyek', 'TEXT', FALSE, 3, NULL),
  ('waktu_pelaksanaan', 'Waktu Pelaksanaan', 'TEXT', TRUE, 4, NULL),
  ('penyedia_jasa', 'Penyedia Jasa', 'TEXT', TRUE, 5, NULL),
  ('pemilik_pekerjaan', 'Nama Pemilik Pekerjaan', 'TEXT', TRUE, 6, NULL),
  ('detail_pengawasan', 'Detail Lingkup & Indikator Pengawasan', 'TABLE', FALSE, 7, '{"columns":[{"kunci":"lingkup","label":"Lingkup Pengawasan","tipe":"TEXT","wajib":true},{"kunci":"indikator","label":"Indikator","tipe":"TEXT"},{"kunci":"dokumen_diperiksa","label":"Dokumen yang Diperiksa","tipe":"TEXT"},{"kunci":"cara_pemeriksaan","label":"Cara Pemeriksaan","tipe":"TEXT"},{"kunci":"dokumen","label":"Dokumen / Link","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode IN ('2.c', '2.d');

-- 3: Tertib Pemanfaatan Produk Konstruksi
INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT id, v.kunci, v.label, v.tipe, v.wajib, v.urutan, v.opsi::jsonb
FROM simak_definisi sd, (VALUES
  ('nama_bangunan', 'Nama Bangunan', 'TEXT', TRUE, 1, NULL),
  ('lokasi', 'Lokasi', 'TEXT', TRUE, 2, NULL),
  ('nama_pemilik', 'Nama Pemilik Bangunan', 'TEXT', TRUE, 3, NULL),
  ('nama_pengelola', 'Nama Pengelola Bangunan', 'TEXT', TRUE, 4, NULL),
  ('detail_pemanfaatan', 'Detail Lingkup & Indikator Pemanfaatan', 'TABLE', FALSE, 5, '{"columns":[{"kunci":"lingkup","label":"Lingkup Pengawasan","tipe":"TEXT","wajib":true},{"kunci":"indikator","label":"Indikator","tipe":"TEXT"},{"kunci":"dokumen_diperiksa","label":"Dokumen yang Diperiksa","tipe":"TEXT"},{"kunci":"cara_pemeriksaan","label":"Cara Pemeriksaan","tipe":"TEXT"},{"kunci":"dokumen","label":"Dokumen / Link","tipe":"FILE_OR_LINK"}]}')
) AS v(kunci, label, tipe, wajib, urutan, opsi)
WHERE sd.kode = '3';
