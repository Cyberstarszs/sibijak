-- Pastikan trigger append-only pada audit_log tetap terpanggil saat role ADMIN_DINAS/SYSTEM mencoba UPDATE/DELETE
DROP POLICY IF EXISTS p_audit_log_update ON audit_log;
CREATE POLICY p_audit_log_update ON audit_log FOR UPDATE
  USING (app_is_admin_or_system())
  WITH CHECK (app_is_admin_or_system());

DROP POLICY IF EXISTS p_audit_log_delete ON audit_log;
CREATE POLICY p_audit_log_delete ON audit_log FOR DELETE
  USING (app_is_admin_or_system());
