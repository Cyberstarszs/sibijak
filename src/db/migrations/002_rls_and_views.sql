-- SIPJAKI Kabupaten Pamekasan - RLS Policies & Views (v1.1)

-- ============================================================================
-- FUNGSI KONTEKS SESI RLS
-- ============================================================================

CREATE OR REPLACE FUNCTION app_current_role() RETURNS TEXT AS $$
  SELECT COALESCE(NULLIF(current_setting('app.current_role', true), ''), 'ANONIM');
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_current_user_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_current_pemohon_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_pemohon_id', true), '')::uuid;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_is_admin_or_system() RETURNS BOOLEAN AS $$
  SELECT app_current_role() IN ('ADMIN_DINAS', 'SYSTEM');
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_publik_owns_or_in_objek(target_objek_id UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM objek o
    WHERE o.id = target_objek_id
      AND o.deleted_at IS NULL
      AND (
        o.pemohon_id = app_current_pemohon_id()
        OR EXISTS (
          SELECT 1 FROM paket_pekerjaan pk
          WHERE pk.objek_id = o.id
            AND pk.deleted_at IS NULL
            AND (
              pk.pengguna_jasa_pemohon_id = app_current_pemohon_id()
              OR pk.penyedia_pemohon_id = app_current_pemohon_id()
            )
        )
      )
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION app_publik_matches_permintaan_target(target_permintaan_id UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM permintaan_simak ps
    JOIN objek o ON o.id = ps.objek_id
    LEFT JOIN paket_pekerjaan pk ON pk.objek_id = o.id AND pk.deleted_at IS NULL
    WHERE ps.id = target_permintaan_id
      AND ps.deleted_at IS NULL
      AND (
        (ps.sasaran_peran = 'PEMILIK' AND o.pemohon_id = app_current_pemohon_id())
        OR (ps.sasaran_peran = 'PPK' AND (pk.pengguna_jasa_pemohon_id = app_current_pemohon_id() OR o.pemohon_id = app_current_pemohon_id()))
        OR (ps.sasaran_peran = 'PENYEDIA_BUJK' AND pk.penyedia_pemohon_id = app_current_pemohon_id())
      )
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- ============================================================================
-- AKTIFKAN ROW LEVEL SECURITY (INV-ISO / INV-12)
-- ============================================================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_users_all ON users;
CREATE POLICY p_users_all ON users
  USING (app_is_admin_or_system() OR id = app_current_user_id())
  WITH CHECK (app_is_admin_or_system() OR id = app_current_user_id());

ALTER TABLE pemohon ENABLE ROW LEVEL SECURITY;
ALTER TABLE pemohon FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_pemohon_select ON pemohon;
CREATE POLICY p_pemohon_select ON pemohon FOR SELECT
  USING (
    app_is_admin_or_system()
    OR id = app_current_pemohon_id()
    OR user_id = app_current_user_id()
    OR EXISTS (
      SELECT 1 FROM paket_pekerjaan pk
      WHERE pk.deleted_at IS NULL
        AND (pk.pengguna_jasa_pemohon_id = app_current_pemohon_id() OR pk.penyedia_pemohon_id = app_current_pemohon_id())
        AND (pk.pengguna_jasa_pemohon_id = pemohon.id OR pk.penyedia_pemohon_id = pemohon.id)
    )
  );
DROP POLICY IF EXISTS p_pemohon_write ON pemohon;
CREATE POLICY p_pemohon_write ON pemohon FOR ALL
  USING (app_is_admin_or_system() OR id = app_current_pemohon_id() OR user_id = app_current_user_id())
  WITH CHECK (app_is_admin_or_system() OR id = app_current_pemohon_id() OR user_id = app_current_user_id());

ALTER TABLE pemohon_dokumen ENABLE ROW LEVEL SECURITY;
ALTER TABLE pemohon_dokumen FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_pemohon_dokumen ON pemohon_dokumen;
CREATE POLICY p_pemohon_dokumen ON pemohon_dokumen
  USING (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id())
  WITH CHECK (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id());

ALTER TABLE objek ENABLE ROW LEVEL SECURITY;
ALTER TABLE objek FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_objek_select ON objek;
CREATE POLICY p_objek_select ON objek FOR SELECT
  USING (app_is_admin_or_system() OR app_publik_owns_or_in_objek(id));
DROP POLICY IF EXISTS p_objek_insert ON objek;
CREATE POLICY p_objek_insert ON objek FOR INSERT
  WITH CHECK (app_is_admin_or_system() OR (app_current_role() = 'PUBLIK' AND pemohon_id = app_current_pemohon_id()));
DROP POLICY IF EXISTS p_objek_update ON objek;
CREATE POLICY p_objek_update ON objek FOR UPDATE
  USING (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id())
  WITH CHECK (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id());
DROP POLICY IF EXISTS p_objek_delete ON objek;
CREATE POLICY p_objek_delete ON objek FOR DELETE
  USING (app_is_admin_or_system());

ALTER TABLE paket_pekerjaan ENABLE ROW LEVEL SECURITY;
ALTER TABLE paket_pekerjaan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_paket_select ON paket_pekerjaan;
CREATE POLICY p_paket_select ON paket_pekerjaan FOR SELECT
  USING (
    app_is_admin_or_system()
    OR pengguna_jasa_pemohon_id = app_current_pemohon_id()
    OR penyedia_pemohon_id = app_current_pemohon_id()
    OR EXISTS (SELECT 1 FROM objek o WHERE o.id = objek_id AND o.pemohon_id = app_current_pemohon_id())
  );
DROP POLICY IF EXISTS p_paket_write ON paket_pekerjaan;
CREATE POLICY p_paket_write ON paket_pekerjaan FOR ALL
  USING (app_is_admin_or_system() OR pengguna_jasa_pemohon_id = app_current_pemohon_id())
  WITH CHECK (app_is_admin_or_system() OR pengguna_jasa_pemohon_id = app_current_pemohon_id());

ALTER TABLE rencana ENABLE ROW LEVEL SECURITY;
ALTER TABLE rencana FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_rencana_select ON rencana;
CREATE POLICY p_rencana_select ON rencana FOR SELECT
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM rencana_objek ro
      WHERE ro.rencana_id = rencana.id
        AND ro.deleted_at IS NULL
        AND app_publik_owns_or_in_objek(ro.objek_id)
    )
  );
DROP POLICY IF EXISTS p_rencana_write ON rencana;
CREATE POLICY p_rencana_write ON rencana FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE rencana_objek ENABLE ROW LEVEL SECURITY;
ALTER TABLE rencana_objek FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_rencana_objek_select ON rencana_objek;
CREATE POLICY p_rencana_objek_select ON rencana_objek FOR SELECT
  USING (app_is_admin_or_system() OR app_publik_owns_or_in_objek(objek_id));
DROP POLICY IF EXISTS p_rencana_objek_write ON rencana_objek;
CREATE POLICY p_rencana_objek_write ON rencana_objek FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE permintaan_simak ENABLE ROW LEVEL SECURITY;
ALTER TABLE permintaan_simak FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_permintaan_simak_select ON permintaan_simak;
CREATE POLICY p_permintaan_simak_select ON permintaan_simak FOR SELECT
  USING (app_is_admin_or_system() OR app_publik_owns_or_in_objek(objek_id));
DROP POLICY IF EXISTS p_permintaan_simak_write ON permintaan_simak;
CREATE POLICY p_permintaan_simak_write ON permintaan_simak FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE simak_isian ENABLE ROW LEVEL SECURITY;
ALTER TABLE simak_isian FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_simak_isian_select ON simak_isian;
CREATE POLICY p_simak_isian_select ON simak_isian FOR SELECT
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM permintaan_simak ps
      WHERE ps.id = simak_isian.permintaan_id
        AND app_publik_owns_or_in_objek(ps.objek_id)
    )
  );
DROP POLICY IF EXISTS p_simak_isian_insert ON simak_isian;
CREATE POLICY p_simak_isian_insert ON simak_isian FOR INSERT
  WITH CHECK (app_is_admin_or_system() OR app_publik_matches_permintaan_target(permintaan_id));
DROP POLICY IF EXISTS p_simak_isian_update ON simak_isian;
CREATE POLICY p_simak_isian_update ON simak_isian FOR UPDATE
  USING (app_is_admin_or_system() OR app_publik_matches_permintaan_target(permintaan_id))
  WITH CHECK (app_is_admin_or_system() OR app_publik_matches_permintaan_target(permintaan_id));

ALTER TABLE simak_penilaian ENABLE ROW LEVEL SECURITY;
ALTER TABLE simak_penilaian FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_simak_penilaian_select ON simak_penilaian;
CREATE POLICY p_simak_penilaian_select ON simak_penilaian FOR SELECT
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM simak_isian si
      JOIN permintaan_simak ps ON ps.id = si.permintaan_id
      WHERE si.id = simak_penilaian.simak_isian_id
        AND app_publik_owns_or_in_objek(ps.objek_id)
    )
  );
DROP POLICY IF EXISTS p_simak_penilaian_write ON simak_penilaian;
CREATE POLICY p_simak_penilaian_write ON simak_penilaian FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE simak_lampiran ENABLE ROW LEVEL SECURITY;
ALTER TABLE simak_lampiran FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_simak_lampiran_select ON simak_lampiran;
CREATE POLICY p_simak_lampiran_select ON simak_lampiran FOR SELECT
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM simak_isian si
      JOIN permintaan_simak ps ON ps.id = si.permintaan_id
      WHERE si.id = simak_lampiran.simak_isian_id
        AND app_publik_owns_or_in_objek(ps.objek_id)
    )
  );
DROP POLICY IF EXISTS p_simak_lampiran_write ON simak_lampiran;
CREATE POLICY p_simak_lampiran_write ON simak_lampiran FOR ALL
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM simak_isian si
      WHERE si.id = simak_lampiran.simak_isian_id
        AND app_publik_matches_permintaan_target(si.permintaan_id)
    )
  )
  WITH CHECK (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM simak_isian si
      WHERE si.id = simak_lampiran.simak_isian_id
        AND app_publik_matches_permintaan_target(si.permintaan_id)
    )
  );

ALTER TABLE rekomendasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE rekomendasi FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_rekomendasi_select ON rekomendasi;
CREATE POLICY p_rekomendasi_select ON rekomendasi FOR SELECT
  USING (app_is_admin_or_system() OR app_publik_owns_or_in_objek(objek_id));
DROP POLICY IF EXISTS p_rekomendasi_write ON rekomendasi;
CREATE POLICY p_rekomendasi_write ON rekomendasi FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE tindak_lanjut ENABLE ROW LEVEL SECURITY;
ALTER TABLE tindak_lanjut FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_tindak_lanjut ON tindak_lanjut;
CREATE POLICY p_tindak_lanjut ON tindak_lanjut FOR ALL
  USING (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM rekomendasi r
      WHERE r.id = tindak_lanjut.rekomendasi_id
        AND app_publik_owns_or_in_objek(r.objek_id)
    )
  )
  WITH CHECK (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM rekomendasi r
      WHERE r.id = tindak_lanjut.rekomendasi_id
        AND app_publik_owns_or_in_objek(r.objek_id)
    )
  );

ALTER TABLE laporan_pelaku ENABLE ROW LEVEL SECURITY;
ALTER TABLE laporan_pelaku FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_laporan_pelaku ON laporan_pelaku;
CREATE POLICY p_laporan_pelaku ON laporan_pelaku FOR ALL
  USING (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id())
  WITH CHECK (app_is_admin_or_system() OR pemohon_id = app_current_pemohon_id());

ALTER TABLE insidental ENABLE ROW LEVEL SECURITY;
ALTER TABLE insidental FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_insidental_select ON insidental;
CREATE POLICY p_insidental_select ON insidental FOR SELECT
  USING (app_is_admin_or_system() OR (objek_id IS NOT NULL AND app_publik_owns_or_in_objek(objek_id)));
DROP POLICY IF EXISTS p_insidental_write ON insidental;
CREATE POLICY p_insidental_write ON insidental FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE sanksi ENABLE ROW LEVEL SECURITY;
ALTER TABLE sanksi FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_sanksi_select ON sanksi;
CREATE POLICY p_sanksi_select ON sanksi FOR SELECT
  USING (app_is_admin_or_system() OR app_publik_owns_or_in_objek(objek_id));
DROP POLICY IF EXISTS p_sanksi_write ON sanksi;
CREATE POLICY p_sanksi_write ON sanksi FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE notifikasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifikasi FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_notifikasi ON notifikasi;
CREATE POLICY p_notifikasi ON notifikasi FOR ALL
  USING (app_is_admin_or_system() OR user_id = app_current_user_id())
  WITH CHECK (app_is_admin_or_system() OR user_id = app_current_user_id());

ALTER TABLE berita ENABLE ROW LEVEL SECURITY;
ALTER TABLE berita FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_berita_select ON berita;
CREATE POLICY p_berita_select ON berita FOR SELECT
  USING (app_is_admin_or_system() OR (status = 'PUBLISHED' AND deleted_at IS NULL));
DROP POLICY IF EXISTS p_berita_write ON berita;
CREATE POLICY p_berita_write ON berita FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE peraturan ENABLE ROW LEVEL SECURITY;
ALTER TABLE peraturan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_peraturan_select ON peraturan;
CREATE POLICY p_peraturan_select ON peraturan FOR SELECT
  USING (app_is_admin_or_system() OR (status = 'PUBLISHED' AND deleted_at IS NULL));
DROP POLICY IF EXISTS p_peraturan_write ON peraturan;
CREATE POLICY p_peraturan_write ON peraturan FOR ALL
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE pengaduan ENABLE ROW LEVEL SECURITY;
ALTER TABLE pengaduan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_pengaduan_select ON pengaduan;
CREATE POLICY p_pengaduan_select ON pengaduan FOR SELECT
  USING (
    app_is_admin_or_system()
    OR tiket = NULLIF(current_setting('app.current_ticket', true), '')
  );
DROP POLICY IF EXISTS p_pengaduan_insert ON pengaduan;
CREATE POLICY p_pengaduan_insert ON pengaduan FOR INSERT
  WITH CHECK (TRUE);
DROP POLICY IF EXISTS p_pengaduan_update ON pengaduan;
CREATE POLICY p_pengaduan_update ON pengaduan FOR UPDATE
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

ALTER TABLE file ENABLE ROW LEVEL SECURITY;
ALTER TABLE file FORCE ROW LEVEL SECURITY;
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
  );
DROP POLICY IF EXISTS p_file_insert ON file;
CREATE POLICY p_file_insert ON file FOR INSERT
  WITH CHECK (app_is_admin_or_system() OR pemilik_id = app_current_user_id() OR app_current_role() = 'ANONIM');
DROP POLICY IF EXISTS p_file_update ON file;
CREATE POLICY p_file_update ON file FOR UPDATE
  USING (app_is_admin_or_system() OR pemilik_id = app_current_user_id())
  WITH CHECK (app_is_admin_or_system() OR pemilik_id = app_current_user_id());

-- ============================================================================
-- VIEWS REKAPITULASI & DASHBOARD (BAGIAN 6 & FR-PLT-03)
-- ============================================================================

CREATE OR REPLACE VIEW v_rekap_pelatihan WITH (security_invoker = true) AS
SELECT
  kt.tahun,
  pp.target AS target,
  COALESCE(SUM(peserta_cnt.cnt) FILTER (WHERE lp.status_verifikasi = 'TERVERIFIKASI'), 0)::INTEGER AS total_tkk,
  COALESCE(SUM(peserta_cnt.cnt) FILTER (WHERE lp.status_verifikasi = 'TERVERIFIKASI'), 0)::INTEGER AS terpenuhi,
  CASE
    WHEN pp.id IS NULL OR pp.status_verifikasi <> 'TERVERIFIKASI' OR pp.target IS NULL OR pp.target = 0 THEN NULL
    ELSE ROUND(
      (COALESCE(SUM(peserta_cnt.cnt) FILTER (WHERE lp.status_verifikasi = 'TERVERIFIKASI'), 0)::NUMERIC / pp.target::NUMERIC) * 100,
      2
    )
  END AS capaian_persen
FROM konfigurasi_tahun kt
LEFT JOIN perencanaan_pelatihan pp
  ON pp.tahun = kt.tahun AND pp.deleted_at IS NULL
LEFT JOIN pelatihan p
  ON p.tahun = kt.tahun AND p.deleted_at IS NULL
LEFT JOIN laporan_pelatihan lp
  ON lp.pelatihan_id = p.id AND lp.deleted_at IS NULL
LEFT JOIN LATERAL (
  SELECT COUNT(*)::INTEGER AS cnt
  FROM pelatihan_peserta pes
  WHERE pes.pelatihan_id = p.id AND pes.deleted_at IS NULL
) peserta_cnt ON TRUE
GROUP BY kt.tahun, pp.id, pp.target, pp.status_verifikasi;

CREATE OR REPLACE VIEW v_dashboard_tertib WITH (security_invoker = true) AS
WITH rencana_target AS (
  SELECT
    r.tahun,
    r.jenis_tertib,
    ro.objek_id
  FROM rencana r
  JOIN rencana_objek ro ON ro.rencana_id = r.id AND ro.deleted_at IS NULL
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

-- Hak akses untuk role aplikasi sipjaki_app
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sipjaki_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sipjaki_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO sipjaki_app;
