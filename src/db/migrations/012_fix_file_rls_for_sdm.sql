-- Izinkan rekanan (PUBLIK) mengunduh file sertifikat SDM miliknya meskipun diunggah oleh Admin Dinas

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
