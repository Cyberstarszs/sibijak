import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { assertFilesOwnedByUser, uuidSchema } from "@/lib/validation";

const submitTlSchema = z.object({
  uraian: z.string().trim().min(10, "Uraian tindak lanjut minimal 10 karakter"),
  file_id: uuidSchema.optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    const body = submitTlSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const created = await withTx(
      {
        role: session.role,
        userId: session.userId,
        pemohonId: session.pemohonId,
      },
      async (client) => {
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [params.id]);
        const rekRes = await client.query<{ id: string; status: string }>(
          "SELECT id, status FROM rekomendasi WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (rekRes.rowCount === 0) {
          throw new NotFoundError("Rekomendasi tidak ditemukan atau akses ditolak");
        }
        const rek = rekRes.rows[0];
        if (!["MENUNGGU_TINDAK_LANJUT", "LEWAT_TENGGAT"].includes(rek.status)) {
          throw new ValidationError(
            "Bukti tindak lanjut hanya dapat dikirim untuk rekomendasi berstatus Menunggu Tindak Lanjut / Lewat Tenggat"
          );
        }

        const pendingRes = await client.query<{ id: string }>(
          `SELECT id FROM tindak_lanjut
           WHERE rekomendasi_id = $1 AND deleted_at IS NULL AND status_verifikasi = 'MENUNGGU_VERIFIKASI'
           LIMIT 1`,
          [params.id]
        );
        if ((pendingRes.rowCount ?? 0) > 0) {
          throw new ConflictError("Masih ada bukti tindak lanjut yang menunggu verifikasi admin");
        }

        if (session.role === "PUBLIK" && body.file_id) {
          await assertFilesOwnedByUser(client, [body.file_id], session.userId);
        }
        if (session.role === "PUBLIK" && !session.pemohonId) {
          throw new ForbiddenError("Akun belum memiliki profil pemohon terkait");
        }

        const verRes = await client.query<{ next_ver: number }>(
          `SELECT COALESCE(MAX(versi), 0)::int + 1 AS next_ver
           FROM tindak_lanjut
           WHERE rekomendasi_id = $1`,
          [params.id]
        );
        const versi = verRes.rows[0]?.next_ver ?? 1;
        const statusVer =
          session.role === "ADMIN_DINAS" ? "TERVERIFIKASI" : "MENUNGGU_VERIFIKASI";

        const ins = await client.query<{ id: string }>(
          `INSERT INTO tindak_lanjut (
             rekomendasi_id, versi, uraian, file_id, status_verifikasi, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id`,
          [
            params.id,
            versi,
            body.uraian,
            body.file_id ?? null,
            statusVer,
            session.userId,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: session.role,
          userId: session.userId,
          petugasId,
          aksi: "SUBMIT_TINDAK_LANJUT",
          entitas: "tindak_lanjut",
          entitasId: ins.rows[0].id,
          nilaiBaru: {
            rekomendasi_id: params.id,
            versi,
            status_verifikasi: statusVer,
          },
          ip,
        });

        return { id: ins.rows[0].id, versi, status_verifikasi: statusVer };
      }
    );

    return ok(created, 201);
  }
);
