import { PoolClient } from "pg";
import { ValidationError } from "./errors";

export interface AuditLogInput {
  aktorTipe: "ADMIN_DINAS" | "PUBLIK" | "ANONIM" | "SYSTEM";
  userId?: string | null;
  petugasId?: string | null;
  aksi: string;
  entitas: string;
  entitasId?: string | null;
  nilaiLama?: unknown;
  nilaiBaru?: unknown;
  ip?: string | null;
  allowBootstrapOrEmergency?: boolean;
}

/**
 * Mencatat audit log (append-only) dan menegakkan INV-16:
 * setiap tindakan ADMIN_DINAS wajib mencatat petugas yang bertindak dari modul Personalia,
 * kecuali bootstrap petugas pertama (saat tabel petugas masih kosong) atau pemulihan darurat.
 */
export async function writeAuditLog(
  client: PoolClient,
  input: AuditLogInput
): Promise<void> {
  let resolvedPetugasId = input.petugasId ?? null;

  if (input.aktorTipe === "ADMIN_DINAS") {
    if (!resolvedPetugasId) {
      let allowedException = false;
      if (input.allowBootstrapOrEmergency) {
        if (input.aksi === "EMERGENCY_ADMIN_RESET") {
          allowedException = true;
        } else if (input.entitas === "petugas") {
          const countRes = await client.query<{ cnt: string }>(
            "SELECT COUNT(*)::text AS cnt FROM petugas WHERE deleted_at IS NULL"
          );
          if (Number(countRes.rows[0]?.cnt ?? "0") === 0) {
            allowedException = true;
          }
        }
      }
      if (!allowedException) {
        throw new ValidationError(
          "INV-16: Tindakan admin wajib memilih petugas yang bertindak dari modul Personalia"
        );
      }
    } else {
      const petugasRes = await client.query(
        "SELECT id FROM petugas WHERE id = $1 AND aktif = TRUE AND deleted_at IS NULL",
        [resolvedPetugasId]
      );
      if (petugasRes.rowCount === 0) {
        throw new ValidationError(
          "INV-16: Petugas yang dipilih tidak ditemukan atau tidak aktif"
        );
      }
    }
  } else {
    resolvedPetugasId = null;
  }

  await client.query(
    `INSERT INTO audit_log (
       aktor_tipe, user_id, petugas_id, aksi, entitas, entitas_id,
       nilai_lama, nilai_baru, ip
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      input.aktorTipe,
      input.userId ?? null,
      resolvedPetugasId,
      input.aksi,
      input.entitas,
      input.entitasId ?? null,
      input.nilaiLama !== undefined ? JSON.stringify(input.nilaiLama) : null,
      input.nilaiBaru !== undefined ? JSON.stringify(input.nilaiBaru) : null,
      input.ip ?? null,
    ]
  );
}
