import bcrypt from "bcryptjs";
import { getPool, withTx } from "./pool";

async function seedAdmin() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@dprkp.pamekasankab.go.id";
  const adminPass = process.env.SEED_ADMIN_PASSWORD ?? "AdminSipjaki#2026!";
  const passwordHash = await bcrypt.hash(adminPass, 10);

  await withTx({ role: "SYSTEM" }, async (client) => {
    const existing = await client.query(
      "SELECT id FROM users WHERE role = 'ADMIN_DINAS' AND deleted_at IS NULL"
    );
    if (existing.rowCount === 0) {
      await client.query(
        `INSERT INTO users (role, email, password_hash, status_akun, email_verified_at)
         VALUES ('ADMIN_DINAS', $1, $2, 'AKTIF', NOW())`,
        [adminEmail, passwordHash]
      );
      console.log(`[seed] Akun ADMIN_DINAS dibuat: ${adminEmail}`);
    } else {
      console.log("[seed] Akun ADMIN_DINAS sudah ada.");
    }

    const petugasExisting = await client.query(
      "SELECT id FROM petugas WHERE deleted_at IS NULL LIMIT 1"
    );
    if (petugasExisting.rowCount === 0) {
      await client.query(
        `INSERT INTO petugas (nama, nip, jabatan, peran, aktif)
         VALUES ('Pengawas Konstruksi Pertama', '199001012015031001', 'Kepala Seksi Perencanaan Pengendalian Perumahan dan Bina Konstruksi', 'Pengawas Utama', TRUE)`
      );
      console.log("[seed] Petugas awal Personalia dibuat.");
    }

    await client.query(
      `INSERT INTO profil_opd (
         tahun, tipe_opd, kategori, bidang, seksi, level_suburusan,
         alamat, telepon, email
       ) VALUES (
         2026,
         'Dinas',
         'Perumahan Rakyat & Kawasan Permukiman',
         'Perumahan Prasarana Sarana Utilitas Umum dan Tata Bangunan',
         'Perencanaan Pengendalian Perumahan dan Bina Konstruksi',
         'Hanya Tusi',
         'Jl. Kabupaten Pamekasan',
         '0324-321000',
         $1
       )
       ON CONFLICT (tahun) WHERE deleted_at IS NULL DO NOTHING`,
      [adminEmail]
    );
  });
}

if (require.main === module) {
  seedAdmin()
    .then(async () => {
      await getPool().end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error(err);
      await getPool().end();
      process.exit(1);
    });
}
