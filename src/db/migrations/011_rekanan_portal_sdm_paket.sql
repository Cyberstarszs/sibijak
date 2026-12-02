-- Penambahan dukungan portal Pelaku Usaha (Rekanan), SDM & Sertifikasi, serta alur verifikasi Paket Pekerjaan

ALTER TABLE pemohon
  ADD COLUMN IF NOT EXISTS nama_pemilik TEXT,
  ADD COLUMN IF NOT EXISTS klasifikasi_usaha TEXT,
  ADD COLUMN IF NOT EXISTS asosiasi TEXT;

ALTER TABLE paket_pekerjaan
  ADD COLUMN IF NOT EXISTS status_verifikasi TEXT NOT NULL DEFAULT 'TERVERIFIKASI'
    CHECK (status_verifikasi IN ('MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  ADD COLUMN IF NOT EXISTS alasan_tolak TEXT,
  ADD COLUMN IF NOT EXISTS diverifikasi_oleh_petugas_id UUID REFERENCES petugas(id),
  ADD COLUMN IF NOT EXISTS diverifikasi_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS pemohon_sdm (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pemohon_id UUID NOT NULL REFERENCES pemohon(id),
  nama TEXT NOT NULL,
  nik_encrypted TEXT,
  nik_hash TEXT,
  nik_masked TEXT,
  jenis_kelamin TEXT NOT NULL DEFAULT 'L' CHECK (jenis_kelamin IN ('L', 'P')),
  jabatan_kerja TEXT NOT NULL,
  pendidikan TEXT,
  telepon TEXT,
  status_verifikasi TEXT NOT NULL DEFAULT 'MENUNGGU_VERIFIKASI'
    CHECK (status_verifikasi IN ('MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  diverifikasi_oleh_petugas_id UUID REFERENCES petugas(id),
  diverifikasi_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_pemohon_sdm_pemohon ON pemohon_sdm (pemohon_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS pemohon_sdm_sertifikat (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sdm_id UUID NOT NULL REFERENCES pemohon_sdm(id),
  pemohon_id UUID NOT NULL REFERENCES pemohon(id),
  jenis_sertifikat TEXT NOT NULL DEFAULT 'SKK',
  nomor_sertifikat TEXT NOT NULL,
  klasifikasi TEXT NOT NULL,
  subklasifikasi TEXT,
  jenjang TEXT,
  penerbit TEXT,
  tanggal_terbit DATE,
  tanggal_berlaku DATE,
  file_id UUID REFERENCES file(id),
  status_verifikasi TEXT NOT NULL DEFAULT 'MENUNGGU_VERIFIKASI'
    CHECK (status_verifikasi IN ('MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DITOLAK')),
  alasan_tolak TEXT,
  diverifikasi_oleh_petugas_id UUID REFERENCES petugas(id),
  diverifikasi_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_pemohon_sdm_sertifikat_sdm ON pemohon_sdm_sertifikat (sdm_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_pemohon_sdm_sertifikat_pemohon ON pemohon_sdm_sertifikat (pemohon_id) WHERE deleted_at IS NULL;

ALTER TABLE pemohon_sdm ENABLE ROW LEVEL SECURITY;
ALTER TABLE pemohon_sdm FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_pemohon_sdm ON pemohon_sdm;
CREATE POLICY p_pemohon_sdm ON pemohon_sdm
  USING (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id())
  WITH CHECK (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id());

ALTER TABLE pemohon_sdm_sertifikat ENABLE ROW LEVEL SECURITY;
ALTER TABLE pemohon_sdm_sertifikat FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_pemohon_sdm_sertifikat ON pemohon_sdm_sertifikat;
CREATE POLICY p_pemohon_sdm_sertifikat ON pemohon_sdm_sertifikat
  USING (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id())
  WITH CHECK (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id());

-- Izinkan pelaku usaha (penyedia_pemohon_id) menulis paket pekerjaannya sendiri
DROP POLICY IF EXISTS p_paket_write ON paket_pekerjaan;
CREATE POLICY p_paket_write ON paket_pekerjaan FOR ALL
  USING (
    app_is_admin_or_system()
    OR pengguna_jasa_pemohon_id = app_current_pemohon_id()
    OR penyedia_pemohon_id = app_current_pemohon_id()
  )
  WITH CHECK (
    app_is_admin_or_system()
    OR pengguna_jasa_pemohon_id = app_current_pemohon_id()
    OR penyedia_pemohon_id = app_current_pemohon_id()
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON pemohon_sdm, pemohon_sdm_sertifikat TO sipjaki_app;
