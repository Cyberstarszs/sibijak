-- Security Audit Hardening (016)
-- 1. Batasi SELECT perencanaan_rekap_tahunan hanya untuk ADMIN_DINAS/SYSTEM
-- 2. Aktifkan RLS pada tabel petugas, penugasan, auth_tokens, dan audit_log
-- 3. Lengkapi daftar file_id publik pada p_file_select untuk seluruh banner halaman publik

DROP POLICY IF EXISTS p_perencanaan_rekap_select ON perencanaan_rekap_tahunan;
CREATE POLICY p_perencanaan_rekap_select ON perencanaan_rekap_tahunan FOR SELECT
  USING (app_is_admin_or_system());

ALTER TABLE petugas ENABLE ROW LEVEL SECURITY;
ALTER TABLE petugas FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_petugas_all ON petugas;
CREATE POLICY p_petugas_all ON petugas
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE penugasan ENABLE ROW LEVEL SECURITY;
ALTER TABLE penugasan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_penugasan_all ON penugasan;
CREATE POLICY p_penugasan_all ON penugasan
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE auth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_tokens FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_auth_tokens_all ON auth_tokens;
CREATE POLICY p_auth_tokens_all ON auth_tokens
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_audit_log_select ON audit_log;
CREATE POLICY p_audit_log_select ON audit_log FOR SELECT
  USING (app_is_admin_or_system());
DROP POLICY IF EXISTS p_audit_log_insert ON audit_log;
CREATE POLICY p_audit_log_insert ON audit_log FOR INSERT
  WITH CHECK (TRUE);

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
      WHERE sl.file_id = file.id AND sl.deleted_at IS NULL AND app_publik_owns_or_in_objek(ps.objek_id)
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
