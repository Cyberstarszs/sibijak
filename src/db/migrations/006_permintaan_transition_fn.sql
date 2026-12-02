-- Fungsi aman SECURITY DEFINER untuk transisi permintaan_simak DIMINTA -> DISAMPAIKAN oleh sasaran valid

CREATE OR REPLACE FUNCTION fn_mark_permintaan_disampaikan(p_permintaan_id UUID) RETURNS VOID AS $$
BEGIN
  IF NOT (app_is_admin_or_system() OR app_publik_matches_permintaan_target(p_permintaan_id)) THEN
    RAISE EXCEPTION 'Akses ditolak untuk mengubah status permintaan simak' USING ERRCODE = '42501';
  END IF;

  UPDATE permintaan_simak
  SET status = 'DISAMPAIKAN',
      updated_at = NOW(),
      version = version + 1
  WHERE id = p_permintaan_id
    AND deleted_at IS NULL
    AND status = 'DIMINTA';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION fn_mark_permintaan_disampaikan(UUID) TO sipjaki_app;
