-- Izinkan pemilik objek USAHA mengisi daftar simak ketika sasaran_peran = 'PENYEDIA_BUJK'
-- sambil mempertahankan isolasi ketat pada objek PAKET (hanya penyedia_pemohon_id paket).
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
        OR (ps.sasaran_peran = 'PPK' AND (pk.pengguna_jasa_pemohon_id = app_current_pemohon_id() OR (pk.id IS NULL AND o.pemohon_id = app_current_pemohon_id())))
        OR (ps.sasaran_peran = 'PENYEDIA_BUJK' AND (pk.penyedia_pemohon_id = app_current_pemohon_id() OR (o.tipe = 'USAHA' AND o.pemohon_id = app_current_pemohon_id())))
      )
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public, pg_temp;
