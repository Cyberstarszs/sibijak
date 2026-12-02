-- Memutus siklus RLS antar tabel (objek <-> paket_pekerjaan <-> pemohon) menggunakan SECURITY DEFINER

CREATE OR REPLACE FUNCTION app_publik_in_paket_of_objek(target_objek_id UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM paket_pekerjaan pk
    WHERE pk.objek_id = target_objek_id
      AND pk.deleted_at IS NULL
      AND (
        pk.pengguna_jasa_pemohon_id = app_current_pemohon_id()
        OR pk.penyedia_pemohon_id = app_current_pemohon_id()
      )
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION app_publik_shares_paket_with(target_pemohon_id UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM paket_pekerjaan pk
    WHERE pk.deleted_at IS NULL
      AND (
        pk.pengguna_jasa_pemohon_id = app_current_pemohon_id()
        OR pk.penyedia_pemohon_id = app_current_pemohon_id()
      )
      AND (
        pk.pengguna_jasa_pemohon_id = target_pemohon_id
        OR pk.penyedia_pemohon_id = target_pemohon_id
      )
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

DROP POLICY IF EXISTS p_objek_select ON objek;
CREATE POLICY p_objek_select ON objek FOR SELECT
  USING (
    app_is_admin_or_system()
    OR pemohon_id = app_current_pemohon_id()
    OR app_publik_in_paket_of_objek(id)
  );

DROP POLICY IF EXISTS p_pemohon_select ON pemohon;
CREATE POLICY p_pemohon_select ON pemohon FOR SELECT
  USING (
    app_is_admin_or_system()
    OR id = app_current_pemohon_id()
    OR user_id = app_current_user_id()
    OR app_publik_shares_paket_with(id)
  );

DROP POLICY IF EXISTS p_paket_select ON paket_pekerjaan;
CREATE POLICY p_paket_select ON paket_pekerjaan FOR SELECT
  USING (
    app_is_admin_or_system()
    OR pengguna_jasa_pemohon_id = app_current_pemohon_id()
    OR penyedia_pemohon_id = app_current_pemohon_id()
  );

DROP POLICY IF EXISTS p_paket_write ON paket_pekerjaan;
CREATE POLICY p_paket_write ON paket_pekerjaan FOR ALL
  USING (app_is_admin_or_system() OR pengguna_jasa_pemohon_id = app_current_pemohon_id())
  WITH CHECK (app_is_admin_or_system() OR pengguna_jasa_pemohon_id = app_current_pemohon_id());

GRANT EXECUTE ON FUNCTION app_publik_in_paket_of_objek(UUID) TO sipjaki_app;
GRANT EXECUTE ON FUNCTION app_publik_shares_paket_with(UUID) TO sipjaki_app;
