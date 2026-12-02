import bcrypt from "bcryptjs";
import { getPool, withTx } from "./pool";
import { writeAuditLog } from "@/lib/audit";

/**
 * FR-AUT-06 / 9.6: Prosedur darurat reset akun ADMIN_DINAS tunggal oleh pengelola server.
 * Pemakaian: npx tsx src/db/reset-admin.ts "<email_baru_opsional>" "<password_baru>" "<alasan_berita_acara>"
 */
async function emergencyResetAdmin() {
  const args = process.argv.slice(2);
  const newPassword = args[0];
  const beritaAcara = args[1] ?? "Pemulihan darurat akun admin oleh pengelola server";
  const newEmail = args[2];

  if (!newPassword || newPassword.length < 10) {
    console.error(
      'Penggunaan: npx tsx src/db/reset-admin.ts "<password_baru_min_10_karakter>" "<nomor_berita_acara>" [email_baru]'
    );
    process.exit(1);
  }

  const hash = await bcrypt.hash(newPassword, 10);

  await withTx({ role: "SYSTEM" }, async (client) => {
    const adminRes = await client.query<{ id: string; email: string }>(
      "SELECT id, email FROM users WHERE role = 'ADMIN_DINAS' AND deleted_at IS NULL LIMIT 1"
    );
    if (adminRes.rowCount === 0) {
      throw new Error("Akun ADMIN_DINAS tidak ditemukan");
    }
    const admin = adminRes.rows[0];
    await client.query(
      `UPDATE users
       SET password_hash = $1,
           email = COALESCE($2, email),
           mfa_secret = NULL,
           failed_attempts = 0,
           locked_until = NULL,
           session_version = session_version + 1,
           updated_at = NOW(),
           version = version + 1
       WHERE id = $3`,
      [hash, newEmail ?? null, admin.id]
    );

    await writeAuditLog(client, {
      aktorTipe: "ADMIN_DINAS",
      userId: admin.id,
      aksi: "EMERGENCY_ADMIN_RESET",
      entitas: "users",
      entitasId: admin.id,
      nilaiLama: { email: admin.email },
      nilaiBaru: { email: newEmail ?? admin.email, berita_acara: beritaAcara },
      allowBootstrapOrEmergency: true,
    });

    console.log(`[reset-admin] Berhasil reset akun ADMIN_DINAS (${newEmail ?? admin.email}).`);
  });
}

emergencyResetAdmin()
  .then(async () => {
    await getPool().end();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error(err);
    await getPool().end();
    process.exit(1);
  });
