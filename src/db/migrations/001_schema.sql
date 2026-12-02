-- SIPJAKI Kabupaten Pamekasan - Schema v1.1
-- Sesuai SRS Bagian 4, 5, 6, 7, 9, 10

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- MASTER DATA & KONFIGURASI
-- ============================================================================

CREATE TABLE IF NOT EXISTS konfigurasi_wilayah (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  provinsi TEXT NOT NULL DEFAULT 'Jawa Timur',
  kabupaten TEXT NOT NULL DEFAULT 'Kabupaten Pamekasan',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID
);

CREATE TABLE IF NOT EXISTS konfigurasi_tahun (
  tahun INTEGER PRIMARY KEY CHECK (tahun BETWEEN 2000 AND 2100),
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  kecelakaan_nihil BOOLEAN NOT NULL DEFAULT FALSE,
  kecelakaan_nihil_catatan TEXT,
  kecelakaan_nihil_oleh_petugas_id UUID,
  kecelakaan_nihil_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS master_sumber_dana (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  dalam_kewenangan_kabupaten BOOLEAN NOT NULL DEFAULT TRUE,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS master_jenis_kontrak (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS master_kualifikasi_usaha (
  kode TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  dalam_kewenangan_kabupaten BOOLEAN NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS master_kategori_peraturan (
  kode TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS master_metode_pelatihan (
  kode TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS hari_libur (
  tanggal DATE PRIMARY KEY,
  keterangan TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID
);

-- ============================================================================
-- PENGGUNA, FILE, DAN PEMOHON
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('ADMIN_DINAS', 'PUBLIK')),
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  status_akun TEXT NOT NULL DEFAULT 'BELUM_VERIFIKASI_KONTAK'
    CHECK (status_akun IN ('BELUM_VERIFIKASI_KONTAK', 'AKTIF', 'NONAKTIF')),
  email_verified_at TIMESTAMPTZ,
  mfa_secret TEXT,
  last_login TIMESTAMPTZ,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_active
  ON users (LOWER(email)) WHERE deleted_at IS NULL;

-- Satu akun ADMIN_DINAS aktif (INV / Bagian 3.1)
CREATE UNIQUE INDEX IF NOT EXISTS uq_single_admin_dinas
  ON users (role) WHERE role = 'ADMIN_DINAS' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS auth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  jenis TEXT NOT NULL CHECK (jenis IN ('VERIFIKASI_EMAIL', 'RESET_PASSWORD')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS file (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama_asli TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL,
  ukuran BIGINT NOT NULL CHECK (ukuran > 0),
  checksum TEXT NOT NULL,
  pemilik_id UUID REFERENCES users(id),
  encrypted_at_rest BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS pemohon (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  status_registrasi TEXT NOT NULL DEFAULT 'TERDAFTAR'
    CHECK (status_registrasi IN ('TERDAFTAR', 'TAMU_BELUM_TERDAFTAR')),
  jenis_pemohon TEXT NOT NULL
    CHECK (jenis_pemohon IN ('BUJK', 'RANTAI_PASOK', 'PENGGUNA_JASA_PPK', 'PEMILIK_BANGUNAN')),
  sub_jenis TEXT CHECK (sub_jenis IN ('BADAN', 'PERORANGAN')),
  nama TEXT NOT NULL,
  nib TEXT,
  npwp_encrypted TEXT,
  npwp_hash TEXT,
  nik_encrypted TEXT,
  nik_hash TEXT,
  alamat TEXT,
  kontak TEXT,
  kualifikasi_usaha TEXT REFERENCES master_kualifikasi_usaha(kode),
  status_verifikasi TEXT NOT NULL DEFAULT 'MENUNGGU_VERIFIKASI'
    CHECK (status_verifikasi IN ('DRAFT', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pemohon_user_active
  ON pemohon (user_id) WHERE user_id IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pemohon_nib_active
  ON pemohon (nib) WHERE nib IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pemohon_nik_hash_active
  ON pemohon (nik_hash) WHERE nik_hash IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS pemohon_dokumen (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemohon_id UUID NOT NULL REFERENCES pemohon(id),
  jenis TEXT NOT NULL CHECK (jenis IN ('NIB', 'NPWP', 'KTP', 'SK')),
  file_id UUID NOT NULL REFERENCES file(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  deleted_at TIMESTAMPTZ
);

-- ============================================================================
-- REGISTRI OBJEK & PAKET PEKERJAAN (MASTER D-09)
-- ============================================================================

CREATE TABLE IF NOT EXISTS objek (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemohon_id UUID REFERENCES pemohon(id),
  tipe TEXT NOT NULL CHECK (tipe IN ('USAHA', 'PAKET', 'BANGUNAN')),
  nama TEXT NOT NULL,
  lokasi TEXT,
  koordinat TEXT,
  dalam_kewenangan BOOLEAN NOT NULL DEFAULT TRUE,
  is_kewenangan_override BOOLEAN NOT NULL DEFAULT FALSE,
  alasan_override TEXT,
  status_verifikasi TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status_verifikasi IN ('DRAFT', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS paket_pekerjaan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  objek_id UUID NOT NULL REFERENCES objek(id),
  tahun INTEGER NOT NULL REFERENCES konfigurasi_tahun(tahun),
  tahun_mulai INTEGER NOT NULL,
  tahun_selesai INTEGER NOT NULL,
  nama TEXT NOT NULL,
  nilai_kontrak NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (nilai_kontrak >= 0),
  progres_fisik NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progres_fisik BETWEEN 0 AND 100),
  progres_keuangan NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progres_keuangan BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'BERJALAN',
  mulai DATE NOT NULL,
  selesai DATE NOT NULL,
  fisik_bulan JSONB DEFAULT '{}'::jsonb,
  keuangan_bulan JSONB DEFAULT '{}'::jsonb,
  sumber_dana_id UUID NOT NULL REFERENCES master_sumber_dana(id),
  pengguna_jasa_pemohon_id UUID REFERENCES pemohon(id),
  penyedia_pemohon_id UUID NOT NULL REFERENCES pemohon(id),
  jenis_kontrak_id UUID NOT NULL REFERENCES master_jenis_kontrak(id),
  karakteristik TEXT NOT NULL CHECK (karakteristik IN ('TAHUN_TUNGGAL', 'TAHUN_JAMAK')),
  nomor_kontrak TEXT NOT NULL,
  skpd TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (selesai >= mulai),
  CHECK (tahun_selesai >= tahun_mulai)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_paket_tahun_nomor_kontrak
  ON paket_pekerjaan (tahun, LOWER(nomor_kontrak)) WHERE deleted_at IS NULL;

-- ============================================================================
-- PERSONALIA, PERENCANAAN, DAN PENUGASAN
-- ============================================================================

CREATE TABLE IF NOT EXISTS petugas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT NOT NULL,
  nip TEXT NOT NULL,
  jabatan TEXT NOT NULL,
  peran TEXT NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_petugas_nip_active
  ON petugas (nip) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS rencana (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tahun INTEGER NOT NULL REFERENCES konfigurasi_tahun(tahun),
  jenis_tertib TEXT NOT NULL CHECK (jenis_tertib IN ('USAHA', 'PENYELENGGARAAN', 'PEMANFAATAN')),
  judul TEXT NOT NULL,
  anggaran_pagu NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (anggaran_pagu >= 0),
  anggaran_realisasi NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (anggaran_realisasi >= 0),
  sumber_dana_id UUID REFERENCES master_sumber_dana(id),
  catatan_target TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'AKTIF_DISAHKAN', 'SELESAI')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS rencana_objek (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rencana_id UUID NOT NULL REFERENCES rencana(id),
  objek_id UUID NOT NULL REFERENCES objek(id),
  jadwal_mulai DATE,
  jadwal_selesai DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  deleted_at TIMESTAMPTZ,
  CHECK (jadwal_selesai IS NULL OR jadwal_mulai IS NULL OR jadwal_selesai >= jadwal_mulai)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rencana_objek_active
  ON rencana_objek (rencana_id, objek_id) WHERE deleted_at IS NULL;

-- ============================================================================
-- INSIDENTAL, PENGADUAN, KECELAKAAN, SANKSI
-- ============================================================================

CREATE TABLE IF NOT EXISTS kecelakaan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  paket_id UUID NOT NULL REFERENCES paket_pekerjaan(id),
  pemohon_id UUID REFERENCES pemohon(id),
  lokasi TEXT NOT NULL,
  waktu TIMESTAMPTZ NOT NULL,
  deskripsi TEXT NOT NULL,
  korban_meninggal INTEGER NOT NULL DEFAULT 0 CHECK (korban_meninggal >= 0),
  korban_luka INTEGER NOT NULL DEFAULT 0 CHECK (korban_luka >= 0),
  kerugian_rupiah NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (kerugian_rupiah >= 0),
  masalah TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS pengaduan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tiket TEXT NOT NULL UNIQUE,
  objek_id UUID REFERENCES objek(id),
  nama_pelapor TEXT,
  kontak TEXT,
  uraian TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DITERIMA'
    CHECK (status IN (
      'DITERIMA',
      'DAPAT_DITINDAKLANJUTI',
      'TIDAK_DAPAT_DITINDAKLANJUTI',
      'INSIDENTAL_DIBUAT',
      'SELESAI'
    )),
  hasil_validasi TEXT,
  alasan TEXT,
  catatan_pemberitahuan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS pengaduan_lampiran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pengaduan_id UUID NOT NULL REFERENCES pengaduan(id),
  file_id UUID NOT NULL REFERENCES file(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS insidental (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemicu TEXT NOT NULL CHECK (
    pemicu IN (
      'KECELAKAAN',
      'KEGAGALAN_BANGUNAN',
      'SOSIAL_LINGKUNGAN',
      'PENGADUAN',
      'REKOMENDASI_RUTIN'
    )
  ),
  referensi_id UUID,
  objek_id UUID REFERENCES objek(id),
  judul TEXT NOT NULL,
  uraian TEXT,
  status TEXT NOT NULL DEFAULT 'TERBUKA' CHECK (status IN ('TERBUKA', 'SELESAI')),
  no_sk_tim TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS penugasan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rencana_id UUID REFERENCES rencana(id),
  insidental_id UUID REFERENCES insidental(id),
  petugas_id UUID NOT NULL REFERENCES petugas(id),
  no_sk TEXT NOT NULL,
  tanggal_sk DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  deleted_at TIMESTAMPTZ,
  CHECK (
    (rencana_id IS NOT NULL AND insidental_id IS NULL) OR
    (rencana_id IS NULL AND insidental_id IS NOT NULL)
  )
);

-- ============================================================================
-- SIMAK (DINAMIS), PENILAIAN, REKOMENDASI, TINDAK LANJUT
-- ============================================================================

CREATE TABLE IF NOT EXISTS simak_definisi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode TEXT NOT NULL UNIQUE,
  jenis_tertib TEXT NOT NULL CHECK (jenis_tertib IN ('USAHA', 'PENYELENGGARAAN', 'PEMANFAATAN')),
  judul TEXT NOT NULL,
  sumber_lampiran TEXT NOT NULL DEFAULT 'Lampiran II Permen PUPR 1/2023',
  status_verifikasi_definisi TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (status_verifikasi_definisi IN ('UNVERIFIED', 'OK')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS simak_definisi_sasaran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simak_definisi_id UUID NOT NULL REFERENCES simak_definisi(id),
  jenis_pemohon TEXT NOT NULL
    CHECK (jenis_pemohon IN ('BUJK', 'RANTAI_PASOK', 'PENGGUNA_JASA_PPK', 'PEMILIK_BANGUNAN')),
  wajib BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (simak_definisi_id, jenis_pemohon)
);

CREATE TABLE IF NOT EXISTS simak_field (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simak_definisi_id UUID NOT NULL REFERENCES simak_definisi(id),
  kunci TEXT NOT NULL,
  label TEXT NOT NULL,
  tipe TEXT NOT NULL CHECK (tipe IN ('TEXT', 'NUMBER', 'DATE', 'BOOLEAN', 'SELECT', 'TEXTAREA')),
  wajib BOOLEAN NOT NULL DEFAULT FALSE,
  urutan INTEGER NOT NULL DEFAULT 1,
  opsi JSONB,
  UNIQUE (simak_definisi_id, kunci)
);

CREATE TABLE IF NOT EXISTS simak_butir (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simak_definisi_id UUID NOT NULL REFERENCES simak_definisi(id),
  kode_butir TEXT NOT NULL,
  uraian_butir TEXT NOT NULL,
  bobot_skor NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK (bobot_skor >= 0),
  urutan INTEGER NOT NULL DEFAULT 1,
  UNIQUE (simak_definisi_id, kode_butir)
);

CREATE TABLE IF NOT EXISTS permintaan_simak (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rencana_id UUID REFERENCES rencana(id),
  insidental_id UUID REFERENCES insidental(id),
  jenis_pengawasan TEXT NOT NULL CHECK (jenis_pengawasan IN ('RUTIN', 'INSIDENTAL')),
  objek_id UUID NOT NULL REFERENCES objek(id),
  simak_definisi_id UUID NOT NULL REFERENCES simak_definisi(id),
  sasaran_peran TEXT NOT NULL DEFAULT 'PEMILIK'
    CHECK (sasaran_peran IN ('PEMILIK', 'PPK', 'PENYEDIA_BUJK')),
  tanggal_kirim TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tenggat TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'DIMINTA'
    CHECK (status IN (
      'DIMINTA',
      'DISAMPAIKAN',
      'TIDAK_MENYAMPAIKAN',
      'TERVERIFIKASI',
      'LEWAT_TENGGAT_PERBAIKAN'
    )),
  dibuat_oleh_petugas_id UUID NOT NULL REFERENCES petugas(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (
    (jenis_pengawasan = 'RUTIN' AND rencana_id IS NOT NULL AND insidental_id IS NULL) OR
    (jenis_pengawasan = 'INSIDENTAL' AND insidental_id IS NOT NULL AND rencana_id IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS simak_isian (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  permintaan_id UUID NOT NULL REFERENCES permintaan_simak(id),
  versi INTEGER NOT NULL DEFAULT 1 CHECK (versi >= 1),
  is_versi_aktif BOOLEAN NOT NULL DEFAULT TRUE,
  tanggal_pengawasan DATE,
  jawaban JSONB NOT NULL DEFAULT '{}'::jsonb,
  skor_total NUMERIC(6,2),
  kesimpulan TEXT,
  status_verifikasi TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status_verifikasi IN ('DRAFT', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  tenggat_perbaikan TIMESTAMPTZ,
  diverifikasi_oleh_petugas_id UUID REFERENCES petugas(id),
  diverifikasi_at TIMESTAMPTZ,
  diinput_admin BOOLEAN NOT NULL DEFAULT FALSE,
  diinput_oleh_petugas_id UUID REFERENCES petugas(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_simak_isian_versi_active
  ON simak_isian (permintaan_id, versi) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS simak_penilaian (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simak_isian_id UUID NOT NULL REFERENCES simak_isian(id),
  simak_butir_id UUID NOT NULL REFERENCES simak_butir(id),
  hasil TEXT NOT NULL CHECK (hasil IN ('SESUAI', 'TIDAK', 'NA')),
  temuan TEXT,
  skor NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (skor >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (simak_isian_id, simak_butir_id)
);

CREATE TABLE IF NOT EXISTS simak_lampiran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simak_isian_id UUID NOT NULL REFERENCES simak_isian(id),
  file_id UUID NOT NULL REFERENCES file(id),
  jenis TEXT NOT NULL CHECK (jenis IN ('SURAT_PERNYATAAN', 'BUKTI')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS rekomendasi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simak_isian_id UUID NOT NULL REFERENCES simak_isian(id),
  objek_id UUID NOT NULL REFERENCES objek(id),
  uraian TEXT NOT NULL,
  tindakan TEXT NOT NULL,
  tenggat TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN (
      'DRAFT',
      'DISAMPAIKAN',
      'MENUNGGU_TINDAK_LANJUT',
      'SELESAI',
      'LEWAT_TENGGAT'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS tindak_lanjut (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rekomendasi_id UUID NOT NULL REFERENCES rekomendasi(id),
  versi INTEGER NOT NULL DEFAULT 1 CHECK (versi >= 1),
  uraian TEXT NOT NULL,
  file_id UUID REFERENCES file(id),
  status_verifikasi TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status_verifikasi IN ('DRAFT', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS sanksi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  objek_id UUID NOT NULL REFERENCES objek(id),
  insidental_id UUID REFERENCES insidental(id),
  rekomendasi_id UUID REFERENCES rekomendasi(id),
  jenis TEXT NOT NULL CHECK (jenis IN ('PERINGATAN', 'DENDA', 'HENTI_SEMENTARA', 'PEMBERHENTIAN')),
  nominal NUMERIC(18,2) CHECK (nominal IS NULL OR nominal >= 0),
  uraian TEXT,
  status TEXT NOT NULL DEFAULT 'DIREKOMENDASIKAN_KADIS'
    CHECK (status IN (
      'DIREKOMENDASIKAN_KADIS',
      'DISETUJUI_BUPATI',
      'DITOLAK_BUPATI',
      'SELESAI',
      'DICABUT'
    )),
  no_keputusan_bupati TEXT,
  tanggal_keputusan DATE,
  file_id UUID REFERENCES file(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (
    status = 'DIREKOMENDASIKAN_KADIS' OR
    (no_keputusan_bupati IS NOT NULL AND tanggal_keputusan IS NOT NULL)
  )
);

-- ============================================================================
-- PELAPORAN (PELAKU & PENGAWASAN DINAS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS laporan_pelaku (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemohon_id UUID NOT NULL REFERENCES pemohon(id),
  objek_id UUID REFERENCES objek(id),
  jenis TEXT NOT NULL CHECK (jenis IN ('USAHA_TAHUNAN', 'PENYELENGGARAAN', 'PEMANFAATAN')),
  tahun INTEGER NOT NULL REFERENCES konfigurasi_tahun(tahun),
  periode TEXT NOT NULL DEFAULT 'TAHUNAN',
  versi INTEGER NOT NULL DEFAULT 1 CHECK (versi >= 1),
  is_versi_aktif BOOLEAN NOT NULL DEFAULT TRUE,
  file_id UUID NOT NULL REFERENCES file(id),
  status_verifikasi TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status_verifikasi IN ('DRAFT', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  tenggat TIMESTAMPTZ,
  terlambat BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_laporan_pelaku_active_slot
  ON laporan_pelaku (pemohon_id, objek_id, jenis, tahun, periode)
  NULLS NOT DISTINCT
  WHERE deleted_at IS NULL AND is_versi_aktif = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_laporan_pelaku_versi
  ON laporan_pelaku (pemohon_id, objek_id, jenis, tahun, periode, versi)
  NULLS NOT DISTINCT
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS laporan_pengawasan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jenis TEXT NOT NULL CHECK (jenis IN ('RUTIN', 'INSIDENTAL', 'TAHUNAN')),
  jenis_tertib TEXT CHECK (jenis_tertib IN ('USAHA', 'PENYELENGGARAAN', 'PEMANFAATAN')),
  tahun INTEGER NOT NULL REFERENCES konfigurasi_tahun(tahun),
  periode TEXT,
  judul TEXT NOT NULL,
  ringkasan JSONB DEFAULT '{}'::jsonb,
  file_id UUID REFERENCES file(id),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'TERVERIFIKASI')),
  alasan_tolak TEXT,
  dihasilkan_otomatis BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS laporan_pengawasan_rekomendasi (
  laporan_pengawasan_id UUID NOT NULL REFERENCES laporan_pengawasan(id),
  rekomendasi_id UUID NOT NULL REFERENCES rekomendasi(id),
  PRIMARY KEY (laporan_pengawasan_id, rekomendasi_id)
);

-- ============================================================================
-- MODUL SIPJAKI & PELATIHAN TKK
-- ============================================================================

CREATE TABLE IF NOT EXISTS profil_opd (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tahun INTEGER NOT NULL REFERENCES konfigurasi_tahun(tahun),
  tipe_opd TEXT NOT NULL,
  kategori TEXT NOT NULL,
  bidang TEXT NOT NULL,
  seksi TEXT NOT NULL,
  level_suburusan TEXT NOT NULL,
  alamat TEXT NOT NULL,
  telepon TEXT NOT NULL,
  email TEXT NOT NULL,
  website TEXT,
  jumlah_pns INTEGER NOT NULL DEFAULT 0 CHECK (jumlah_pns >= 0),
  pejabat_manajerial INTEGER NOT NULL DEFAULT 0 CHECK (pejabat_manajerial >= 0),
  pejabat_fungsional INTEGER NOT NULL DEFAULT 0 CHECK (pejabat_fungsional >= 0),
  jumlah_p3k INTEGER NOT NULL DEFAULT 0 CHECK (jumlah_p3k >= 0),
  jumlah_non_asn INTEGER NOT NULL DEFAULT 0 CHECK (jumlah_non_asn >= 0),
  data_pendukung JSONB NOT NULL DEFAULT '{}'::jsonb,
  pelaksanaan_pengawasan JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_profil_opd_tahun
  ON profil_opd (tahun) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS berita (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  judul TEXT NOT NULL,
  slug TEXT NOT NULL,
  isi TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
  dilihat INTEGER NOT NULL DEFAULT 0 CHECK (dilihat >= 0),
  tgl_publish TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_berita_slug_active
  ON berita (slug) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS peraturan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kategori TEXT NOT NULL REFERENCES master_kategori_peraturan(kode),
  judul TEXT NOT NULL,
  nomor TEXT NOT NULL,
  tahun INTEGER NOT NULL CHECK (tahun BETWEEN 1945 AND 2100),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
  tautan_eksternal TEXT,
  file_id UUID REFERENCES file(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS pelatihan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tahun INTEGER NOT NULL REFERENCES konfigurasi_tahun(tahun),
  nama TEXT NOT NULL,
  metode TEXT NOT NULL REFERENCES master_metode_pelatihan(kode),
  lokasi TEXT NOT NULL,
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (tanggal_selesai >= tanggal_mulai)
);

CREATE TABLE IF NOT EXISTS pelatihan_peserta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pelatihan_id UUID NOT NULL REFERENCES pelatihan(id),
  nama TEXT NOT NULL,
  jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('L', 'P')),
  nik_encrypted TEXT NOT NULL,
  nik_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pelatihan_peserta_nik_active
  ON pelatihan_peserta (pelatihan_id, nik_hash) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS perencanaan_pelatihan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tahun INTEGER NOT NULL REFERENCES konfigurasi_tahun(tahun),
  target INTEGER NOT NULL CHECK (target >= 0),
  tautan_dokumen TEXT,
  file_id UUID REFERENCES file(id),
  status_verifikasi TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status_verifikasi IN ('DRAFT', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_perencanaan_pelatihan_tahun_active
  ON perencanaan_pelatihan (tahun) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS laporan_pelatihan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pelatihan_id UUID NOT NULL REFERENCES pelatihan(id),
  catatan TEXT,
  file_id UUID REFERENCES file(id),
  status_verifikasi TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status_verifikasi IN ('DRAFT', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_laporan_pelatihan_active
  ON laporan_pelatihan (pelatihan_id) WHERE deleted_at IS NULL;

-- ============================================================================
-- AUDIT LOG (APPEND-ONLY) & NOTIFIKASI
-- ============================================================================

CREATE TABLE IF NOT EXISTS audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  waktu TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  aktor_tipe TEXT NOT NULL CHECK (aktor_tipe IN ('ADMIN_DINAS', 'PUBLIK', 'ANONIM', 'SYSTEM')),
  user_id UUID REFERENCES users(id),
  petugas_id UUID REFERENCES petugas(id),
  aksi TEXT NOT NULL,
  entitas TEXT NOT NULL,
  entitas_id UUID,
  nilai_lama JSONB,
  nilai_baru JSONB,
  ip TEXT
);

CREATE OR REPLACE FUNCTION fn_prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_log bersifat append-only dan tidak dapat diubah atau dihapus';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_no_update ON audit_log;
CREATE TRIGGER trg_audit_log_no_update
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION fn_prevent_audit_log_mutation();

CREATE TABLE IF NOT EXISTS notifikasi (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  jenis TEXT NOT NULL,
  judul TEXT NOT NULL,
  isi TEXT NOT NULL,
  tautan TEXT,
  dibaca BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEKS KINERJA (NFR-PERF)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_objek_pemohon_active ON objek (pemohon_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_paket_tahun ON paket_pekerjaan (tahun) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_permintaan_simak_status ON permintaan_simak (status, tenggat) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_simak_isian_permintaan ON simak_isian (permintaan_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_rekomendasi_status ON rekomendasi (status, tenggat) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_audit_log_waktu ON audit_log (waktu DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_entitas ON audit_log (entitas, entitas_id);
CREATE INDEX IF NOT EXISTS idx_notifikasi_user_unread ON notifikasi (user_id, dibaca) WHERE dibaca = FALSE;
