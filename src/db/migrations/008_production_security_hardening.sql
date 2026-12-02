-- Production Security Hardening (Claude-BugHunter Full Audit)
-- 1. Set explicit search_path on all SECURITY DEFINER functions (prevent search_path hijacking)
-- 2. Add captcha_nonces table for atomic single-use server CAPTCHA verification
-- 3. Add fn_assert_anonymous_files_unowned to block attaching another user's private file_id anonymously

ALTER FUNCTION app_publik_owns_or_in_objek(UUID) SET search_path = public, pg_temp;
ALTER FUNCTION app_publik_matches_permintaan_target(UUID) SET search_path = public, pg_temp;
ALTER FUNCTION app_publik_in_paket_of_objek(UUID) SET search_path = public, pg_temp;
ALTER FUNCTION app_publik_shares_paket_with(UUID) SET search_path = public, pg_temp;
ALTER FUNCTION fn_mark_permintaan_disampaikan(UUID) SET search_path = public, pg_temp;

CREATE TABLE IF NOT EXISTS captcha_nonces (
  nonce_hash TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captcha_nonces_expires ON captcha_nonces (expires_at);

GRANT SELECT, INSERT, DELETE ON captcha_nonces TO sipjaki_app;

CREATE OR REPLACE FUNCTION fn_assert_anonymous_files_unowned(p_file_ids UUID[]) RETURNS BOOLEAN AS $$
DECLARE
  expected_count INTEGER;
  matched_count INTEGER;
BEGIN
  IF p_file_ids IS NULL OR array_length(p_file_ids, 1) IS NULL THEN
    RETURN TRUE;
  END IF;

  SELECT COUNT(DISTINCT x) INTO expected_count FROM unnest(p_file_ids) AS x;
  SELECT COUNT(*) INTO matched_count
  FROM file
  WHERE id = ANY(p_file_ids)
    AND deleted_at IS NULL
    AND pemilik_id IS NULL;

  RETURN matched_count = expected_count;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp;

GRANT EXECUTE ON FUNCTION fn_assert_anonymous_files_unowned(UUID[]) TO sipjaki_app;
