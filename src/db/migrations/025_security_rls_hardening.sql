-- Migration 025: Enable & FORCE ROW LEVEL SECURITY on configuration & Simak definition tables

DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'konfigurasi_wilayah',
    'konfigurasi_tahun',
    'master_sumber_dana',
    'master_jenis_kontrak',
    'master_kualifikasi_usaha',
    'master_kategori_peraturan',
    'master_metode_pelatihan',
    'hari_libur',
    'simak_definisi',
    'simak_definisi_sasaran',
    'simak_field',
    'simak_butir'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);

    EXECUTE format('DROP POLICY IF EXISTS p_%s_select ON %I', tbl, tbl);
    EXECUTE format('CREATE POLICY p_%s_select ON %I FOR SELECT USING (TRUE)', tbl, tbl);

    EXECUTE format('DROP POLICY IF EXISTS p_%s_write ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY p_%s_write ON %I FOR ALL USING (app_is_admin_or_system()) WITH CHECK (app_is_admin_or_system())',
      tbl,
      tbl
    );
  END LOOP;
END $$;
