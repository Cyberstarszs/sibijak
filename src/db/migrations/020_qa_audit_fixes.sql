-- QA Audit Fixes (HIGH-02 & HIGH-03)

-- 1) Pulihkan SECURITY INVOKER dan filter ro.deleted_at IS NULL pada v_dashboard_tertib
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

-- 2) Sinkronkan RLS p_objek_update dengan p_paket_write agar penyedia/pengguna jasa dalam paket dapat sinkronisasi status/nama objek terkait
DROP POLICY IF EXISTS p_objek_update ON objek;
CREATE POLICY p_objek_update ON objek FOR UPDATE
  USING (
    app_is_admin_or_system()
    OR pemohon_id = app_current_pemohon_id()
    OR app_publik_in_paket_of_objek(id)
  )
  WITH CHECK (
    app_is_admin_or_system()
    OR pemohon_id = app_current_pemohon_id()
    OR app_publik_in_paket_of_objek(id)
  );
