-- Migration 018: Security Audit Remediation & Defense-in-Depth Hardening

-- 1) Users table: TOTP replay step tracking & server-bound pending MFA secret
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_totp_step BIGINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_mfa_secret_encrypted TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_mfa_expires_at TIMESTAMPTZ;

-- 2) Allow DITOLAK status on laporan_pengawasan verification
ALTER TABLE laporan_pengawasan DROP CONSTRAINT IF EXISTS laporan_pengawasan_status_check;
ALTER TABLE laporan_pengawasan
  ADD CONSTRAINT laporan_pengawasan_status_check
  CHECK (status IN ('DRAFT', 'TERVERIFIKASI', 'DITOLAK'));

-- 3) Partial unique index on tindak_lanjut version to prevent race duplicates
CREATE UNIQUE INDEX IF NOT EXISTS uq_tindak_lanjut_versi
  ON tindak_lanjut (rekomendasi_id, versi)
  WHERE deleted_at IS NULL;

-- 4) Fix v_dashboard_tertib to check active simak_isian versions (is_versi_aktif = TRUE)
CREATE OR REPLACE VIEW v_dashboard_tertib AS
WITH rencana_target AS (
  SELECT
    r.tahun,
    r.jenis_tertib,
    ro.objek_id
  FROM rencana r
  JOIN rencana_objek ro ON ro.rencana_id = r.id
  JOIN objek o ON o.id = ro.objek_id AND o.deleted_at IS NULL
  WHERE r.deleted_at IS NULL
    AND r.status IN ('AKTIF_DISAHKAN', 'SELESAI')
    AND o.dalam_kewenangan = TRUE
  GROUP BY r.tahun, r.jenis_tertib, ro.objek_id
),
objek_terawasi AS (
  SELECT
    r.tahun,
    r.jenis_tertib,
    ps.objek_id,
    COUNT(ps.id) FILTER (WHERE COALESCE(sds.wajib, TRUE) = TRUE) AS total_wajib,
    COUNT(ps.id) FILTER (
      WHERE COALESCE(sds.wajib, TRUE) = TRUE
        AND EXISTS (
          SELECT 1 FROM simak_isian si
          WHERE si.permintaan_id = ps.id
            AND si.deleted_at IS NULL
            AND si.is_versi_aktif = TRUE
            AND si.status_verifikasi = 'TERVERIFIKASI'
        )
    ) AS total_wajib_verified
  FROM rencana r
  JOIN permintaan_simak ps ON ps.rencana_id = r.id AND ps.deleted_at IS NULL
  JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
  LEFT JOIN pemohon pem ON pem.id = o.pemohon_id AND pem.deleted_at IS NULL
  LEFT JOIN simak_definisi_sasaran sds
    ON sds.simak_definisi_id = ps.simak_definisi_id
   AND sds.jenis_pemohon = pem.jenis_pemohon
  WHERE r.deleted_at IS NULL
    AND r.status IN ('AKTIF_DISAHKAN', 'SELESAI')
    AND o.dalam_kewenangan = TRUE
  GROUP BY r.tahun, r.jenis_tertib, ps.objek_id
)
SELECT
  rt.tahun,
  rt.jenis_tertib,
  COUNT(rt.objek_id)::INTEGER AS penyebut,
  COUNT(rt.objek_id) FILTER (
    WHERE ot.total_wajib > 0 AND ot.total_wajib = ot.total_wajib_verified
  )::INTEGER AS pembilang,
  CASE
    WHEN COUNT(rt.objek_id) = 0 THEN NULL
    ELSE ROUND(
      (COUNT(rt.objek_id) FILTER (WHERE ot.total_wajib > 0 AND ot.total_wajib = ot.total_wajib_verified)::NUMERIC
      / COUNT(rt.objek_id)::NUMERIC) * 100,
      2
    )
  END AS persen
FROM rencana_target rt
LEFT JOIN objek_terawasi ot
  ON ot.tahun = rt.tahun AND ot.jenis_tertib = rt.jenis_tertib AND ot.objek_id = rt.objek_id
GROUP BY rt.tahun, rt.jenis_tertib;

-- 5) Tighten Simak SELECT RLS policies so PPK and Penyedia cannot read each other's responses/files
DROP POLICY IF EXISTS p_simak_isian_select ON simak_isian;
CREATE POLICY p_simak_isian_select ON simak_isian FOR SELECT
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM permintaan_simak ps
      WHERE ps.id = simak_isian.permintaan_id
        AND app_publik_matches_permintaan_target(ps.id)
    )
  );

DROP POLICY IF EXISTS p_simak_penilaian_select ON simak_penilaian;
CREATE POLICY p_simak_penilaian_select ON simak_penilaian FOR SELECT
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM simak_isian si
      JOIN permintaan_simak ps ON ps.id = si.permintaan_id
      WHERE si.id = simak_penilaian.simak_isian_id
        AND app_publik_matches_permintaan_target(ps.id)
    )
  );

DROP POLICY IF EXISTS p_simak_lampiran_select ON simak_lampiran;
CREATE POLICY p_simak_lampiran_select ON simak_lampiran FOR SELECT
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM simak_isian si
      JOIN permintaan_simak ps ON ps.id = si.permintaan_id
      WHERE si.id = simak_lampiran.simak_isian_id
        AND app_publik_matches_permintaan_target(ps.id)
    )
  );

DROP POLICY IF EXISTS p_file_select ON file;
CREATE POLICY p_file_select ON file FOR SELECT
  USING (
    app_is_admin_or_system()
    OR pemilik_id = app_current_user_id()
    OR EXISTS (
      SELECT 1 FROM peraturan p
      WHERE p.file_id = file.id AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM berita b
      WHERE b.file_id = file.id AND b.status = 'PUBLISHED' AND b.deleted_at IS NULL
    )
    OR EXISTS (
      SELECT 1 FROM profil_opd po
      WHERE po.deleted_at IS NULL
        AND (
          po.data_pendukung->>'banner_file_id' = file.id::text
          OR po.data_pendukung->>'dokumen_file_id' = file.id::text
          OR po.data_pendukung->>'renstra_file_id' = file.id::text
          OR po.data_pendukung->>'tupoksi_file_id' = file.id::text
          OR po.data_pendukung->>'struktur_file_id' = file.id::text
          OR po.data_pendukung->>'sekilas_file_id' = file.id::text
          OR po.data_pendukung->>'faq_file_id' = file.id::text
          OR po.data_pendukung->>'smap_etik_file_id' = file.id::text
          OR po.data_pendukung->>'smap_integritas_file_id' = file.id::text
          OR po.data_pendukung->>'smap_antisuap_file_id' = file.id::text
        )
    )
    OR EXISTS (
      SELECT 1 FROM simak_lampiran sl
      JOIN simak_isian si ON si.id = sl.simak_isian_id
      JOIN permintaan_simak ps ON ps.id = si.permintaan_id
      WHERE sl.file_id = file.id AND sl.deleted_at IS NULL AND app_publik_matches_permintaan_target(ps.id)
    )
    OR EXISTS (
      SELECT 1 FROM tindak_lanjut tl
      JOIN rekomendasi r ON r.id = tl.rekomendasi_id
      WHERE tl.file_id = file.id AND tl.deleted_at IS NULL AND app_publik_owns_or_in_objek(r.objek_id)
    )
    OR EXISTS (
      SELECT 1 FROM sanksi s
      WHERE s.file_id = file.id AND s.deleted_at IS NULL AND app_publik_owns_or_in_objek(s.objek_id)
    )
    OR EXISTS (
      SELECT 1 FROM pemohon_sdm_sertifikat sc
      WHERE sc.file_id = file.id
        AND sc.pemohon_id = app_current_pemohon_id()
        AND sc.deleted_at IS NULL
    )
  );

-- 6) Enable & Force RLS on remaining operational & PII tables
ALTER TABLE pelatihan_peserta ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelatihan_peserta FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_pelatihan_peserta_admin ON pelatihan_peserta;
CREATE POLICY p_pelatihan_peserta_admin ON pelatihan_peserta FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE laporan_pengawasan ENABLE ROW LEVEL SECURITY;
ALTER TABLE laporan_pengawasan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_laporan_pengawasan_admin ON laporan_pengawasan;
CREATE POLICY p_laporan_pengawasan_admin ON laporan_pengawasan FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE laporan_pengawasan_rekomendasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE laporan_pengawasan_rekomendasi FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_laporan_pengawasan_rekom_admin ON laporan_pengawasan_rekomendasi;
CREATE POLICY p_laporan_pengawasan_rekom_admin ON laporan_pengawasan_rekomendasi FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE perencanaan_pelatihan ENABLE ROW LEVEL SECURITY;
ALTER TABLE perencanaan_pelatihan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_perencanaan_pelatihan_admin ON perencanaan_pelatihan;
CREATE POLICY p_perencanaan_pelatihan_admin ON perencanaan_pelatihan FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE laporan_pelatihan ENABLE ROW LEVEL SECURITY;
ALTER TABLE laporan_pelatihan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_laporan_pelatihan_admin ON laporan_pelatihan;
CREATE POLICY p_laporan_pelatihan_admin ON laporan_pelatihan FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE pengaduan_lampiran ENABLE ROW LEVEL SECURITY;
ALTER TABLE pengaduan_lampiran FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_pengaduan_lampiran_admin ON pengaduan_lampiran;
CREATE POLICY p_pengaduan_lampiran_admin ON pengaduan_lampiran FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE revoked_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE revoked_tokens FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_revoked_tokens_system ON revoked_tokens;
CREATE POLICY p_revoked_tokens_system ON revoked_tokens FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE captcha_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE captcha_nonces FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_captcha_nonces_system ON captcha_nonces;
CREATE POLICY p_captcha_nonces_system ON captcha_nonces FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE profil_opd ENABLE ROW LEVEL SECURITY;
ALTER TABLE profil_opd FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_profil_opd_select ON profil_opd;
CREATE POLICY p_profil_opd_select ON profil_opd FOR SELECT
  USING (TRUE);
DROP POLICY IF EXISTS p_profil_opd_write ON profil_opd;
CREATE POLICY p_profil_opd_write ON profil_opd FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE kecelakaan ENABLE ROW LEVEL SECURITY;
ALTER TABLE kecelakaan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_kecelakaan_select ON kecelakaan;
CREATE POLICY p_kecelakaan_select ON kecelakaan FOR SELECT
  USING (TRUE);
DROP POLICY IF EXISTS p_kecelakaan_write ON kecelakaan;
CREATE POLICY p_kecelakaan_write ON kecelakaan FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE pelatihan ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelatihan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_pelatihan_select ON pelatihan;
CREATE POLICY p_pelatihan_select ON pelatihan FOR SELECT
  USING (TRUE);
DROP POLICY IF EXISTS p_pelatihan_write ON pelatihan;
CREATE POLICY p_pelatihan_write ON pelatihan FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

-- 7) SECURITY DEFINER helpers for safe public view counting & paket-objek status sync
CREATE OR REPLACE FUNCTION fn_increment_berita_views(p_berita_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE berita
  SET dilihat = COALESCE(dilihat, 0) + 1
  WHERE id = p_berita_id AND status = 'PUBLISHED' AND deleted_at IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION fn_increment_berita_views(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fn_increment_berita_views(UUID) TO sipjaki_app;
