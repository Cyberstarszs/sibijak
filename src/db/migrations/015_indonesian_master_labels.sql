-- Konsistensi label referensi dalam Bahasa Indonesia

UPDATE master_metode_pelatihan
SET nama = CASE kode
  WHEN 'DISTANCE_LEARNING' THEN 'Pembelajaran Jarak Jauh'
  WHEN 'HYBRID' THEN 'Campuran (Hibrida)'
  WHEN 'ON_THE_JOB_TRAINING' THEN 'Praktik Kerja Lapangan'
  ELSE nama
END
WHERE kode IN ('DISTANCE_LEARNING', 'HYBRID', 'ON_THE_JOB_TRAINING');

UPDATE master_jenis_kontrak
SET nama = 'Terima Jadi'
WHERE kode = 'TERIMA_JADI';
