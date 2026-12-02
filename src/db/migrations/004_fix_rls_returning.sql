-- Perbaikan RLS p_objek_select agar tidak self-query tabel objek saat INSERT ... RETURNING

DROP POLICY IF EXISTS p_objek_select ON objek;
CREATE POLICY p_objek_select ON objek FOR SELECT
  USING (
    app_is_admin_or_system()
    OR pemohon_id = app_current_pemohon_id()
    OR EXISTS (
      SELECT 1 FROM paket_pekerjaan pk
      WHERE pk.objek_id = objek.id
        AND pk.deleted_at IS NULL
        AND (
          pk.pengguna_jasa_pemohon_id = app_current_pemohon_id()
          OR pk.penyedia_pemohon_id = app_current_pemohon_id()
        )
    )
  );
