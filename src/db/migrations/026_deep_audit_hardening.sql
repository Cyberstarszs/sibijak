-- Migration 026: Deep Audit Hardening
-- 1) Tighten permintaan_simak SELECT RLS so PPK and PENYEDIA_BUJK on the same PAKET cannot see each other's requests.
-- 2) Tighten rekomendasi & tindak_lanjut RLS so DRAFT recommendations are hidden from PUBLIK and PAKET targets are isolated per role.
-- 3) Prevent duplicate active penugasan rows per (rencana_id, petugas_id).

DROP POLICY IF EXISTS p_permintaan_simak_select ON permintaan_simak;
CREATE POLICY p_permintaan_simak_select ON permintaan_simak FOR SELECT
  USING (
    app_is_admin_or_system()
    OR app_publik_matches_permintaan_target(id)
  );

CREATE OR REPLACE FUNCTION app_publik_matches_rekomendasi(target_rek_id UUID) RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM rekomendasi r
    LEFT JOIN simak_isian si ON si.id = r.simak_isian_id AND si.deleted_at IS NULL
    WHERE r.id = target_rek_id
      AND r.deleted_at IS NULL
      AND r.status <> 'DRAFT'
      AND (
        (r.simak_isian_id IS NOT NULL AND si.id IS NOT NULL AND app_publik_matches_permintaan_target(si.permintaan_id))
        OR (r.simak_isian_id IS NULL AND app_publik_owns_or_in_objek(r.objek_id))
      )
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public, pg_temp;

DROP POLICY IF EXISTS p_rekomendasi_select ON rekomendasi;
CREATE POLICY p_rekomendasi_select ON rekomendasi FOR SELECT
  USING (
    app_is_admin_or_system()
    OR app_publik_matches_rekomendasi(id)
  );

DROP POLICY IF EXISTS p_tindak_lanjut ON tindak_lanjut;
CREATE POLICY p_tindak_lanjut ON tindak_lanjut FOR ALL
  USING (
    app_is_admin_or_system()
    OR app_publik_matches_rekomendasi(rekomendasi_id)
  )
  WITH CHECK (
    app_is_admin_or_system()
    OR app_publik_matches_rekomendasi(rekomendasi_id)
  );

-- Deduplicate any existing active penugasan before adding partial unique index
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY rencana_id, petugas_id ORDER BY created_at ASC, id ASC) AS rn
  FROM penugasan
  WHERE deleted_at IS NULL
)
UPDATE penugasan p
SET deleted_at = NOW()
FROM ranked r
WHERE p.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_penugasan_rencana_petugas_active
  ON penugasan (rencana_id, petugas_id)
  WHERE deleted_at IS NULL;
