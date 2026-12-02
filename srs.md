================================================================================
SOFTWARE REQUIREMENTS SPECIFICATION (SRS)
SIPJAKI KABUPATEN PAMEKASAN
Sistem Informasi Pengawasan Jasa Konstruksi - Pemerintah Kabupaten Pamekasan
================================================================================

Versi dokumen   : 1.1 (Revisi Analisis Logika & Konsistensi Fungsional)
Tanggal         : 1 Desember 2026
Pemilik         : Dinas Perumahan Rakyat dan Kawasan Permukiman Kab. Pamekasan
Teknologi       : Next.js (React) + PostgreSQL
Status          : DRAF REVISI. Item bertanda UNVERIFIED/ASSUMED wajib dikonfirmasi
                  pada Milestone 0 sebelum pembangunan modul terkait.

LABEL KEPASTIAN (dipakai di seluruh dokumen)
  [FACT]       : berasal langsung dari keputusan pemilik proyek atau catatan menu.
  [INFERRED]   : kesimpulan logis dari dokumen/regulasi, belum dikonfirmasi.
  [ASSUMED]    : asumsi sementara; dampak jika salah dicantumkan.
  [UNVERIFIED] : belum diperiksa ke sumber resmi (mis. lampiran peraturan).

DAFTAR ISI
  1. Pendahuluan
  2. Deskripsi Umum dan Keputusan Desain
  3. Peran dan Hak Akses
  4. Mesin Status dan Aturan Tenggat
  5. Kebutuhan Fungsional per Modul
  6. Rumus Indikator Dashboard
  7. Model Data
  8. Impor, Ekspor, dan Dokumen
  9. Kebutuhan Non-Fungsional
  10. Aturan Bisnis dan Invarian
  11. Matriks Pengujian
  12. Asumsi, Item UNVERIFIED, Risiko, dan Milestone 0
  Lampiran A. Peta Menu
  Lampiran B. Katalog Simak
  Lampiran C. Daftar Keputusan Desain

================================================================================
1. PENDAHULUAN
================================================================================

1.1 Tujuan
Dokumen ini menetapkan kebutuhan perangkat lunak untuk aplikasi web SIPJAKI
Kabupaten Pamekasan, yaitu sistem pengawasan jasa konstruksi tingkat kabupaten
yang mencakup tertib usaha, tertib penyelenggaraan, dan tertib pemanfaatan jasa
konstruksi, beserta modul data pendukung (profil OPD, paket pekerjaan,
kecelakaan, berita, peraturan, pelatihan/sertifikasi TKK). [FACT]

1.2 Ruang Lingkup
- Sistem lokal untuk satu kabupaten (Pamekasan), single-tenant. [FACT]
- Bukan bagian dari SIPJAKI pusat. Aplikasi menjadi sistem utama Pamekasan dan
  menyediakan ekspor Excel/PDF untuk pelaporan ke atas atau input ulang bila
  SIPJAKI pusat tetap dipakai paralel. Tidak ada integrasi API pada versi 1. [ASSUMED]
- Pengguna: 1 akun Admin Dinas dan Publik (pendaftar usaha/pemilik/PPK). [FACT]
- Di luar lingkup versi 1: integrasi otomatis ke SIJK/SIPJAKI pusat, validasi
  otomatis NIB/NPWP/KTP ke sistem pemerintah, perhitungan denda sanksi,
  aplikasi mobile native.

1.3 Dasar Regulasi
- Permen PUPR No. 1 Tahun 2023 tentang Pedoman Pengawasan Penyelenggaraan Jasa
  Konstruksi oleh Pemerintah Daerah. Batang tubuh sudah dibaca dari salinan
  sekunder (Pasal.id) yang sendiri menyatakan belum ditinjau; beberapa pasal
  terpotong. Status: sumber sekunder. [UNVERIFIED terhadap naskah resmi]
- Lampiran II (daftar simak) belum terbaca. Kolom 14 dari 17 simak [UNVERIFIED].
- UU Pelindungan Data Pribadi: berlaku bagi data KTP/NPWP/kontak. Penafsiran
  hukum wajib ditinjau profesional hukum. [UNVERIFIED]

1.4 Definisi
  BUJK        : Badan Usaha Jasa Konstruksi.
  Rantai pasok: produsen/distributor material, pemilik/penyewa/distributor
                peralatan, dan teknologi konstruksi. [INFERRED]
  PPK         : Pejabat Pembuat Komitmen / pengguna jasa.
  Simak       : Daftar simak (formulir pengawasan) yang diisi pihak diawasi.
  Objek       : Usaha, paket pekerjaan, atau bangunan yang diawasi.
  Tertib      : Salah satu dari Usaha, Penyelenggaraan, Pemanfaatan.
  Pengawasan rutin / insidental : sesuai Permen PUPR 1/2023.
  Hari kerja  : Senin-Jumat, di luar hari libur nasional/cuti bersama
                (daftar libur dikelola admin).
  TKK         : Tenaga Kerja Konstruksi.

1.5 Gambaran Rantai Proses
  Registri objek -> Rencana pengawasan -> Permintaan simak (dari dinas)
  -> Pengisian simak oleh pihak diawasi -> Verifikasi admin -> Rekomendasi
  -> Tindak lanjut -> Laporan pengawasan (rutin/insidental/tahunan).
  Jalur khusus: kecelakaan/pengaduan -> pengawasan insidental -> sanksi.

================================================================================
2. DESKRIPSI UMUM DAN KEPUTUSAN DESAIN
================================================================================

2.1 Keputusan atas Lima Pertanyaan Terakhir (diputuskan berdasarkan logika
    dan regulasi, wajib dikonfirmasi Dinas)

K-1 Pengaduan masyarakat [ASSUMED]
  Regulasi mengharuskan dinas menerima, memvalidasi pengaduan (hasil: dapat
  ditindaklanjuti / tidak dapat ditindaklanjuti), dan memberi tahu pelapor.
  Keputusan: formulir pengaduan terbuka tanpa login agar akses masyarakat tidak
  terhalang, dengan perlindungan: CAPTCHA, batas pengiriman per IP (mis. 5/jam),
  validasi ukuran/jenis lampiran, dan nomor tiket untuk cek status. Kontak
  pelapor opsional namun pemberitahuan hasil hanya bisa dikirim bila diisi.
  Dampak jika salah: hanya mengubah kebijakan akses formulir, skema tetap.

K-2 Sanksi administratif [INFERRED dari regulasi]
  Kepala dinas merekomendasikan, bupati memutuskan. Bentuk: peringatan tertulis,
  denda, penghentian sementara layanan, pemberhentian dari tempat kerja.
  Keputusan: versi 1 mencatat rekomendasi, jenis sanksi, nomor/tanggal keputusan
  bupati, status, dan dokumen; TANPA perhitungan denda. Nominal denda dicatat
  sebagai angka input bila ada dalam keputusan. Alur lengkap mengikuti Lampiran
  III peraturan [UNVERIFIED].

K-3 Sumber dana DAU dan DBHP [ASSUMED]
  Kewenangan kabupaten: kegiatan berdana APBD kabupaten dan non-APBN/APBD.
  DAU dan DBHP adalah transfer ke daerah yang masuk APBD kabupaten, sehingga
  diperlakukan sebagai DI DALAM kewenangan. Sumber APBN dan APBD Provinsi
  ditandai "di luar kewenangan" (D-16). Penanda dapat diubah admin dengan
  alasan tercatat. Konfirmasi Dinas pada Milestone 0.
  Dampak jika salah: perubahan nilai default flag dan angka dashboard.

K-4 Hubungan dengan SIPJAKI pusat [ASSUMED]
  Aplikasi menjadi sistem utama Pamekasan. Disediakan ekspor Excel/PDF dan
  format Lampiran IV (laporan tahunan bupati ke gubernur) agar tidak perlu
  mengetik ulang bila pusat dipakai paralel.

K-5 Lampiran II belum tersedia [UNVERIFIED]
  SRS tetap dilanjutkan. Kolom simak dibuat DINAMIS (tabel definisi simak,
  definisi field, dan jawaban dalam JSONB) sehingga lampiran resmi cukup
  dimasukkan sebagai konfigurasi, tanpa mengubah skema. Simak 1.a.1, 2.a, dan
  3 memakai kolom dari catatan menu situs (Lampiran B). Kolom lainnya diisi
  pada Milestone 0 dari lampiran resmi (sumber: file dari Dinas/
  dprkppamekasan.id).

2.2 Batasan
- Satu akun admin (titik tunggal kegagalan, lihat 9.6 dan 12.3).
- Next.js + PostgreSQL; versi dan hosting ditetapkan di Milestone 0.
- Penyimpanan berkas di server sendiri (D-05).
- Bahasa antarmuka: Indonesia. Zona waktu: Asia/Jakarta (WIB).

2.3 Ketergantungan
Daftar hari libur, kuota penyimpanan, kebijakan retensi data pribadi, dan
lampiran resmi simak berasal dari Dinas/biro hukum.

================================================================================
3. PERAN DAN HAK AKSES
================================================================================

3.1 Peran
  ADMIN_DINAS : 1 akun. Mengelola seluruh data, memverifikasi akun dan dokumen,
                membuat rencana/permintaan/rekomendasi, mengelola master data.
  PUBLIK      : pendaftar dengan atribut jenis_pemohon:
                BUJK | RANTAI_PASOK | PENGGUNA_JASA_PPK | PEMILIK_BANGUNAN
                (pemilik bangunan: BADAN atau PERORANGAN).
                Tingkat akses PUBLIK bergantung status akun/verifikasi:
                - BELUM_VERIFIKASI_KONTAK: hanya menyelesaikan verifikasi kontak.
                - MENUNGGU_VERIFIKASI: dapat login terbatas untuk memantau
                  status verifikasi dan melihat halaman publik.
                - DITOLAK: dapat login terbatas ke "Profil dan Dokumen" untuk
                  memperbaiki data dan mengunggah ulang dokumen pendaftaran.
                - TERVERIFIKASI: akses penuh fitur PUBLIK sesuai kepemilikan.
                - NONAKTIF: tidak dapat login.
  ANONIM      : tanpa login; hanya halaman publik (Beranda publik, Berita,
                Peraturan, form pengaduan, cek status pengaduan, halaman
                login/daftar/lupa sandi).

3.2 Dokumen Pendaftaran Publik (matriks) [ASSUMED, disetujui pemilik proyek]
  BUJK dan rantai pasok        : NIB, NPWP badan, KTP penanggung jawab
  Pemilik bangunan (badan)     : NIB, NPWP badan, KTP penanggung jawab
  Pemilik bangunan (perorangan): KTP, NPWP (NIB opsional)
  Pengguna jasa/PPK            : KTP, SK/surat tugas penunjukan
  Verifikasi dilakukan manual oleh admin. Tidak ada validasi otomatis ke
  sistem pemerintah pada versi 1.

3.3 Matriks Hak Akses (C=buat, R=lihat, U=ubah, D=hapus lunak, V=verifikasi)
  Objek / Fitur                         ADMIN        PUBLIK (Terverifikasi) ANONIM
  Akun pendaftar & profil               R,U,V        R,U (milik sendiri)    daftar
  Registri objek (usaha/bangunan/paket) C,R,U,D,V    C,R,U milik/terkait    -
  Rencana pengawasan                    C,R,U,D,V    R (hanya rencana yang  -
                                                     mencakup objeknya)
  Permintaan simak                      C,R,U        R (sesuai sasaran)     -
  Pengisian simak                       C(luring),R,V C,R,U (sesuai sasaran)-
  Rekomendasi                           C,R,U,D      R (untuk objeknya)     -
  Tindak lanjut (bukti)                 R,V          C,R,U milik sendiri    -
  Laporan pelaku                        R,V          C,R,U milik sendiri    -
  Laporan pengawasan (Dinas)            C,R,U,D,V    -                      -
  Pengaduan                             R,U(validasi) C,R(tiket sendiri)    C, cek tiket
  Insidental, sanksi                    C,R,U        R (terbatas: hanya     -
                                                     insidental/sanksi atas
                                                     objek miliknya, tanpa
                                                     identitas pelapor/catatan
                                                     internal tim)
  Menu SIPJAKI (profil,paket,kecelakaan) C,R,U,D     -                      -
  Berita / Peraturan                    C,R,U,D      R (Published)          R (Published)
  Personalia, master data, audit log    C,R,U        - (audit log append)   -
  Pelatihan & fasilitasi sertifikasi    C,R,U,D,V    -                      -
  Dashboard wilayah                     R            - (punya Beranda Saya) -

3.4 Aturan Isolasi Data (INV-ISO)
Pengguna PUBLIK hanya boleh membaca dan mengubah baris yang dimilikinya atau
secara eksplisit menjadi sasarannya.
Khusus objek bertipe PAKET: hak baca dimiliki oleh PPK (pengguna jasa) dan BUJK
penyedia yang terdaftar pada paket tersebut; hak isi/ubah Simak mengikuti
atribut sasaran_peran pada permintaan_simak (PPK atau PENYEDIA_BUJK) sehingga
kewajiban masing-masing pihak tidak tertukar.
Penegakan dilakukan di lapisan server (pemeriksaan kepemilikan dan status
verifikasi akun di setiap handler/API) DAN di database (Row Level Security
PostgreSQL), bukan hanya dengan menyembunyikan menu.

================================================================================
4. MESIN STATUS DAN ATURAN TENGGAT
================================================================================

4.1 Mesin Status Dokumen Baku (D-01, diperbarui)
Satu mesin status verifikasi untuk: pemohon (pendaftaran akun), objek,
simak_isian, tindak_lanjut, laporan_pelaku, serta pengesahan internal admin
pada perencanaan_pelatihan dan laporan_pelatihan.

  DRAFT -> MENUNGGU_VERIFIKASI -> TERVERIFIKASI
                              \-> DITOLAK -> (perbaiki) -> MENUNGGU_VERIFIKASI
  Catatan:
  - Untuk pendaftaran akun (pemohon), status setelah verifikasi email/kontak
    dimulai langsung pada MENUNGGU_VERIFIKASI (bukan DRAFT).
  - Untuk perencanaan_pelatihan dan laporan_pelatihan (internal admin), alur
    DRAFT -> MENUNGGU_VERIFIKASI -> TERVERIFIKASI berfungsi sebagai penguncian/
    pengesahan resmi agar masuk rekap otomatis dan tidak dapat dihapus langsung.
  - TERVERIFIKASI terkunci. Perubahan hanya lewat REVISI (membuat baris/versi
    baru sementara versi TERVERIFIKASI terakhir tetap tercatat sebagai arsip
    atau rujukan aktif sampai revisi TERVERIFIKASI) atau pembatalan verifikasi
    oleh admin dengan alasan wajib (minimal 10 karakter).
  Aturan:
  - Hanya admin yang mengubah status verifikasi (TERVERIFIKASI / DITOLAK).
  - Alasan penolakan dan pembatalan verifikasi wajib (minimal 10 karakter).
  - Pemilik hanya dapat mengubah data pada status DRAFT dan DITOLAK.
  - Setiap perubahan status masuk audit log.
  Istilah tampilan menggantikan "Verified/Rejected" pada situs asal:
  Terverifikasi / Ditolak. Satu kosakata di seluruh aplikasi.

4.2 Mesin Status Permintaan Simak (khusus pengawasan rutin) [INFERRED dari Permen]
Permintaan simak memiliki dua lapis status yang saling terkait: status permintaan
(permintaan_simak.status) dan status verifikasi isian (simak_isian.status_verifikasi,
mengikuti 4.1).

  Status Permintaan:
  DIMINTA -> (kirim isian <= 14 hari kerja) -> DISAMPAIKAN
         \-> (lewat 14 hari kerja & belum kirim) -> TIDAK_MENYAMPAIKAN
  Setelah DISAMPAIKAN (verifikasi simak_isian per 4.1):
  - Jika simak_isian -> TERVERIFIKASI: permintaan selesai (TERVERIFIKASI).
  - Jika simak_isian -> DITOLAK: pemohon diberi 5 hari kerja (tenggat_perbaikan)
    untuk mengirim ulang perbaikan (status isian menjadi MENUNGGU_VERIFIKASI):
    * Bila dikirim ulang sebelum tenggat dan disetujui -> TERVERIFIKASI.
    * Bila melewati tenggat_perbaikan sementara isian masih berstatus DITOLAK
      atau DRAFT perbaikan (belum dikirim ulang) -> LEWAT_TENGGAT_PERBAIKAN.
    * Bila pemohon telah mengirim ulang (MENUNGGU_VERIFIKASI) sebelum tenggat,
      job cron TIDAK BOLEH menandai LEWAT_TENGGAT_PERBAIKAN walau admin baru
      memeriksa setelah tenggat lewat.
  - TIDAK_MENYAMPAIKAN dan LEWAT_TENGGAT_PERBAIKAN: admin dapat menindaklanjuti
    dengan pengawasan insidental atau rekomendasi sanksi (5.7), atau membuka
    pengiriman susulan dengan penanda keterlambatan (tercatat di audit log).
  - Input luring oleh admin (FR-SIM-03): tetap terikat pada permintaan_simak
    dengan tanda diinput_admin = true dan petugas pencatat; status permintaan
    langsung DISAMPAIKAN lalu diverifikasi sesuai 4.1.

  Aturan hitung tenggat:
  - Tenggat dihitung server dengan kalender hari kerja (WIB). Awal hitungan:
    hari kerja berikutnya setelah tanggal kirim permintaan / tanggal penolakan
    [UNVERIFIED]. Batas akhir pengiriman pada hari tenggat adalah pukul
    23:59:59 WIB.
  - Contoh S-01: permintaan dikirim Selasa 1 Des 2026, hanya Senin-Jumat, tanpa
    libur -> tenggat Senin 21 Des 2026 pukul 23:59:59 WIB; berubah otomatis
    menjadi TIDAK_MENYAMPAIKAN mulai Selasa 22 Des 2026 pukul 00:00:01 WIB.
  - Pemeriksaan tenggat dijalankan job terjadwal harian (cron) dan juga dievaluasi
    saat halaman dibuka (dengan transaksi idempoten agar tidak terjadi duplikasi
    transisi).

4.3 Mesin Status Pengaduan
  DITERIMA -> (validasi admin) -> TIDAK_DAPAT_DITINDAKLANJUTI (status akhir)
                               \-> DAPAT_DITINDAKLANJUTI -> INSIDENTAL_DIBUAT
                                                         -> SELESAI (status akhir)
  Pelapor diberi tahu hasil validasi (otomatis via email bila email diisi,
  dan catatan penyampaian manual bila kontak non-email) serta dapat memantau
  seluruh riwayat status via nomor tiket.

4.4 Mesin Status Rekomendasi dan Tindak Lanjut
Status proses rekomendasi dipisah dari status verifikasi dokumen tindak lanjut
agar riwayat unggah ulang dan ketepatan waktu tidak saling menimpa:

  Status Rekomendasi (rekomendasi.status):
  DRAFT -> DISAMPAIKAN -> MENUNGGU_TINDAK_LANJUT -> SELESAI
                                                \-> LEWAT_TENGGAT
  Status Dokumen Tindak Lanjut (tindak_lanjut.status_verifikasi):
  Mengikuti Mesin Status 4.1 (DRAFT -> MENUNGGU_VERIFIKASI -> TERVERIFIKASI | DITOLAK).

  Aturan keterkaitan:
  - Tenggat tindak lanjut ditetapkan admin per rekomendasi (wajib).
  - Saat rekomendasi disampaikan ke pihak diawasi, status menjadi
    MENUNGGU_TINDAK_LANJUT.
  - Pihak diawasi mengunggah bukti pada entitas tindak_lanjut (status
    MENUNGGU_VERIFIKASI). Bila DITOLAK admin (dengan alasan wajib), pihak
    diawasi dapat memperbaiki/mengunggah ulang (tindak_lanjut versi baru atau
    perbaikan pada status DITOLAK).
  - Bila bukti berstatus TERVERIFIKASI dan admin menyatakan kewajiban tindakan
    terpenuhi, rekomendasi ditutup menjadi SELESAI. Status "TERVERIFIKASI"
    pada berkas tindak lanjut TIDAK otomatis sama dengan "SELESAI" bila masih
    ada tindakan lanjutan yang belum tuntas.
  - Bila melewati tenggat pukul 23:59:59 WIB sementara rekomendasi belum SELESAI
    dan tidak ada bukti aktif berstatus MENUNGGU_VERIFIKASI, status rekomendasi
    menjadi LEWAT_TENGGAT (dapat memicu pengawasan insidental atau sanksi).

4.5 Mesin Status Sanksi
  DIREKOMENDASIKAN_KADIS -> DISETUJUI_BUPATI -> SELESAI | DICABUT
                        \-> DITOLAK_BUPATI (status akhir)
  Aturan: transisi ke DISETUJUI_BUPATI atau DITOLAK_BUPATI wajib disertai
  nomor keputusan bupati, tanggal keputusan, dan unggahan dokumen keputusan
  (INV-18).

4.6 Status Entitas Pendukung Lainnya
  - Berita & Peraturan : DRAFT | PUBLISHED (terpisah dari verifikasi).
  - Rencana Pengawasan : DRAFT | AKTIF_DISAHKAN | SELESAI.
  - Laporan Pengawasan (Dinas): DRAFT | TERVERIFIKASI (hanya laporan rutin
    dan insidental berstatus TERVERIFIKASI yang masuk rekap Laporan Tahunan).

================================================================================
5. KEBUTUHAN FUNGSIONAL PER MODUL
================================================================================
Prioritas: M=Must, S=Should, C=Could.

5.1 Autentikasi dan Akun (FR-AUT)
FR-AUT-01 (M) Pendaftaran publik dengan jenis_pemohon, data identitas, dan
          unggah dokumen sesuai matriks 3.2. Status awal akun:
          BELUM_VERIFIKASI_KONTAK; setelah verifikasi kontak -> masuk antrean
          admin dengan status verifikasi MENUNGGU_VERIFIKASI.
FR-AUT-02 (M) Akun publik yang belum TERVERIFIKASI dilarang membuat/mengisi
          objek, simak, laporan pelaku, maupun bukti tindak lanjut (ditolak
          403). Akun DITOLAK tetap dapat login terbatas untuk memperbaiki
          profil/dokumen pendaftaran dan mengirim ulang ke antrean verifikasi.
FR-AUT-03 (M) Login email/username + kata sandi (hash Argon2id/bcrypt), batas
          percobaan gagal (mis. 5x lalu kunci 15 menit), CAPTCHA pada daftar.
FR-AUT-04 (M) Lupa kata sandi publik lewat tautan sekali pakai berbatas waktu.
FR-AUT-05 (M) Verifikasi email/nomor kontak pendaftar sebelum masuk antrean
          admin [ASSUMED].
FR-AUT-06 (M) Pemulihan akun admin tunggal: prosedur darurat oleh pengelola
          server (reset lewat akses teknis, tercatat), serta serah terima
          jabatan (ganti kredensial, ganti email pemulihan). Didokumentasikan
          di runbook (9.6 & 12.3).
FR-AUT-07 (S) MFA (TOTP) untuk admin, karena akun tunggal berisiko tinggi
          (dengan kode cadangan tersegel dalam prosedur 9.6).
FR-AUT-08 (M) Sesi kedaluwarsa, cookie HttpOnly/Secure/SameSite, proteksi CSRF.

5.2 Registri Objek Pengawasan (FR-REG)
FR-REG-01 (M) Pemohon mendaftarkan objek: usaha (BUJK/rantai pasok), paket
          pekerjaan (PPK), bangunan (pemilik). Admin juga dapat membuat/impor
          objek master terlebih dahulu (pemohon_id boleh NULL sebelum diklaim).
          Objek mengikuti mesin status verifikasi (4.1).
FR-REG-02 (M) Penanda kewenangan (D-16): dihitung otomatis dari aturan baku:
          - BUJK kualifikasi BESAR -> di luar kewenangan (false); KECIL/MENENGAH
            -> dalam kewenangan (true).
          - Paket sumber dana APBN / APBD Provinsi -> di luar kewenangan (false);
            APBD Kabupaten (termasuk DAU/DBHP, K-3) dan non-APBN/APBD -> dalam
            kewenangan (true).
          - Rantai Pasok & Pemilik Bangunan -> default dalam kewenangan (true)
            [ASSUMED, dikonfirmasi M0].
          Admin dapat melakukan override manual (is_kewenangan_override = true)
          dengan alasan wajib; perubahan kualifikasi/sumber dana selanjutnya
          tidak menimpa override admin. Objek di luar kewenangan tidak masuk
          pembilang/penyebut dashboard (INV-08).
FR-REG-03 (M) Penyedia pada Paket Pekerjaan merujuk ke registri pihak/BUJK
          (relasi FK ke pemohon), bukan teks bebas. Bila BUJK penyedia belum
          memiliki akun, admin (atau sistem saat impor/input paket dengan nama
          + NIB) membuat entri tamu berstatus registrasi TAMU_BELUM_TERDAFTAR
          (user_id NULL). Ketika BUJK tersebut mendaftar akun dengan NIB sama,
          entri tamu dapat ditautkan setelah verifikasi admin.

5.3 Perencanaan Pengawasan (FR-REN) - modul tunggal dengan atribut jenis_tertib (D-02)
FR-REN-01 (M) Rencana tahunan per jenis_tertib (status: DRAFT | AKTIF_DISAHKAN |
          SELESAI) dengan lima komponen dari menu: Personalia (SDM),
          Penjadwalan (timeline), Finansial (anggaran), Objek Pengawasan
          (pemetaan objek dari registri), Target & Sasaran.
FR-REN-02 (M) Personalia: daftar petugas pengawas (nama, NIP, jabatan, peran,
          SK penugasan) sebagai DATA (D-14); penugasan tim rutin ke rencana dan
          tim insidental dengan nomor SK bupati.
FR-REN-03 (M) Objek rencana dipilih dari registri yang berstatus TERVERIFIKASI
          dan dalam_kewenangan = true; target = jumlah objek unik dalam rencana
          AKTIF_DISAHKAN/SELESAI tahun itu; realisasi dihitung dari simak
          terverifikasi sesuai rumus 6.1.
FR-REN-04 (S) Peta/tautan lokasi objek (koordinat opsional).
FR-REN-05 (M) Anggaran: pagu, realisasi, sumber dana; nilai uang bertipe NUMERIC.

5.4 Pelaksanaan Pengawasan / Simak (FR-SIM)
FR-SIM-01 (M) Admin membuat Permintaan Simak untuk objek pada rencana pengawasan
          rutin (rencana_id) atau insidental (insidental_id), memilih jenis
          simak sesuai jenis_pemohon dan jenis_tertib, serta menentukan
          sasaran_peran bila objek berupa PAKET (PPK atau PENYEDIA_BUJK).
          Pemohon sasaran menerima notifikasi (in-app dan email).
FR-SIM-02 (M) Pemohon sasaran mengisi simak (form dinamis dari definisi simak)
          beserta tanggal_pengawasan (<= hari ini WIB), mengunggah surat
          pernyataan dan/atau bukti dukung, lalu mengirim.
FR-SIM-03 (M) Admin dapat menginput simak atas nama pemohon (kasus luring)
          terikat ke permintaan_simak dengan tanda diinput_admin = true dan
          petugas pencatat.
FR-SIM-04 (M) Petugas/Admin melakukan penilaian atas isian simak pada tabel
          simak_penilaian berbasis butir terstruktur (simak_butir dari
          simak_definisi): hasil per butir (SESUAI/TIDAK/NA), temuan, skor,
          dan kesimpulan. Tanpa penilaian ini kepatuhan tidak dapat dihitung.
FR-SIM-05 (M) Verifikasi admin: terima (TERVERIFIKASI) atau tolak (DITOLAK) per
          simak dengan alasan wajib; penolakan memulai tenggat perbaikan 5
          hari kerja (4.2).
FR-SIM-06 (M) Halaman daftar per jenis_tertib dengan: kartu ringkasan (Total,
          Antrean Verifikasi, Terverifikasi, Ditolak), filter status, filter
          tahun (satu daftar tahun dari konfigurasi), tab per kode simak,
          pencarian, pengurutan, paginasi server-side (10/25/50/100), reset.
          Kartu menghitung SEMUA tab; label menyatakan cakupan. Filter berlaku
          untuk tab aktif DAN kartu (didefinisikan eksplisit di UI).
FR-SIM-07 (M) Simak 2.a dan simak penyelenggaraan terkait merujuk ke Paket
          Pekerjaan (relasi FK), tidak mengetik ulang data master paket (D-09).
FR-SIM-08 (M) Revisi simak terverifikasi membuat versi baru (versi + 1); versi
          lama tetap tersimpan utuh sebagai riwayat/arsip dan tetap menjadi
          rujukan sah sampai versi revisi mencapai status TERVERIFIKASI.
FR-SIM-09 (S) Pengingat otomatis H-3 dan H-1 sebelum tenggat permintaan dan
          tenggat perbaikan.

5.5 Rekomendasi dan Tindak Lanjut (FR-REK)
FR-REK-01 (M) Admin membuat rekomendasi atas simak TERVERIFIKASI (relasi ke
          simak_isian/objek), dengan uraian temuan, tindakan wajib, dan
          tenggat (wajib). Status mengikuti 4.4.
FR-REK-02 (M) Pihak diawasi mengunggah bukti tindak lanjut (status mengikuti 4.1);
          admin memverifikasi. Bila DITOLAK, pihak diawasi mengunggah perbaikan;
          bila bukti TERVERIFIKASI dan semua tindakan terpenuhi, admin menutup
          rekomendasi menjadi SELESAI.
FR-REK-03 (M) Kartu: Total, Menunggu Verifikasi, Terverifikasi, Ditolak, Perlu
          Laporan. "Perlu Laporan" didefinisikan deterministik: rekomendasi
          berstatus SELESAI atau LEWAT_TENGGAT yang belum terhubung pada tabel
          penghubung laporan_pengawasan_rekomendasi [ASSUMED].
FR-REK-04 (M) Rekomendasi yang melewati tenggat (LEWAT_TENGGAT) -> admin dapat
          membuat pengawasan insidental atau rekomendasi sanksi (5.7).

5.6 Pelaporan (FR-LAP) - dipisah dua jenis (D-13)
Laporan Pelaku (diisi PUBLIK):
FR-LAP-01 (M) Laporan usaha tahunan BUJK: diunggah paling lambat 31 Januari
          tahun anggaran berikutnya pukul 23:59:59 WIB [ASSUMED]. Keterlambatan
          dicatat pada flag terlambat = true dan tenggat tercatat (sebelum
          diunggah tercatat belum menyampaikan/terlambat); status verifikasi
          tetap mengikuti mesin baku 4.1.
FR-LAP-02 (M) Laporan penyelenggaraan (PPK, merujuk objek_id PAKET) dan laporan
          pemanfaatan (pemilik, merujuk objek_id BANGUNAN) dengan periode baku
          (bulanan/triwulanan sesuai jenis, dikonfirmasi di M0).
FR-LAP-03 (M) Laporan pelaku memiliki kolom tahun dan periode (untuk tahunan
          diisi 'TAHUNAN', rutin diisi kode bulan/triwulan); satu laporan aktif
          per (pemohon_id, objek_id, jenis, tahun, periode) via partial unique
          index (WHERE deleted_at IS NULL, INV-06). Mendukung revisi berversi.
Laporan Pengawasan (disusun DINAS):
FR-LAP-04 (M) Jenis: RUTIN, INSIDENTAL, TAHUNAN; status: DRAFT | TERVERIFIKASI.
FR-LAP-05 (M) Laporan tahunan = rekapitulasi laporan RUTIN dan INSIDENTAL
          berstatus TERVERIFIKASI pada tahun tersebut, DIHASILKAN OTOMATIS,
          tidak diketik manual (INV-09).
FR-LAP-06 (M) Ekspor Laporan Tahunan bupati ke gubernur dalam format Lampiran IV
          (D-15) [isi persis UNVERIFIED].
FR-LAP-07 (M) "Download Outline" menghasilkan templat laporan (docx/pdf).
FR-LAP-08 (M) Tab Semua/Rutin/Tahunan/Uji Petik dan kartu berbasis query yang
          sama (tidak duplikat logika). "Uji Petik" dipetakan ke laporan
          INSIDENTAL [ASSUMED].

5.7 Pengawasan Insidental, Pengaduan, Sanksi (FR-INS, FR-ADU, FR-SAN) (D-17)
FR-INS-01 (M) Pemicu: KECELAKAAN, KEGAGALAN_BANGUNAN, SOSIAL_LINGKUNGAN,
          PENGADUAN, REKOMENDASI_RUTIN (termasuk tidak menyampaikan/lewat
          tenggat). Terkait ke objek_id agar hak baca terbatas publik konsisten.
FR-INS-02 (M) Data Kecelakaan terhubung ke paket dan dapat memicu pengawasan
          insidental dengan satu aksi.
FR-INS-03 (M) Tim insidental dengan nomor SK bupati (dari modul Personalia).
FR-ADU-01 (M) Formulir pengaduan publik (K-1) dengan nomor tiket dan multi-lampiran.
FR-ADU-02 (M) Admin validasi (4.3), pemberitahuan ke pelapor (otomatis via email
          bila email diisi; atau dicatat manual bila kontak telepon/WA).
FR-SAN-01 (M) Admin mencatat rekomendasi sanksi kepala dinas, jenis sanksi, pemicu
          (insidental_id/rekomendasi_id), serta keputusan bupati (nomor,
          tanggal, dokumen) sesuai 4.5 dan INV-18.
FR-SAN-02 (S) Pihak terkait (pemilik/pihak pada objek_id) dapat melihat sanksi
          yang menyangkut dirinya tanpa mengekspos data pelapor pengaduan.

5.7b Modul SIPJAKI (khusus Admin, D-08)
FR-SPJ-01 (M) Profil OPD & SDM per tahun: tab Profil OPD & SDM, Data Pendukung,
          Pelaksanaan & Pengawasan; field sesuai menu (tipe OPD, kategori,
          bidang, seksi, level suburusan, alamat, telepon, email, website;
          jumlah PNS, pejabat manajerial, pejabat fungsional, P3K, non ASN).
          Validasi: jumlah tidak negatif; hubungan PNS vs pejabat dicek
          peringatan (bukan blok) [ASSUMED].
FR-SPJ-02 (M) Data Paket Pekerjaan (master, D-09): 19 kolom dari menu; kartu
          total paket dan total nilai kontrak; filter tahun (untuk TAHUN_JAMAK
          tampil pada rentang tahun_mulai..tahun_selesai atau tahun anggaran
          terpilih), sumber dana, jenis kontrak, karakteristik; aksi
          lihat/ubah/hapus lunak; Import Excel.
FR-SPJ-03 (M) Kecelakaan: PEKERJAAN merujuk Paket, PERUSAHAAN merujuk registri
          BUJK, KERUGIAN dipecah: korban_meninggal >= 0, korban_luka >= 0,
          kerugian_rupiah >= 0, waktu <= NOW() [ASSUMED]. Kartu total kejadian
          dan kejadian tahun berjalan. Tersedia aksi deklarasi "Kecelakaan
          Nihil" per tahun anggaran pada konfigurasi tahun untuk indikator 6.2.
FR-SPJ-04 (M) Berita: judul, isi, status Draft/Published, jumlah dilihat (tidak
          memicu audit log atau optimistic lock), tanggal publish; halaman
          publik hanya menampilkan Published.
FR-SPJ-05 (M) Peraturan: jenis (daftar kategori dari menu), judul, nomor, tahun,
          status Draft/Published, tautan/berkas PDF; halaman publik hanya
          menampilkan Published.
FR-SPJ-06 (M) Dashboard Pelatihan (sumber data tunggal dengan 5.8, D-10):
          kegiatan, tanggal_mulai, tanggal_selesai, metode (Distance Learning,
          Hybrid, IBM, Lembaga Pemasyarakatan, MTU, On The Job Training,
          Reguler), lokasi, peserta L/P, panel detail peserta, Export, Print,
          Hapus Terpilih (hapus lunak; diblokir jika laporan_pelatihan terkait
          sudah TERVERIFIKASI, D-12/INV-13).

5.8 Penyelenggaraan Pelatihan dan Fasilitasi Sertifikasi TKK (FR-PLT)
FR-PLT-01 (M) Perencanaan: target pelaksanaan per tahun (unik satu perencanaan
          aktif per tahun), dokumen/tautan. Satuan target ditetapkan: JUMLAH
          TKK yang akan dilatih/disertifikasi [ASSUMED]. Status pengesahan
          memakai mesin baku (4.1).
FR-PLT-02 (M) Laporan Fasilitasi: merujuk entitas pelatihan (nama kegiatan,
          tanggal_mulai, tanggal_selesai), jumlah TKK DIHITUNG dari peserta
          pelatihan (satu sumber kebenaran, D-10); tidak ada input manual jumlah
          TKK. Penambahan/perubahan peserta dilarang bila laporan berstatus
          TERVERIFIKASI (harus lewat pembatalan verifikasi/revisi per INV-02).
FR-PLT-03 (M) Rekapitulasi: TARGET, TERPENUHI, TOTAL TKK, CAPAIAN dihitung
          otomatis dari perencanaan_pelatihan TERVERIFIKASI dan
          laporan_pelatihan TERVERIFIKASI pada tahun tersebut; tidak diinput
          manual (D-07). Definisi: TERPENUHI = jumlah TKK dari kegiatan
          terverifikasi tahun itu yang dihitung memenuhi target [ASSUMED sama
          dengan TOTAL TKK; dikonfirmasi M0]. CAPAIAN = TERPENUHI / TARGET x
          100%, ditampilkan apa adanya (boleh >100% di rekap; dibatasi 100%
          pada indikator dashboard).
FR-PLT-04 (M) Status "DRAFT/PENDING" lama pada rekap dihapus; memakai mesin 4.1.

5.9 Master Data dan Administrasi (FR-ADM)
FR-ADM-01 (M) Master: wilayah (tetap Pamekasan, otomatis), kualifikasi usaha,
          jenis simak, butir penilaian simak, jenis laporan, sumber dana, jenis
          kontrak, daftar tahun (konfigurasi_tahun termasuk deklarasi
          kecelakaan nihil), kalender libur, kategori peraturan, metode pelatihan.
FR-ADM-02 (M) Wilayah (provinsi/kabupaten) diisi otomatis dari konfigurasi
          sistem, tidak diketik ulang pada form.
FR-ADM-03 (M) Audit log (lihat 9.3) dapat dicari dan diekspor.
FR-ADM-04 (M) Pengelolaan verifikasi akun pendaftar dan penautan entri tamu.
FR-ADM-05 (M) Konfigurasi definisi simak (kode, judul, field dinamis, butir
          penilaian, jenis tertib, sasaran wajib per jenis pemohon) - Lampiran B.

5.10 Dashboard (FR-DSH)
FR-DSH-01 (M) Dashboard Wilayah (Admin): dropdown Tahun Anggaran (daftar dari
          konfigurasi_tahun), tombol Refresh, 5 kartu indikator, rincian
          indikator 1-5, grafik radar (label sesuai menu: Usaha,
          Penyelenggaraan, Pemanfaatan, SIPJAKI, Pelatihan), panel Informasi
          Wilayah.
FR-DSH-02 (M) Setiap angka dapat ditelusuri (klik detail menampilkan pembilang,
          penyebut, dan daftar objek).
FR-DSH-03 (M) Rumus pada Bagian 6.
FR-DSH-04 (M) Beranda Saya (Publik): ringkasan status verifikasi akun, daftar
          permintaan simak aktif beserta hitung mundur tenggat, tindak lanjut
          menunggu bukti, dan notifikasi belum dibaca.

5.11 Halaman Publik (FR-PUB)
FR-PUB-01 (M) Beranda publik, Berita, Peraturan, Form Pengaduan, Cek Status
          Pengaduan, Daftar/Login/Lupa Sandi.
FR-PUB-02 (S) Tidak menampilkan data pribadi (NIK, NPWP, KTP, kontak pribadi).

================================================================================
6. RUMUS INDIKATOR DASHBOARD  [ASSUMED - dampak jika salah: hanya angka
   dashboard berubah, struktur data tetap]
================================================================================
Semua dihitung pada tahun anggaran terpilih, dibatasi 0-100%, hanya objek
"dalam kewenangan" (dalam_kewenangan = true) dan tidak dihapus (deleted_at IS
NULL). Bila penyebut 0 atau belum ada target/rencana terverifikasi, tampil
"n/a" (bukan 0%).

6.1 Tertib Usaha / Penyelenggaraan / Pemanfaatan (indikator 1-3)
  Penyebut = jumlah objek unik pada rencana_objek dari Rencana berstatus
             AKTIF_DISAHKAN atau SELESAI untuk jenis_tertib dan tahun terpilih.
  Pembilang = jumlah objek dari penyebut di atas yang memiliki >= 1
              permintaan_simak pada rencana_id tahun tersebut DAN SELURUH
              permintaan_simak wajib pada rencana_id itu memiliki simak_isian
              berstatus TERVERIFIKASI (menggunakan rencana.tahun sehingga
              verifikasi awal tahun berikutnya atas rencana tahun terpilih
              tetap dihitung). [ASSUMED]
  Persen = Pembilang / Penyebut x 100.
  Contoh S-02: target 40 objek, 8 terawasi lengkap terverifikasi -> 8/40 = 20%.

6.2 SIPJAKI (indikator 4)
  Persen = rata-rata keterisian enam komponen (pada versi 1 bernilai biner 0 atau
  100 per komponen, masing-masing berbobot 1/6) [ASSUMED]:
   (1) Profil OPD tahun terpilih lengkap (semua field wajib terisi)
   (2) Ada >= 1 Paket Pekerjaan aktif pada tahun terpilih
   (3) Ada >= 1 Data Kecelakaan pada tahun terpilih ATAU admin telah mencatat
       deklarasi "Kecelakaan Nihil" pada konfigurasi tahun terpilih
   (4) Ada >= 1 Berita berstatus PUBLISHED pada tahun terpilih
   (5) Ada >= 1 Peraturan berstatus PUBLISHED (berlaku lintas tahun)
   (6) Ada >= 1 kegiatan Pelatihan pada tahun terpilih (berdasarkan
       tanggal_mulai / tahun pelatihan)
  Contoh S-03: 3 dari 6 komponen terpenuhi -> 50%.
  Dinas wajib mengonfirmasi arti resmi indikator ini (nilai 55% pada situs asal
  tidak dapat ditelusuri) [UNVERIFIED].

6.3 Pelatihan (indikator 5)
  Jika tidak ada perencanaan_pelatihan berstatus TERVERIFIKASI untuk tahun
  terpilih atau TARGET = 0 -> tampil "n/a".
  Jika TARGET > 0:
  Persen = min(100, TERPENUHI / TARGET x 100) dari v_rekap_pelatihan (hanya
  menghitung laporan_pelatihan berstatus TERVERIFIKASI).

================================================================================
7. MODEL DATA (PostgreSQL)
================================================================================
Konvensi: PK UUID; setiap tabel utama memiliki created_at, updated_at,
created_by, updated_by, deleted_at (soft delete), version (optimistic lock).
Uang = NUMERIC(18,2). Waktu = TIMESTAMPTZ. Enum PostgreSQL atau tabel master.
Aturan indeks unik & soft delete: seluruh UNIQUE constraint pada tabel yang
mendukung soft delete wajib menggunakan partial unique index
`WHERE deleted_at IS NULL` serta `NULLS NOT DISTINCT` (atau `COALESCE`) pada
kolom opsional agar penghapusan lunak tidak memblokir pembuatan ulang data.

users            : id, role(ADMIN_DINAS|PUBLIK), email, password_hash,
                   status_akun(BELUM_VERIFIKASI_KONTAK|AKTIF|NONAKTIF),
                   email_verified_at, mfa_secret, last_login, failed_attempts,
                   locked_until
pemohon          : id, user_id(nullable untuk entri tamu),
                   status_registrasi(TERDAFTAR|TAMU_BELUM_TERDAFTAR),
                   jenis_pemohon, sub_jenis(BADAN|PERORANGAN), nama, nib,
                   npwp_encrypted, npwp_hash, nik_encrypted, nik_hash, alamat,
                   kontak, kualifikasi_usaha, status_verifikasi, alasan_tolak
pemohon_dokumen  : id, pemohon_id, jenis(NIB|NPWP|KTP|SK), file_id
objek            : id, pemohon_id(nullable sebelum diklaim),
                   tipe(USAHA|PAKET|BANGUNAN), nama, lokasi, koordinat,
                   dalam_kewenangan(bool), is_kewenangan_override(bool),
                   alasan_override, status_verifikasi
paket_pekerjaan  : id, objek_id, tahun, tahun_mulai, tahun_selesai, nama,
                   nilai_kontrak, progres_fisik, progres_keuangan, status,
                   mulai, selesai, fisik_bulan, keuangan_bulan, sumber_dana_id,
                   pengguna_jasa_pemohon_id(nullable),
                   penyedia_pemohon_id(FK ke pemohon, termasuk entri tamu),
                   jenis_kontrak_id, karakteristik(TAHUN_TUNGGAL|TAHUN_JAMAK),
                   nomor_kontrak, skpd
rencana          : id, tahun, jenis_tertib, anggaran_pagu, anggaran_realisasi,
                   status(DRAFT|AKTIF_DISAHKAN|SELESAI)
rencana_objek    : rencana_id, objek_id, jadwal_mulai, jadwal_selesai
                   (UNIQUE(rencana_id, objek_id))
petugas          : id, nama, nip, jabatan, peran, aktif
penugasan        : id, rencana_id(nullable), insidental_id(nullable), petugas_id,
                   no_sk, tanggal_sk (CHECK tepat satu rencana_id XOR insidental_id)
simak_definisi   : id, kode(1.a.1...), jenis_tertib, judul,
                   sumber_lampiran, status_verifikasi_definisi(UNVERIFIED|OK)
simak_definisi_sasaran: id, simak_definisi_id, jenis_pemohon, wajib(bool)
simak_field      : id, simak_definisi_id, kunci, label, tipe, wajib, urutan, opsi
simak_butir      : id, simak_definisi_id, kode_butir, uraian_butir, bobot_skor,
                   urutan
permintaan_simak : id, rencana_id(nullable), insidental_id(nullable),
                   jenis_pengawasan(RUTIN|INSIDENTAL), objek_id,
                   simak_definisi_id, sasaran_peran(PEMILIK|PPK|PENYEDIA_BUJK),
                   tanggal_kirim, tenggat, status, dibuat_oleh_petugas_id
                   (CHECK tepat satu rencana_id XOR insidental_id)
simak_isian      : id, permintaan_id, versi, tanggal_pengawasan, jawaban JSONB,
                   skor_total NUMERIC(6,2), kesimpulan, status_verifikasi,
                   alasan_tolak, tenggat_perbaikan, diverifikasi_oleh_petugas_id,
                   diverifikasi_at, diinput_admin(bool), diinput_oleh_petugas_id
simak_penilaian  : id, simak_isian_id, simak_butir_id, hasil(SESUAI|TIDAK|NA),
                   temuan, skor NUMERIC(6,2)
simak_lampiran   : id, simak_isian_id, file_id, jenis(SURAT_PERNYATAAN|BUKTI)
rekomendasi      : id, simak_isian_id, objek_id, uraian, tindakan, tenggat,
                   status(DRAFT|DISAMPAIKAN|MENUNGGU_TINDAK_LANJUT|SELESAI|
                   LEWAT_TENGGAT)
tindak_lanjut    : id, rekomendasi_id, versi, uraian, file_id,
                   status_verifikasi, alasan_tolak
laporan_pelaku   : id, pemohon_id, objek_id(nullable),
                   jenis(USAHA_TAHUNAN|PENYELENGGARAAN|PEMANFAATAN), tahun,
                   periode(mis. 'TAHUNAN'|'TW-1'|'01'), versi, file_id,
                   status_verifikasi, alasan_tolak, tenggat, terlambat(bool)
laporan_pengawasan: id, jenis(RUTIN|INSIDENTAL|TAHUNAN), jenis_tertib, tahun,
                   periode, file_id, status(DRAFT|TERVERIFIKASI),
                   dihasilkan_otomatis(bool)
laporan_pengawasan_rekomendasi: laporan_pengawasan_id, rekomendasi_id
kecelakaan       : id, paket_id, pemohon_id(nullable), lokasi, waktu,
                   deskripsi, korban_meninggal, korban_luka, kerugian_rupiah,
                   masalah
insidental       : id, pemicu(KECELAKAAN|KEGAGALAN_BANGUNAN|SOSIAL_LINGKUNGAN|
                   PENGADUAN|REKOMENDASI_RUTIN), referensi_id,
                   objek_id(nullable), status, no_sk_tim
pengaduan        : id, tiket(unik), objek_id(nullable), nama_pelapor(opsional),
                   kontak(opsional), uraian, status, hasil_validasi, alasan,
                   catatan_pemberitahuan
pengaduan_lampiran: id, pengaduan_id, file_id
sanksi           : id, objek_id, insidental_id(nullable),
                   rekomendasi_id(nullable), jenis(PERINGATAN|DENDA|
                   HENTI_SEMENTARA|PEMBERHENTIAN), nominal(NULL bila tidak ada),
                   status(DIREKOMENDASIKAN_KADIS|DISETUJUI_BUPATI|DITOLAK_BUPATI|
                   SELESAI|DICABUT), no_keputusan_bupati, tanggal_keputusan,
                   file_id
profil_opd       : id, tahun(unik), data profil, SDM, data pendukung,
                   pelaksanaan & pengawasan (semua field wajib terstruktur)
berita           : id, judul, isi, status(DRAFT|PUBLISHED), dilihat, tgl_publish
peraturan        : id, kategori, judul, nomor, tahun, status(DRAFT|PUBLISHED),
                   file_id
pelatihan        : id, tahun, nama, metode, lokasi, tanggal_mulai,
                   tanggal_selesai
pelatihan_peserta: id, pelatihan_id, nama, jenis_kelamin(L|P), nik_encrypted,
                   nik_hash
perencanaan_pelatihan: id, tahun(unik aktif), target, file_id,
                   status_verifikasi
laporan_pelatihan: id, pelatihan_id(unik), status_verifikasi (jumlah TKK =
                   COUNT peserta pada pelatihan_id)
konfigurasi_tahun: tahun(PK int), aktif(bool), kecelakaan_nihil(bool),
                   kecelakaan_nihil_catatan, kecelakaan_nihil_oleh_petugas_id,
                   kecelakaan_nihil_at
file             : id, nama_asli, path, mime, ukuran, checksum, pemilik_id
hari_libur       : tanggal, keterangan
audit_log        : id, waktu, aktor_tipe(ADMIN_DINAS|PUBLIK|ANONIM|SYSTEM),
                   user_id(nullable), petugas_id(nullable untuk PUBLIK/SYSTEM/
                   bootstrap awal), aksi, entitas, entitas_id,
                   nilai_lama JSONB, nilai_baru JSONB, ip
notifikasi       : id, user_id, jenis, isi, dibaca

View/rekap: v_rekap_pelatihan (target dari perencanaan_pelatihan TERVERIFIKASI,
terpenuhi & total TKK dari laporan_pelatihan TERVERIFIKASI, capaian per tahun),
v_dashboard_* (pembilang/penyebut per indikator).

================================================================================
8. IMPOR, EKSPOR, DAN DOKUMEN
================================================================================
8.1 Impor Excel (Paket, Kecelakaan, Pelatihan) (D-11)
- Templat baku diunduh dari aplikasi; versi templat dicantumkan.
- Validasi per baris; laporan baris gagal (nomor baris, kolom, alasan) dapat
  diunduh; baris valid dapat diimpor sebagian bila admin memilih.
- Pencegahan duplikat: kunci alami (mis. tahun + nomor_kontrak untuk Paket,
  dengan penautan otomatis ke entri tamu BUJK berdasarkan NIB).
- Impor bersifat transaksi per batch dan tercatat di audit log; dapat
  dibatalkan (rollback batch) selama belum diverifikasi.
- Batas ukuran berkas dan jumlah baris (mis. 5.000 baris).
8.2 Ekspor
- Tabel mana pun: Excel (xlsx), CSV; Pelatihan: Export dan Print.
- Laporan tahunan format Lampiran IV (D-15) [UNVERIFIED isi].
- Pencegahan formula injection pada sel yang diawali = + - @.
8.3 Unggah Dokumen (D-05)
- Server sendiri, di luar web root; jenis diizinkan: PDF, JPG, PNG (maks 10 MB
  per berkas) [ASSUMED]; pemeriksaan MIME sebenarnya (bukan hanya ekstensi);
  nama file diacak; checksum; pemindaian malware bila tersedia.
- Akses berkas lewat endpoint terotorisasi (INV-ISO), bukan URL publik.
- Tautan eksternal opsional, tidak menggantikan unggahan.

================================================================================
9. KEBUTUHAN NON-FUNGSIONAL
================================================================================
9.1 Keamanan
NFR-SEC-01 HTTPS wajib, HSTS. NFR-SEC-02 Kontrol akses berbasis peran di server
dan RLS database. NFR-SEC-03 Proteksi OWASP Top 10 (SQL injection via query
terparameter/ORM, XSS via escaping, CSRF, SSRF, IDOR). NFR-SEC-04 Rate limit
login, daftar, pengaduan. NFR-SEC-05 Rahasia di variabel lingkungan, bukan di
kode. NFR-SEC-06 Dependensi diaudit dan versi dipin.
9.2 Pelindungan Data Pribadi [UNVERIFIED - tinjauan hukum diperlukan]
NIK/NPWP dienkripsi di level kolom (AES-256-GCM) disertai blind index
HMAC-SHA256 (nik_hash/npwp_hash) untuk pencarian & pencegahan duplikat tanpa
membuka plaintext; berkas KTP dienkripsi at-rest; akses dibatasi admin; data
minimum; kebijakan retensi dan penghapusan ditetapkan Dinas; persetujuan
(consent) saat pendaftaran dan pengaduan; pemberitahuan privasi; log akses
data sensitif.
9.3 Audit Log
Semua tindakan admin dan perubahan status mencatat: aktor_tipe, siapa (user_id),
petugas yang bertindak (D-14, wajib dipilih dari modul Personalia untuk setiap
tindakan ADMIN_DINAS, kecuali bootstrap petugas pertama sebelum ada data
Personalia dan pemulihan darurat oleh pengelola server), apa, kapan, nilai lama
dan baru, IP. Log bersifat append-only (tidak dapat diubah/dihapus dari
aplikasi). Pembacaan berita (view counter) dikecualikan dari audit log dan
optimistic lock.
9.4 Kinerja
Daftar bertabel <= 2 detik untuk 100.000 baris pada paginasi server dengan
indeks; dashboard <= 3 detik (agregat boleh di-cache dengan tombol Refresh).
Perkiraan beban: <= 200 pengguna aktif, <= 20 pengguna bersamaan [ASSUMED].
9.5 Ketersediaan dan Cadangan
Cadangan harian database dan berkas, retensi 30 hari, uji pemulihan tiap
triwulan. Target ketersediaan 99% jam kerja [ASSUMED]. RPO 24 jam, RTO 8 jam.
9.6 Pemulihan Akun Admin Tunggal (runbook)
Titik tunggal kegagalan: lupa sandi/ganti staf/akun diretas. Prosedur: (a)
pengelola server melakukan reset lewat akses teknis dengan berita acara; (b)
tercatat di audit log; (c) serah terima jabatan mengganti kredensial dan
email/MFA; (d) kredensial dan backup code MFA darurat disimpan tersegel oleh
Kepala Dinas. Risiko tanpa pemisahan tugas dicatat: admin yang sama membuat
rencana, memverifikasi, dan merekomendasikan; mitigasi: audit log dan petugas
tercatat.
9.7 Kegunaan
Responsif (desktop dan ponsel), bahasa Indonesia, kontras dan label aksesibel
(WCAG 2.1 AA sebagai target), pesan kesalahan jelas.
9.8 Pemeliharaan
Kode dalam repositori versi, migrasi database terversi, CI uji otomatis, log
aplikasi terpusat, dokumentasi. Pihak pemelihara pasca rilis ditetapkan Dinas
[UNVERIFIED].
9.9 Integritas Data
Soft delete dengan partial unique index, transaksi atomik, constraint database
untuk invarian (Bagian 10), zona waktu Asia/Jakarta, uang NUMERIC (bukan float).

================================================================================
10. ATURAN BISNIS DAN INVARIAN
================================================================================
INV-01 Wilayah selalu Pamekasan/Jawa Timur dari konfigurasi.
INV-02 Data TERVERIFIKASI tidak dapat ditimpa; hanya revisi bersejarah (versi
       baru) atau pembatalan verifikasi beralasan wajib.
INV-03 Penolakan dan pembatalan verifikasi wajib beralasan (min. 10 karakter).
INV-04 Progres fisik dan keuangan antara 0 dan 100.
INV-05 tanggal_selesai >= tanggal_mulai; nilai kontrak >= 0.
INV-06 Satu laporan pelaku aktif per (pemohon_id, objek_id, jenis, tahun,
       periode) pada data non-terhapus (partial unique index).
INV-07 TOTAL TKK rekap = jumlah peserta kegiatan pelatihan dengan
       laporan_pelatihan berstatus TERVERIFIKASI pada tahun itu; peserta tidak
       dapat ditambah/diubah setelah laporan TERVERIFIKASI (INV-02);
       CAPAIAN = TERPENUHI / TARGET.
INV-08 Objek "di luar kewenangan" tidak masuk perhitungan dashboard dan tidak
       dapat dipilih ke dalam rencana pengawasan.
INV-09 Laporan tahunan pengawasan dihasilkan otomatis dari laporan rutin dan
       insidental berstatus TERVERIFIKASI; tidak ada input manual.
INV-10 Simak 2.a, Kecelakaan, dan simak Penyelenggaraan merujuk Paket (FK),
       dan penyedia merujuk registri pemohon/entri tamu (bukan teks bebas).
INV-11 Rekomendasi hanya dibuat atas simak TERVERIFIKASI.
INV-12 Publik hanya mengakses data miliknya atau sasaran tugasnya (INV-ISO).
INV-13 Data terverifikasi tidak dapat dihapus tanpa pembatalan verifikasi dahulu
       (termasuk hapus terpilih pada Pelatihan bila laporan sudah TERVERIFIKASI).
INV-14 Tenggat dihitung server dengan kalender hari kerja (batas 23:59:59 WIB);
       job kedaluwarsa idempoten dan tidak menimpa isian yang sudah dikirim
       sebelum tenggat.
INV-15 Satu daftar tahun dari konfigurasi_tahun dipakai semua filter dan
       dashboard.
INV-16 Setiap tindakan admin mencatat petugas yang bertindak (kecuali bootstrap
       petugas pertama dan pemulihan darurat yang tercatat).
INV-17 Tanggal pengawasan (simak_isian.tanggal_pengawasan), waktu kecelakaan,
       dan tanggal pelaksanaan pelatihan realisasi tidak boleh di masa depan
       (> waktu hari ini WIB).
INV-18 Sanksi hanya dapat berstatus DISETUJUI_BUPATI atau DITOLAK_BUPATI setelah
       ada nomor keputusan bupati, tanggal keputusan, dan dokumen keputusan;
       hanya DISETUJUI_BUPATI yang dapat berubah ke SELESAI atau DICABUT.
INV-19 Jumlah korban kecelakaan (meninggal, luka), kerugian_rupiah, dan jumlah
       SDM OPD bernilai >= 0.

================================================================================
11. MATRIKS PENGUJIAN (ringkas; setiap aturan punya tes)
================================================================================
ID     Aturan                  Skenario uji                          Hasil diharapkan
T-01   FR-AUT-02               Akun belum terverifikasi isi simak    Ditolak 403; akun DITOLAK bisa edit profil
T-02   INV-12                  Publik A akses simak publik B (ID)    404/403, juga di DB (RLS)
T-03   4.2 / S-01              Permintaan Selasa 1 Des 2026          Tenggat Senin 21 Des 2026 23:59:59 WIB
T-04   4.2                     Libur nasional di rentang             Tenggat bergeser
T-05   4.2                     Hari ke-15 00:00:01 WIB tanpa kirim   TIDAK_MENYAMPAIKAN
T-06   4.2                     Perbaikan tetap DITOLAK lewat 5 HK    LEWAT_TENGGAT_PERBAIKAN
T-07   INV-02                  Ubah data terverifikasi               Ditolak; revisi membuat versi baru
T-08   INV-03                  Tolak tanpa alasan / <10 karakter     Validasi gagal
T-09   INV-04/05               Progres 120, selesai<mulai            Ditolak
T-10   6.1 / S-02              40 target rencana, 8 lengkap verified 20%
T-11   6.1 / 6.3               Penyebut 0 atau belum ada rencana     "n/a"
T-12   INV-08                  Paket APBN                            Tidak dihitung; ditolak masuk rencana
T-13   INV-07 / INV-02         Tambah peserta sebelum vs sesudah     Boleh sebelum & masuk rekap setelah
                               laporan pelatihan TERVERIFIKASI         verifikasi; ditolak setelah TERVERIFIKASI
T-14   FR-LAP-03/INV-06        Laporan rutin/tahunan ganda sama      Ditolak (partial unique index); boleh jika
                               vs buat ulang setelah soft delete     entri lama sudah di-soft-delete
T-15   FR-LAP-01               Laporan usaha lewat 31 Jan tahun+1    Penanda terlambat = true tercatat
T-16   FR-ADU-01               6 pengaduan/jam dari satu IP          Pengiriman ke-6 ditolak
T-17   FR-ADU-02               Validasi tidak dapat ditindaklanjuti  Status akhir; pelapor diberi tahu
T-18   D-11                    Impor Excel dengan baris salah        Laporan baris gagal; tanpa duplikat
T-19   D-12/INV-13             Hapus terpilih berisi data verified   Diblok
T-20   9.3/INV-16              Tindakan admin tanpa petugas          Ditolak (kecuali bootstrap petugas pertama)
T-21   8.3                     Unggah .exe diganti ekstensi .pdf     Ditolak (MIME)
T-22   9.2                     Cek kolom NIK di database            Terenkripsi + ada nik_hash
T-23   FR-REG-02               BUJK kualifikasi besar + override     Otomatis luar kewenangan; override aman
T-24   FR-SPJ-04/05            Berita/Peraturan Draft diakses anonim Tidak tampil
T-25   FR-SAN-01/INV-18        Putuskan sanksi tanpa no. keputusan   Ditolak; DITOLAK_BUPATI tidak bisa DICABUT
T-26   FR-AUT-03               6 login gagal                         Akun terkunci sementara
T-27   FR-SIM-06               Kartu vs filter tab                   Perilaku sesuai definisi tertulis
T-28   9.5                     Pulihkan cadangan                     Data konsisten
T-29   4.2 / INV-14            Perbaikan dikirim hari ke-4, admin    Cron hari ke-6 TIDAK menandai
                               baru verifikasi hari ke-6             LEWAT_TENGGAT_PERBAIKAN
T-30   FR-REG-03               Paket dgn entri tamu -> BUJK daftar   Akun ditautkan ke entri tamu oleh admin
T-31   6.2 / FR-SPJ-03         Deklarasi kecelakaan nihil tahun X    Komponen (3) SIPJAKI bernilai 100%
T-32   3.4 / INV-ISO           Paket: PPK & BUJK akses objek, simak  PPK ditolak isi simak sasaran PENYEDIA_BUJK

================================================================================
12. ASUMSI, ITEM UNVERIFIED, RISIKO, DAN MILESTONE 0
================================================================================
12.1 Daftar ASSUMED (konfirmasi ke Dinas)
A-01 K-1 formulir pengaduan terbuka dengan CAPTCHA dan batas.
A-02 K-3 DAU/DBHP masuk kewenangan kabupaten; Rantai Pasok & Bangunan default dalam kewenangan.
A-03 Rumus dashboard 6.1-6.3 (komponen SIPJAKI biner 0/100; dampak: angka dashboard saja).
A-04 Satuan target pelatihan = jumlah TKK; TERPENUHI = TOTAL TKK.
A-05 "Uji Petik" = laporan insidental; arti "Perlu Laporan" (belum tertaut laporan pengawasan).
A-06 Pemetaan tab 1.a.1-1.a.6 ke enam kategori rantai pasok.
A-07 Batas berkas 10 MB, jenis PDF/JPG/PNG; beban pengguna.
A-08 Verifikasi email/kontak sebelum antrean admin.
A-09 Kecelakaan: kerugian dipecah menjadi korban dan rupiah.
A-10 "Lampiran 3" di situs = bagian dari Lampiran II, bukan Lampiran III peraturan.
A-11 Batas laporan usaha tahunan BUJK = 31 Januari tahun berikutnya pukul 23:59:59 WIB.

12.2 Daftar UNVERIFIED (wajib ditutup di Milestone 0)
U-01 Kolom 14 simak (1.a.2-1.a.6, 1.b.1-1.b.2, 1.c-1.f, 2.b-2.d) serta daftar
     butir penilaian standar seluruh 17 simak dari Lampiran II.
U-02 Naskah resmi Permen PUPR 1/2023 (sumber sekunder tidak lengkap; pasal 25,
     37, 39, 41, 50-52 terpotong).
U-03 Aturan awal hitungan hari kerja, daftar libur, dan periode baku laporan
     penyelenggaraan/pemanfaatan.
U-04 Format Lampiran IV dan alur sanksi Lampiran III.
U-05 Batas kewenangan: kualifikasi BUJK, sumber dana, rantai pasok, dan bangunan.
U-06 Arti resmi indikator SIPJAKI (55%).
U-07 Tinjauan hukum UU PDP, retensi data, dasar pengambilan KTP/NPWP.
U-08 Versi Next.js, Node, PostgreSQL (>= 15 disarankan); hosting (mis. data
     center pemda); pemelihara pasca rilis.
U-09 Apakah publik non-login boleh melihat Berita dan Peraturan (diusulkan ya).
U-10 Ketersediaan validasi NIB/NPWP otomatis (tidak diasumsikan).

12.3 Risiko
R-01 Akun admin tunggal (SPOF dan tanpa pemisahan tugas): mitigasi 9.6, MFA,
     audit log, serah terima.
R-02 Pemohon tidak punya NIB/NPWP/KTP: matriks 3.2 per jenis.
R-03 Data pribadi sensitif: enkripsi, blind index, minimisasi, tinjauan hukum.
R-04 Lampiran resmi berbeda dari asumsi: form dinamis memperkecil dampak.
R-05 SIPJAKI pusat paralel: input ganda; mitigasi ekspor Excel/PDF.
R-06 Akun/pengaduan palsu dan spam: verifikasi manual, CAPTCHA, rate limit.
R-07 Angka dashboard salah arti: rumus diberi label ASSUMED, dapat ditelusuri.
R-08 Sumber sekunder regulasi: wajib dicocokkan ke naskah resmi.

12.4 Milestone 0 (sebelum pembangunan)
M0-1 Dapatkan Lampiran II-IV resmi (Dinas/dprkppamekasan.id), isi
     simak_definisi, simak_field, simak_butir, simak_definisi_sasaran, tandai
     U-01 selesai.
M0-2 Konfirmasi A-01 s.d. A-11 dalam rapat dengan Dinas; catat berita acara.
M0-3 Tetapkan hosting, versi teknologi, pemelihara, kebijakan cadangan.
M0-4 Tinjauan hukum data pribadi.
M0-5 Daftar hari libur, kebijakan hitung tenggat, dan periode laporan pelaku.
M0-6 Rencana pemulihan akun admin, tunjuk petugas pengelola server.

Catatan kejujuran: dokumen ini tidak dapat menjamin rancangan "sempurna" atau
"bebas bug". Yang dijamin: cacat yang diketahui telah ditutup atau ditandai,
setiap aturan memiliki uji, dan risiko tersisa dilaporkan.

================================================================================
LAMPIRAN A. PETA MENU
================================================================================
[Admin]
 Beranda (Dashboard Wilayah)
 Tertib Usaha Jasa Konstruksi
   Perencanaan Pengawasan | Pelaksanaan Pengawasan (Simak 1.a.1-1.a.6, 1.b.1,
   1.b.2, 1.c, 1.d, 1.e, 1.f) | Rekomendasi dan Tindak Lanjut | Pelaporan
 Tertib Penyelenggaraan Jasa Konstruksi
   Perencanaan | Pelaksanaan (2.a-2.d) | Rekomendasi dan Tindak Lanjut | Pelaporan
 Tertib Pemanfaatan Jasa Konstruksi
   Perencanaan | Pelaksanaan (Simak 3) | Rekomendasi dan Tindak Lanjut | Pelaporan
 Pengawasan Insidental (baru): Insidental, Pengaduan, Sanksi
 SIPJAKI: Profil OPD, Data Paket Pekerjaan, Kecelakaan, Berita, Peraturan,
   Pelatihan dan/atau Sertifikasi
 Penyelenggaraan Pelatihan dan Fasilitasi Sertifikasi TKK:
   Perencanaan, Laporan Fasilitasi, Rekapitulasi
 Administrasi (baru): Akun Pendaftar, Personalia, Master Data, Audit Log
[Publik login]
 Beranda Saya, Profil dan Dokumen, Objek Saya, Permintaan Simak, Simak Saya,
 Rekomendasi dan Tindak Lanjut, Laporan Saya, Notifikasi
 (Catatan: akun MENUNGGU_VERIFIKASI/DITOLAK hanya dapat mengakses Beranda Saya
  dan Profil dan Dokumen sampai terverifikasi.)
[Anonim]
 Beranda, Berita, Peraturan, Pengaduan, Cek Status, Daftar/Login
Perbaikan penamaan: "Sertifikassi" -> "Sertifikasi"; label radar disamakan
dengan nama menu; footer situs asal (c 2015-2022 djbk v3.0.1) tidak disalin.

================================================================================
LAMPIRAN B. KATALOG SIMAK
================================================================================
Status kolom: [CATATAN MENU] = dari catatan situs; [UNVERIFIED] = menunggu
Lampiran II.

1.a.1 Pemenuhan persyaratan usaha rantai pasok sumber daya konstruksi
      [CATATAN MENU] kualifikasi, nama produsen, nama pemilik, no kontak,
      tanggal, kepemilikan izin, keabsahan izin, kapasitas, izin BB,
      keabsahan BB. (Wilayah otomatis; status dan aksi dari sistem.)
1.a.2-1.a.6 [UNVERIFIED] diduga kategori rantai pasok lain (A-06)
1.b.1, 1.b.2, 1.c, 1.d, 1.e, 1.f [UNVERIFIED]
2.a   Pemenuhan standar keamanan, keselamatan, kesehatan, keberlanjutan konstruksi
      [CATATAN MENU] nama proyek, nilai proyek, nomor kontrak, waktu
      pelaksanaan, penyedia jasa, nama SKPD, waktu pengawasan -> data master
      dirujuk dari Paket Pekerjaan (INV-10), waktu pengawasan pada
      simak_isian.tanggal_pengawasan + butir penilaian [UNVERIFIED].
2.b, 2.c, 2.d [UNVERIFIED]
3     Pemanfaatan produk konstruksi terhadap bangunan konstruksi
      [CATATAN MENU] nama bangunan, lokasi, nama pemilik, nama pengelola,
      waktu pengawasan + butir penilaian [UNVERIFIED].
Catatan: butir penilaian (simak_butir -> simak_penilaian: sesuai/tidak sesuai/
tidak berlaku, temuan, skor) wajib ada di semua simak (FR-SIM-04), definisi
butir dari Lampiran II.

================================================================================
LAMPIRAN C. DAFTAR KEPUTUSAN DESAIN
================================================================================
D-01 Mesin status verifikasi baku + pemisahan status proses (Bagian 4)
D-02 Perencanaan dan Pelaporan satu modul dengan atribut jenis_tertib
D-03 Rantai pengawasan registri->rencana->simak->verifikasi->rekomendasi->
     tindak lanjut->laporan
D-04 Laporan rutin memakai periode, unik per (pemilik, objek, jenis, tahun, periode)
D-05 Dokumen diunggah ke server sendiri; tautan eksternal opsional
D-06 Next.js + PostgreSQL, satu aplikasi
D-07 Rekap pelatihan dihitung otomatis dari perencanaan & laporan terverifikasi
D-08 Menu SIPJAKI khusus Admin; Berita/Peraturan Published tampil publik
D-09 Paket Pekerjaan sebagai master; simak/kecelakaan merujuk
D-10 Jumlah TKK dari peserta pelatihan (satu sumber)
D-11 Impor Excel: templat, validasi baris, laporan gagal, anti-duplikat
D-12 Soft delete (dengan partial unique index) + audit log; data terverifikasi
     tidak dihapus langsung
D-13 Laporan Pelaku dipisah dari Laporan Pengawasan; tahunan otomatis
D-14 Satu akun admin, petugas tercatat pada setiap tindakan (kecuali bootstrap)
D-15 Ekspor laporan tahunan format Lampiran IV
D-16 Penanda "di luar kewenangan" (dengan proteksi override admin)
D-17 Modul pengawasan insidental, pengaduan, sanksi
================================================================================
AKHIR DOKUMEN
================================================================================