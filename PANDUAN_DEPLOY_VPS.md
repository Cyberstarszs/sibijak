# Panduan Lengkap Pembelian VPS hingga Deploy Publik SIBIJAK / SIPJAKI Pamekasan

Dokumen ini merangkum langkah lengkap dari memilih & membeli VPS hingga aplikasi Next.js + PostgreSQL (RLS) berjalan publik dengan HTTPS, PM2, Nginx, dan Cron di Ubuntu.

---

## 1. Spesifikasi & Pembelian VPS (Biznet Gio NEO Lite)

1. Buka portal **Biznet Gio** -> menu **Compute -> NEO Lite**.
2. Pilih paket sesuai kebutuhan:
   - **Rekomendasi nyaman (tanpa khawatir kehabisan RAM saat `next build`)**: **MS 4.2** (4 GB RAM, Ubuntu 24.04 LTS atau 22.04 LTS).
   - **Opsi hemat**: **SS 2.2** (2 GB RAM) — wajib menambahkan **2 GB Swap** di server sebelum menjalankan `npm run build`.
3. Pilih OS: **Ubuntu 24.04 LTS** (atau **22.04 LTS**).
4. Masukkan kode promo aktif NEO Lite saat checkout (jika tersedia, misalnya promo yang berlaku di portal Biznet Gio seperti `NEOLITEDISC15` / `NEOLITEDISC26`).
5. Konfigurasi **Security Group / Firewall Cloud** di panel Biznet Gio untuk mengizinkan port masuk:
   - `22` (TCP) — SSH
   - `80` (TCP) — HTTP (redirect + verifikasi Let's Encrypt Certbot)
   - `443` (TCP) — HTTPS
   *(Port PostgreSQL `5432` dan Next.js `3000` JANGAN dibuka ke publik).*
6. Arahkan DNS domain/subdomain (misalnya `A record` ke IP publik VPS).

---

## 2. Persiapan Awal Server Ubuntu & Swap

Login via SSH sebagai `root` (atau user sudo):

```bash
ssh root@IP_VPS_ANDA
apt update && apt upgrade -y
apt install -y curl git unzip build-essential nginx certbot python3-certbot-nginx ufw
```

### Buat Swap 2 GB (Wajib untuk paket 2 GB RAM, disarankan juga untuk 4 GB)

```bash
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h
```

### Firewall UFW di Ubuntu

```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw enable
ufw status
```

---

## 3. Instalasi Node.js 20 LTS, PM2, dan PostgreSQL (>= 15)

### Node.js 20 LTS & PM2

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
node -v
npm -v
npm install -g pm2
```

### PostgreSQL (Minimal versi 15)

```bash
apt install -y postgresql postgresql-contrib
psql --version
systemctl enable --now postgresql
```

### Buat User & Database PostgreSQL (RLS)

Aplikasi memakai dua koneksi:
- `DATABASE_ADMIN_URL`: superuser (mis. `postgres`) **hanya untuk migrasi** (`CREATE EXTENSION pgcrypto`, DDL, `GRANT`).
- `DATABASE_URL`: role non-superuser `sipjaki_app` (`NOSUPERUSER NOBYPASSRLS`) agar **Row-Level Security (RLS)** aktif saat runtime.

Set password untuk `postgres`, lalu buat role `sipjaki_app` dan database `sipjaki`:

```bash
sudo -u postgres psql
```

Di dalam `psql`, jalankan (ganti password kuat milik Anda sendiri):

```sql
ALTER USER postgres WITH PASSWORD 'GANTI_PASSWORD_POSTGRES_ADMIN_KUAT';

CREATE ROLE sipjaki_app WITH LOGIN PASSWORD 'GANTI_PASSWORD_SIPJAKI_APP_KUAT' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;

CREATE DATABASE sipjaki OWNER postgres;
\c sipjaki
CREATE EXTENSION IF NOT EXISTS pgcrypto;
\q
```

---

## 4. Clone Repository & Konfigurasi `.env`

```bash
mkdir -p /var/www
cd /var/www
git clone https://github.com/Cyberstarszs/sibijak.git sipjaki
cd /var/www/sipjaki
npm ci
```

Buat direktori penyimpanan unggahan berkas (sesuai `UPLOAD_STORAGE_DIR`):

```bash
mkdir -p /var/www/sipjaki-uploads
chown -R root:root /var/www/sipjaki-uploads
```

Generate kunci rahasia acak (`openssl rand`):

```bash
# SESSION_SECRET (>= 32 karakter)
openssl rand -base64 48

# ENCRYPTION_KEY_HEX (tepat 64 karakter hex = 32 byte)
openssl rand -hex 32

# BLIND_INDEX_KEY_HEX (tepat 64 karakter hex = 32 byte)
openssl rand -hex 32

# CRON_SECRET (>= 16 karakter)
openssl rand -hex 24
```

Salin `.env.example` ke `.env` dan isi seluruh nilai produksi:

```bash
cp .env.example .env
nano .env
```

Pastikan variabel berikut terisi valid (memenuhi validasi `src/lib/env.ts` untuk `NODE_ENV=production`):

```env
NODE_ENV=production
DATABASE_URL=postgresql://sipjaki_app:GANTI_PASSWORD_SIPJAKI_APP_KUAT@localhost:5432/sipjaki
DATABASE_ADMIN_URL=postgresql://postgres:GANTI_PASSWORD_POSTGRES_ADMIN_KUAT@localhost:5432/sipjaki

SESSION_SECRET=<hasil_openssl_rand_base64_48>
ENCRYPTION_KEY_HEX=<hasil_openssl_rand_hex_32>
BLIND_INDEX_KEY_HEX=<hasil_openssl_rand_hex_32>
CRON_SECRET=<hasil_openssl_rand_hex_24>

UPLOAD_STORAGE_DIR=/var/www/sipjaki-uploads
APP_REGION_PROVINCE=Jawa Timur
APP_REGION_KABUPATEN=Kabupaten Pamekasan
APP_TIMEZONE=Asia/Jakarta

CAPTCHA_BYPASS_DEV=false
TRUST_PROXY=true
APP_BASE_URL=https://domain-anda.go.id

# SMTP eksternal (untuk OTP/verifikasi/lupa sandi)
SMTP_HOST=smtp.provider-anda.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=email@domain-anda.go.id
SMTP_PASS=password_smtp_anda
SMTP_FROM="SIBIJAK Pamekasan <no-reply@domain-anda.go.id>"
```

> **Catatan penting validasi `.env` di produksi (`src/lib/env.ts`)**:
> Jika `NODE_ENV=production`, aplikasi akan menolak jalan (`throw Error`) apabila:
> - `DATABASE_URL` atau `DATABASE_ADMIN_URL` kosong,
> - `SESSION_SECRET` kurang dari 32 karakter atau masih diawali `ganti_dengan_`,
> - `ENCRYPTION_KEY_HEX` atau `BLIND_INDEX_KEY_HEX` panjangnya bukan tepat 64 karakter hex,
> - `CRON_SECRET` kurang dari 16 karakter atau masih diawali `ganti_dengan_`.
> Pastikan juga tidak ada karakter spesial URL (seperti `@`, `#`, `:`, `/`) yang tidak di-encode pada password di connection string, atau gunakan karakter alfanumerik aman untuk password PostgreSQL.

---

## 5. Migrasi Database, Seed Awal, dan Build Produksi

> **PENTING**: Skrip `npm run db:migrate` dan `npm run db:seed` memakai `tsx`, yang **tidak otomatis memuat `.env`**. Selalu load `.env` ke shell terlebih dahulu dengan `set -a && source .env && set +a`!

```bash
cd /var/www/sipjaki

# 1. Jalankan migrasi SQL dengan .env termuat
set -a && source .env && set +a && npm run db:migrate

# 2. (Hanya saat deploy pertama kali) Seed akun admin & data awal
set -a && source .env && set +a && npm run db:seed

# 3. Build aplikasi Next.js
npm run build
```

---

## 6. Menjalankan Aplikasi dengan PM2

Jalankan aplikasi di port `3000` dengan `NODE_ENV=production` dan muat `.env`:

```bash
cd /var/www/sipjaki
set -a && source .env && set +a && pm2 start npm --name "sipjaki" -- start
pm2 save
pm2 startup
```

Verifikasi aplikasi dan koneksi database lokal:

```bash
curl -s http://127.0.0.1:3000/api/health
# Output normal: {"data":{"status":"ok","timezone":"Asia/Jakarta"}}
```

---

## 7. Konfigurasi Nginx Reverse Proxy & HTTPS (Certbot)

Buat konfigurasi Nginx `/etc/nginx/sites-available/sipjaki`:

```nginx
server {
    listen 80;
    server_name domain-anda.go.id;

    # Batas unggah berkas API adalah 10 MB; beri ruang 20M untuk overhead multipart
    client_max_body_size 20M;

    # Streaming video publik (dukung Range request & cache)
    location /videos/ {
        alias /var/www/sipjaki/public/videos/;
        add_header Accept-Ranges bytes;
        expires 7d;
        add_header Cache-Control "public, no-transform";
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

Aktifkan konfigurasi dan pasang SSL Let's Encrypt:

```bash
ln -s /etc/nginx/sites-available/sipjaki /etc/nginx/sites-enabled/sipjaki
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

certbot --nginx -d domain-anda.go.id
```

---

## 8. Setup Cron Tenggat Waktu (`POST /api/cron/deadlines`)

Endpoint `/api/cron/deadlines` membutuhkan method `POST` dengan header `x-cron-secret` sesuai nilai `CRON_SECRET` di `.env`.

Tambahkan ke `crontab -e` (misalnya jalan setiap hari pukul 01:00 WIB):

```cron
0 1 * * * curl -fsS -X POST -H "x-cron-secret: ISI_CRON_SECRET_ANDA" https://domain-anda.go.id/api/cron/deadlines >/dev/null 2>&1
```

---

## 9. Prosedur Update Rutin (`git pull` -> Migrasi -> Build -> Restart PM2)

Setiap kali ada pembaruan kode dari GitHub, jalankan urutan ini agar tidak terkena error env/migrasi/cache:

```bash
cd /var/www/sipjaki

# 1. Tarik perubahan terbaru
git pull origin main

# 2. (Jika ada perubahan package.json) Install dependencies
npm ci

# 3. Jalankan migrasi DB dengan .env termuat
set -a && source .env && set +a && npm run db:migrate

# 4. Build ulang Next.js (hapus cache .next hanya jika sebelumnya build pernah terhenti/di-Ctrl+C)
npm run build

# 5. Restart PM2 sambil memuat ulang environment variables terbaru
set -a && source .env && set +a && pm2 restart sipjaki --update-env

# 6. Pastikan status & log bersih
pm2 status
pm2 logs sipjaki --lines 30 --nostream
```

---

## 10. Checklist Troubleshooting Cepat

| Gejala | Penyebab Umum | Solusi Cepat |
| --- | --- | --- |
| `db:migrate` error `client password must be a string` | `tsx` tidak membaca `.env`, sehingga jatuh ke fallback `postgresql://postgres@localhost:5432/sipjaki` tanpa password (`src/lib/env.ts`) | Jalankan `set -a && source .env && set +a && npm run db:migrate` |
| Login / API mengembalikan `500` `"Terjadi kesalahan internal server"` | Exception server di `toErrorResponse` (`src/lib/errors.ts`), biasanya env `.env` belum tervalidasi / PM2 memakai env lama / gagal koneksi PostgreSQL | Cek `pm2 logs sipjaki --lines 50 --nostream`, pastikan `.env` valid, lalu `set -a && source .env && set +a && pm2 restart sipjaki --update-env` |
| `npm run build` terbunuh (`Killed` / OOM) di VPS 2 GB RAM | RAM habis saat kompilasi Next.js | Pastikan swap 2 GB aktif (`free -h`) dan hapus `.next` yang korup (`rm -rf .next`) sebelum build ulang |
| Upload file besar ditolak `413 Request Entity Too Large` | Default Nginx membatasi body request 1 MB | Pastikan `client_max_body_size 20M;` ada di blok `server` Nginx dan reload Nginx |
