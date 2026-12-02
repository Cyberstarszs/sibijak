-- Penyesuaian Perencanaan Pengawasan agar selaras dengan referensi SIPJAKI KemenPU:
-- Rekap tahunan per modul (SDM, TIMELINE, ANGGARAN, PEMETAAN, TARGET) + Dokumen Pendukung (PDF)

CREATE TABLE IF NOT EXISTS perencanaan_rekap_tahunan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tahun INTEGER NOT NULL CHECK (tahun BETWEEN 2000 AND 2100),
  modul TEXT NOT NULL CHECK (modul IN ('SDM', 'TIMELINE', 'ANGGARAN', 'PEMETAAN', 'TARGET')),
  jumlah_sdm INTEGER CHECK (jumlah_sdm IS NULL OR jumlah_sdm >= 0),
  jumlah_anggaran NUMERIC(18,2) CHECK (jumlah_anggaran IS NULL OR jumlah_anggaran >= 0),
  target_usaha INTEGER NOT NULL DEFAULT 0 CHECK (target_usaha >= 0),
  target_penyelenggaraan INTEGER NOT NULL DEFAULT 0 CHECK (target_penyelenggaraan >= 0),
  target_pemanfaatan INTEGER NOT NULL DEFAULT 0 CHECK (target_pemanfaatan >= 0),
  file_id UUID REFERENCES file(id),
  catatan TEXT,
  status_verifikasi TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status_verifikasi IN ('DRAFT', 'TERVERIFIKASI')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  updated_by UUID,
  deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_perencanaan_rekap_tahunan_active
  ON perencanaan_rekap_tahunan (tahun, modul) WHERE deleted_at IS NULL;

ALTER TABLE perencanaan_rekap_tahunan ENABLE ROW LEVEL SECURITY;
ALTER TABLE perencanaan_rekap_tahunan FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_perencanaan_rekap_select ON perencanaan_rekap_tahunan;
CREATE POLICY p_perencanaan_rekap_select ON perencanaan_rekap_tahunan FOR SELECT
  USING (app_is_admin_or_system() OR app_current_role() = 'PUBLIK');

DROP POLICY IF EXISTS p_perencanaan_rekap_write ON perencanaan_rekap_tahunan;
CREATE POLICY p_perencanaan_rekap_write ON perencanaan_rekap_tahunan FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

GRANT SELECT, INSERT, UPDATE, DELETE ON perencanaan_rekap_tahunan TO sipjaki_app;
