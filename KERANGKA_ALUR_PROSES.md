# Kerangka Alur Proses & Fungsi Sistem — SIPJAKI DPRKP Kabupaten Pamekasan

Dokumen ini merangkum arsitektur, peran pengguna, alur proses end-to-end, serta fungsi tiap modul pada aplikasi **SIPJAKI DPRKP Kabupaten Pamekasan** agar mudah dipahami dan dipresentasikan kepada pihak Dinas.

---

## 1. Identitas & Ruang Lingkup Tusi
* **OPD:** Dinas Perumahan Rakyat dan Kawasan Permukiman (DPRKP) Kabupaten Pamekasan
* **Bidang:** Perumahan Prasarana Sarana Utilitas Umum dan Tata Bangunan
* **Seksi:** Perencanaan Pengendalian Perumahan dan Bina Konstruksi
* **Level Suburusan:** Hanya Tusi

---

## 2. Aktor & Pembagian Hak Akses

Aplikasi menggunakan **2 role akun terdaftar** di PostgreSQL (`users.role`) ditambah akses pengunjung umum, dengan pengamanan **Row-Level Security (RLS)** di level database:

| Aktor | Role Sistem | Halaman Utama | Ruang Lingkup & Aturan |
| :--- | :--- | :--- | :--- |
| **Publik / Umum** | `ANONIM` | `/`, `/berita`, `/peraturan`, `/registrasi-rekanan` | Membaca informasi publik (berita & peraturan `PUBLISHED`), mendaftar sebagai rekanan baru. |
| **Pelaku Usaha / Rekanan** | `PUBLIK` | `/portal`, `/portal/sdm`, `/portal/paket` | Login setelah disetujui Admin. Hanya bisa melihat & mengelola data perusahaannya sendiri (`pemohon_id`). Inputan baru berstatus **`MENUNGGU_VERIFIKASI`**. |
| **Admin Dinas** | `ADMIN_DINAS` | `/admin`, `/admin/pengawasan/*`, `/admin/sijaki`, `/admin/pelatihan`, `/admin/administrasi` | Mengelola seluruh pengawasan, pelatihan, data SIPJAKI, verifikasi kiriman rekanan, dan referensi. Input langsung oleh Admin berstatus **`TERVERIFIKASI`** otomatis dan seluruh aksinya tercatat bersama petugas aktif ke `audit_log`. |

---

## 3. Gambaran Arsitektur Alur Utama

```mermaid
flowchart TD
    A["Pelaku Usaha Daftar di /registrasi-rekanan"] --> B["Data Masuk Antrean (NONAKTIF / MENUNGGU_VERIFIKASI)"]
    B --> C{"Admin Dinas Verifikasi di Administrasi -> Verifikasi Rekanan"}
    C -- "Ditolak + Alasan" --> D["Status DITOLAK + Email Pemberitahuan"]
    C -- "Disetujui" --> E["Akun AKTIF + Kata Sandi Sementara Dikirim via Email/SMTP"]
    E --> F["Rekanan Login di /login -> Masuk /portal"]

    F --> G1["1. Akun Profil (/portal)"]
    F --> G2["2. SDM & Sertifikasi (/portal/sdm)"]
    F --> G3["3. Data Paket Pekerjaan (/portal/paket)"]

    G2 --> H["Status: MENUNGGU_VERIFIKASI"]
    G3 --> H
    H --> I["Muncul di Lonceng Notifikasi Admin"]
    I --> J{"Admin Verifikasi / Tolak"}
    J -- "TERVERIFIKASI" --> K["Data Sah & Masuk Perhitungan Dashboard / Rekap"]
    J -- "DITOLAK + Alasan" --> L["Rekanan Perbaiki & Ajukan Ulang"]

    M["Admin Input Langsung (SDM, Paket, Objek)"] --> K
```

---

## 4. Penjelasan Detail Setiap Alur & Fungsi Modul

### A. Portal Publik (`/`, `/berita`, `/peraturan`)
1. **Beranda (`/`)**: Ringkasan layanan pengawasan jasa konstruksi DPRKP, berita terbaru (`PUBLISHED`), peraturan terbaru (`PUBLISHED`), serta tombol menuju **Masuk**, **Registrasi Rekanan**, dan **Peraturan**.
2. **Berita (`/berita`)**: Daftar berita pembinaan & pengawasan jasa konstruksi beserta penghitung jumlah dilihat.
3. **Peraturan (`/peraturan`)**: Katalog regulasi jasa konstruksi dengan pencarian nomor/judul, filter kategori dinamis dari database (`master_kategori_peraturan`), unduhan PDF, dan tautan eksternal tervalidasi (`http`/`https`).

---

### B. Registrasi Rekanan & Persetujuan Akun Admin
* **Lokasi Halaman:**
  * Pendaftaran Publik: `src/app/registrasi-rekanan/page.tsx` (`/registrasi-rekanan`, `/daftar` otomatis redirect ke sini)
  * Persetujuan Admin: `src/app/admin/administrasi/page.tsx` (Tab **Verifikasi Rekanan**)
  * Backend & Email: `src/services/auth.service.ts` (`registerRekanan`, `verifyPemohonAccountByAdmin`), `src/lib/mailer.ts`
* **Alur Proses:**
  1. Pelaku usaha mengisi formulir registrasi (Data Perusahaan: Nama Perusahaan, NPWP, NIB, Alamat; Data Kontak: Nama Pemilik/Direktur, Email, Telepon; Klasifikasi & Kualifikasi: Kualifikasi `Kecil/Menengah/Besar`, Klasifikasi, Asosiasi) dan soal keamanan CAPTCHA.
  2. Data tersimpan pada `users` (`status_akun = 'NONAKTIF'`) dan `pemohon` (`status_verifikasi = 'MENUNGGU_VERIFIKASI'`). Pendaftar **belum bisa login** sebelum disetujui Admin dan belum bisa memakai fitur lupa sandi.
  3. Admin memeriksa pendaftar di **Administrasi -> Verifikasi Rekanan** (atau lewat **Lonceng Notifikasi**):
     * **Setujui:** Akun berubah menjadi `AKTIF`, sistem membuat kata sandi sementara acak dan mengirim informasi login ke email pendaftar via SMTP (`nodemailer`). Jika SMTP di `.env` belum diisi (mode lokal), kata sandi sementara ditampilkan di popup Admin.
     * **Tolak:** Admin wajib mengisi alasan minimal 10 karakter; status menjadi `DITOLAK` dan notifikasi dikirim ke email pendaftar. Bila sebelumnya keliru menolak, Admin masih dapat menyetujuinya kembali.

---

### C. Portal Pelaku Usaha (`/portal`, `/portal/sdm`, `/portal/paket`)
Setelah login di `/login`, akun dengan role `PUBLIK` otomatis masuk ke **Portal Rekanan** yang memiliki 3 menu utama:

1. **Akun Profil (`/portal`)**
   * Melihat identitas perusahaan (Email, NIB, NPWP tersamar, status verifikasi).
   * Memperbarui data perusahaan (Nama Perusahaan, Nama Pemilik/Direktur, Alamat, Telepon, Kualifikasi, Klasifikasi, Asosiasi) serta mengganti kata sandi.
2. **SDM Tenaga Kerja & Sertifikasi/Kompetensi (`/portal/sdm`)**
   * Menambah/mengubah data SDM perusahaan (Nama, NIK terenkripsi AES-256-GCM + ditampilkan tersamar, Jenis Kelamin, Jabatan/Keahlian, Pendidikan, Telepon).
   * Pada setiap SDM, perusahaan dapat menambahkan sertifikat kompetensi (`SKK`, `SKA`, `SKT`, atau `LAINNYA`) lengkap dengan nomor sertifikat, klasifikasi, subklasifikasi, jenjang, penerbit, masa berlaku, dan unggahan berkas PDF.
   * Setiap penambahan/perubahan SDM atau sertifikat oleh pelaku usaha otomatis berstatus **`MENUNGGU_VERIFIKASI`**. Data yang sudah `TERVERIFIKASI` tidak dapat dihapus oleh pelaku usaha (hanya oleh Admin Dinas).
3. **Data Paket Pekerjaan (`/portal/paket`)**
   * Pelaku usaha menginput data paket pekerjaannya (Tahun, No. Kontrak, Nama Paket, SKPD, Nilai Kontrak, Progres Fisik & Keuangan, Tanggal Mulai–Selesai, Sumber Dana, Jenis Kontrak, Karakteristik).
   * Paket kiriman pelaku usaha otomatis berstatus **`MENUNGGU_VERIFIKASI`**. Jika perlu revisi sebelum disahkan atau setelah ditolak Admin, pelaku usaha dapat mengubahnya dan status kembali menjadi `MENUNGGU_VERIFIKASI`. Paket yang sudah `TERVERIFIKASI` tidak dapat dihapus pelaku usaha.

---

### D. Aturan Verifikasi: Input Pelaku Usaha vs Input Langsung Admin

| Sumber Input | SDM & Sertifikasi | Paket Pekerjaan | Objek Pengawasan |
| :--- | :--- | :--- | :--- |
| **Input Pelaku Usaha (`/portal/*`)** | Status awal: `MENUNGGU_VERIFIKASI` | Status awal: `MENUNGGU_VERIFIKASI` | Status awal: `MENUNGGU_VERIFIKASI` (saat diajukan) |
| **Input Langsung Admin (`/admin/*`)** | **Langsung `TERVERIFIKASI`** | **Langsung `TERVERIFIKASI`** | **Langsung `TERVERIFIKASI`** |

> **Dampak ke Dashboard KPI:** Pada indikator **SIPJAKI** di Dashboard Admin, hanya `paket_pekerjaan` yang berstatus **`TERVERIFIKASI`** yang dihitung memenuhi komponen KPI.

---

### E. Menu & Fungsi Sisi Admin Dinas (`/admin/*`)

#### 1. Ringkasan — Dashboard (`/admin`)
* Menampilkan **5 Indikator Kinerja** tahunan + **Radar Kinerja**:
  1. **Tertib Usaha** (% objek dalam rencana disahkan yang terawasi lengkap)
  2. **Tertib Penyelenggaraan** (% objek dalam rencana disahkan yang terawasi lengkap)
  3. **Tertib Pemanfaatan** (% objek dalam rencana disahkan yang terawasi lengkap)
  4. **SIPJAKI** (persentase pemenuhan 6 komponen: Profil OPD Lengkap, Paket Pekerjaan Terverifikasi >= 1, Kecelakaan / Deklarasi Nihil, Berita Published >= 1, Peraturan Published >= 1, Pelatihan >= 1)
  5. **Pelatihan TKK** (capaian jumlah peserta TKK terverifikasi terhadap target tahunan)

#### 2. Pengawasan 3 Tertib (`/admin/pengawasan/usaha`, `penyelenggaraan`, `pemanfaatan`)
Setiap jenis tertib memiliki 3 tab proses berurutan:
1. **Perencanaan**:
   * Membuat dokumen rencana pengawasan tahunan (`DRAFT` -> pilih objek dalam kewenangan Kabupaten -> atur jadwal mulai/selesai -> tugaskan petugas pengawas dengan No. SK & Tanggal SK -> sahkan menjadi `AKTIF_DISAHKAN`).
   * Panel **Perencanaan & Rekap** untuk unggah/tautan dokumen referensi rencana.
2. **Daftar Simak**:
   * Mengirim permintaan Daftar Simak rutin sesuai kode instrumen Lampiran Permen PUPR 1/2023 dan sasaran peran (`PEMILIK`, `PPK`, `PENYEDIA_BUJK`) dengan tenggat otomatis hari kerja WIB (memperhitungkan Sabtu–Minggu dan tabel `hari_libur`).
   * Pengawas dapat mengisi **Input Luring** langsung beserta lampiran berkas, menilai butir instrumen (`SESUAI`, `TIDAK`, `NA` + skor otomatis), lalu memverifikasi (`TERVERIFIKASI`), menolak untuk perbaikan 5 hari kerja (`DITOLAK`), atau membatalkan verifikasi.
   * Evaluasi tenggat idempoten otomatis (`/api/cron/deadlines`) menandai permintaan yang melewati batas waktu menjadi `TIDAK_MENYAMPAIKAN` atau `LEWAT_TENGGAT_PERBAIKAN`.
3. **Pelaporan**:
   * Membuat laporan rutin/uji petik atau **Generate Laporan Tahunan** otomatis dari hasil Simak terverifikasi.
   * Verifikasi/tolak laporan serta ekspor dokumen **Lampiran IV XLSX** (`/api/laporan-pengawasan/export-lampiran-iv`), **DOCX**, dan **PDF** (`/api/laporan-pengawasan/[id]/outline`).

#### 3. Data SIPJAKI (`/admin/sijaki`)
1. **Profil OPD**: Pengisian profil dinas, bidang, seksi, level suburusan, alamat, kontak, dan komposisi SDM OPD per tahun.
2. **SDM & Sertifikasi**: Melihat seluruh SDM perusahaan + sertifikatnya, **input langsung SDM/Sertifikat** (langsung `TERVERIFIKASI`), serta **Verifikasi / Tolak** SDM maupun sertifikat yang dikirim pelaku usaha.
3. **Paket Pekerjaan**: Input manual (bisa pilih rekanan terdaftar atau input manual tamu), **Impor Excel massal** (`.xlsx` via `/api/paket/import` dengan templat resmi), edit progres fisik & keuangan 12 bulan, **Verifikasi / Tolak** paket kiriman rekanan, serta ekspor `XLSX` & `CSV`.
4. **Kecelakaan Kerja**: Pencatatan kejadian kecelakaan konstruksi atau **Deklarasi Kecelakaan Nihil** per tahun anggaran + ekspor `XLSX` & `CSV`.
5. **Berita Publik**: Buat, ubah, terbitkan (`PUBLISHED`), arsipkan (`DRAFT`), dan hapus berita.
6. **Peraturan**: Kelola peraturan per kategori dinamis (`master_kategori_peraturan`), berkas PDF, tautan eksternal, dan status tayang.

#### 4. Pelatihan TKK (`/admin/pelatihan`)
1. **Perencanaan**: Penetapan target jumlah peserta pelatihan TKK per tahun (dukungan verifikasi langsung Admin).
2. **Kegiatan & Peserta**: Input kegiatan pelatihan (tahun, metode dari `master_metode_pelatihan`, lokasi, tanggal), input/ubah/hapus peserta (NIK terenkripsi + tersamar), unggah berkas/catatan laporan, dan pengesahan laporan (`TERVERIFIKASI`, `DITOLAK`, `BATAL_VERIFIKASI`). Kegiatan yang laporannya sudah `TERVERIFIKASI` terkunci dari penambahan peserta baru atau penghapusan massal.
3. **Rekapitulasi**: Tabel capaian otomatis per tahun dari view database `v_rekap_pelatihan`.

#### 5. Administrasi (`/admin/administrasi`)
1. **Verifikasi Rekanan**: Persetujuan/penolakan pendaftar rekanan baru + pengiriman akses akun ke email.
2. **Objek Pengawasan**: Manajemen registri objek (`USAHA`, `PAKET`, `BANGUNAN`), penentuan kewenangan otomatis (Kabupaten vs Luar Kabupaten), override kewenangan dengan alasan wajib, serta verifikasi objek.
3. **Petugas Pengawas**: Manajemen personalia pengawas aktif (wajib dipilih pada header topbar Admin agar setiap aksi tercatat akuntabel di `audit_log`).
4. **Tahun & Referensi**: Konfigurasi tahun anggaran aktif, daftar hari libur kerja, wilayah (Provinsi/Kabupaten), dan katalog referensi (`Sumber Dana`, `Jenis Kontrak`, `Kualifikasi Usaha`, `Kategori Peraturan`, `Metode Pelatihan`).
5. **Keamanan & Akun**: Pengaturan MFA/TOTP Admin dengan QR Code serta serah terima kredensial akun Admin Dinas.

---

## 5. Penjaga Keamanan & Keandalan Data
* **Isolasi Data (RLS):** Role `PUBLIK` terisolasi oleh PostgreSQL Row-Level Security pada level transaksi (`src/db/pool.ts`). Berkas sertifikat yang diunggah Admin untuk SDM rekanan tetap dapat diunduh oleh rekanan pemiliknya, tetapi ditolak (`404`) untuk rekanan lain.
* **Enkripsi PII:** NIK dan NPWP dienkripsi dengan `AES-256-GCM` + `HMAC-SHA256` blind index sehingga plaintext tidak pernah terekspos pada daftar tabel.
* **Proteksi Autentikasi & Request:** JWT `HS256` dengan pencabutan token server-side (`revoked_tokens` & `session_version`), proteksi CSRF double-submit cookie, rate limiting per IP, CAPTCHA HMAC sekali pakai, lockout akun setelah 5 kali gagal login, validasi magic-byte unggahan PDF/XLSX, serta `audit_log` append-only.
