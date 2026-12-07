-- Migration 024: Align 1.b.1, 1.b.2, and 1.d sub-table columns with official SIPJAKI reference

-- 1.b.1: Add Dipersyaratkan columns to detail_kesesuaian
UPDATE simak_field
SET opsi = '{"columns":[
  {"kunci":"nama_paket","label":"Nama Paket Pekerjaan","tipe":"TEXT","wajib":true},
  {"kunci":"jenis","label":"Jenis","tipe":"TEXT"},
  {"kunci":"jenis_dipersyaratkan","label":"Jenis Usaha Dipersyaratkan","tipe":"TEXT"},
  {"kunci":"kesesuaian_jenis","label":"Kesesuaian Jenis","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},
  {"kunci":"sifat","label":"Sifat","tipe":"TEXT"},
  {"kunci":"sifat_dipersyaratkan","label":"Sifat Usaha Dipersyaratkan","tipe":"TEXT"},
  {"kunci":"kesesuaian_sifat","label":"Kesesuaian Sifat","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},
  {"kunci":"subklasifikasi","label":"Subklasifikasi","tipe":"TEXT"},
  {"kunci":"subklasifikasi_dipersyaratkan","label":"Subklasifikasi Dipersyaratkan","tipe":"TEXT"},
  {"kunci":"kesesuaian_subklas","label":"Kesesuaian Subklasifikasi","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},
  {"kunci":"layanan","label":"Layanan Usaha","tipe":"TEXT"},
  {"kunci":"layanan_dipersyaratkan","label":"Layanan Usaha Dipersyaratkan","tipe":"TEXT"},
  {"kunci":"kesesuaian_layanan","label":"Kesesuaian Layanan","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]}
]}'::jsonb
WHERE kunci = 'detail_kesesuaian'
  AND simak_definisi_id IN (SELECT id FROM simak_definisi WHERE kode = '1.b.1');

-- 1.b.2: Add Dipersyaratkan columns to detail_bentuk_kualifikasi
UPDATE simak_field
SET opsi = '{"columns":[
  {"kunci":"nama_paket","label":"Nama Paket Pekerjaan","tipe":"TEXT","wajib":true},
  {"kunci":"bentuk","label":"Bentuk","tipe":"TEXT"},
  {"kunci":"bentuk_dipersyaratkan","label":"Bentuk Dipersyaratkan","tipe":"TEXT"},
  {"kunci":"kesesuaian_bentuk","label":"Kesesuaian Bentuk","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]},
  {"kunci":"kualifikasi","label":"Kualifikasi","tipe":"TEXT"},
  {"kunci":"kualifikasi_dipersyaratkan","label":"Kualifikasi Dipersyaratkan","tipe":"TEXT"},
  {"kunci":"kesesuaian_kualifikasi","label":"Kesesuaian Kualifikasi","tipe":"SELECT","opsi":["Sesuai","Tidak Sesuai"]}
]}'::jsonb
WHERE kunci = 'detail_bentuk_kualifikasi'
  AND simak_definisi_id IN (SELECT id FROM simak_definisi WHERE kode = '1.b.2');

-- 1.d: Split PJTBU & PJSKBU into two separate sub-tables and include KLASIFIKASI & SUB KLASIFIKASI
UPDATE simak_field
SET label = 'Detail PJTBU (SKK)',
    opsi = '{"columns":[
      {"kunci":"nama","label":"Nama","tipe":"TEXT","wajib":true},
      {"kunci":"alamat","label":"Alamat/Kota","tipe":"TEXT"},
      {"kunci":"klasifikasi_bu","label":"Klasifikasi Badan Usaha","tipe":"TEXT"},
      {"kunci":"kualifikasi","label":"Kualifikasi","tipe":"TEXT"},
      {"kunci":"skk","label":"Sertifikat Kompetensi Kerja","tipe":"SELECT","opsi":["Memiliki","Tidak Memiliki"]},
      {"kunci":"kompetensi","label":"Kompetensi (Keahlian)","tipe":"TEXT"},
      {"kunci":"jenjang","label":"Jenjang Keahlian","tipe":"TEXT"},
      {"kunci":"klasifikasi","label":"Klasifikasi","tipe":"TEXT"},
      {"kunci":"sub_klasifikasi","label":"Sub Klasifikasi","tipe":"TEXT"},
      {"kunci":"no_reg_skk","label":"No. Reg. SKK","tipe":"TEXT"},
      {"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}
    ]}'::jsonb
WHERE kunci = 'detail_pjtbu'
  AND simak_definisi_id IN (SELECT id FROM simak_definisi WHERE kode = '1.d');

INSERT INTO simak_field (simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi)
SELECT sd.id, 'detail_pjskbu', 'Detail PJSKBU (SKK)', 'TABLE', FALSE, 6,
  '{"columns":[
    {"kunci":"nama","label":"Nama","tipe":"TEXT","wajib":true},
    {"kunci":"alamat","label":"Alamat/Kota","tipe":"TEXT"},
    {"kunci":"klasifikasi_bu","label":"Klasifikasi Badan Usaha","tipe":"TEXT"},
    {"kunci":"kualifikasi","label":"Kualifikasi","tipe":"TEXT"},
    {"kunci":"skk","label":"Sertifikat Kompetensi Kerja","tipe":"SELECT","opsi":["Memiliki","Tidak Memiliki"]},
    {"kunci":"kompetensi","label":"Kompetensi (Keahlian)","tipe":"TEXT"},
    {"kunci":"jenjang","label":"Jenjang Keahlian","tipe":"TEXT"},
    {"kunci":"klasifikasi","label":"Klasifikasi","tipe":"TEXT"},
    {"kunci":"sub_klasifikasi","label":"Sub Klasifikasi","tipe":"TEXT"},
    {"kunci":"no_reg_skk","label":"No. Reg. SKK","tipe":"TEXT"},
    {"kunci":"dokumen","label":"Upload Dokumen","tipe":"FILE_OR_LINK"}
  ]}'::jsonb
FROM simak_definisi sd
WHERE sd.kode = '1.d'
  AND NOT EXISTS (
    SELECT 1 FROM simak_field sf WHERE sf.simak_definisi_id = sd.id AND sf.kunci = 'detail_pjskbu'
  );
