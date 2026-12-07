-- Migration 027: Deeper Audit Hardening
-- Prevent duplicate active TAHUNAN reports for the same (tahun, jenis_tertib).

WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY tahun, COALESCE(jenis_tertib, '__ALL__')
           ORDER BY created_at ASC, id ASC
         ) AS rn
  FROM laporan_pengawasan
  WHERE deleted_at IS NULL AND jenis = 'TAHUNAN'
)
UPDATE laporan_pengawasan lp
SET deleted_at = NOW()
FROM ranked r
WHERE lp.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_laporan_tahunan_active
  ON laporan_pengawasan (tahun, COALESCE(jenis_tertib, '__ALL__'))
  WHERE deleted_at IS NULL AND jenis = 'TAHUNAN';
