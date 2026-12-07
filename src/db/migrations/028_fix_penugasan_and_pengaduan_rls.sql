-- Migration 028: Fix penugasan columns/partial index & anonymous pengaduan_lampiran RLS

ALTER TABLE penugasan ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE penugasan ADD COLUMN IF NOT EXISTS updated_by UUID;

DROP INDEX IF EXISTS uq_penugasan_rencana_petugas_active;
CREATE UNIQUE INDEX IF NOT EXISTS uq_penugasan_rencana_petugas_active
  ON penugasan (rencana_id, petugas_id)
  WHERE deleted_at IS NULL AND rencana_id IS NOT NULL;

DROP POLICY IF EXISTS p_pengaduan_lampiran_insert_anon ON pengaduan_lampiran;
CREATE POLICY p_pengaduan_lampiran_insert_anon ON pengaduan_lampiran FOR INSERT
  WITH CHECK (
    app_is_admin_or_system()
    OR EXISTS (
      SELECT 1 FROM pengaduan pg
      WHERE pg.id = pengaduan_lampiran.pengaduan_id
        AND pg.tiket = NULLIF(current_setting('app.ticket', true), '')
    )
  );
