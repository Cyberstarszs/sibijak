import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";

const patchSchema = z.object({
  nama: z.string().trim().min(2).optional(),
  jenis_kelamin: z.enum(["L", "P"]).optional(),
  jabatan_kerja: z.string().trim().min(2).optional(),
  pendidikan: z.string().trim().optional().nullable(),
  telepon: z.string().trim().optional().nullable(),
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);
    const isAdmin = session.role === "ADMIN_DINAS";

    const res = await withTx(
      { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
      async (client) => {
        const cur = await client.query<{ id: string; status_verifikasi: string }>(
          "SELECT id, status_verifikasi FROM pemohon_sdm WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Data SDM tidak ditemukan");
        if (!isAdmin && cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
          throw new ForbiddenError(
            "INV-02: Data SDM yang sudah terverifikasi terkunci dan hanya dapat diubah oleh Admin Dinas"
          );
        }

        const nextStatus = isAdmin ? "TERVERIFIKASI" : "MENUNGGU_VERIFIKASI";
        await client.query(
          `UPDATE pemohon_sdm
           SET nama = COALESCE($1, nama),
               jenis_kelamin = COALESCE($2, jenis_kelamin),
               jabatan_kerja = COALESCE($3, jabatan_kerja),
               pendidikan = COALESCE($4, pendidikan),
               telepon = COALESCE($5, telepon),
               status_verifikasi = $6,
               alasan_tolak = NULL,
               diverifikasi_oleh_petugas_id = CASE WHEN $7 THEN COALESCE($8, diverifikasi_oleh_petugas_id) ELSE diverifikasi_oleh_petugas_id END,
               diverifikasi_at = CASE WHEN $7 THEN COALESCE(diverifikasi_at, NOW()) ELSE diverifikasi_at END,
               updated_at = NOW(),
               updated_by = $9,
               version = version + 1
           WHERE id = $10`,
          [
            body.nama ?? null,
            body.jenis_kelamin ?? null,
            body.jabatan_kerja ?? null,
            body.pendidikan ?? null,
            body.telepon ?? null,
            nextStatus,
            isAdmin,
            petugasId,
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: isAdmin ? "ADMIN_DINAS" : "PUBLIK",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_SDM",
          entitas: "pemohon_sdm",
          entitasId: params.id,
          nilaiBaru: { ...body, status_verifikasi: nextStatus },
          ip,
        });

        return { id: params.id, status_verifikasi: nextStatus };
      }
    );

    return ok(res);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    const petugasId = getPetugasIdFromReq(req);
    const isAdmin = session.role === "ADMIN_DINAS";

    const res = await withTx(
      { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
      async (client) => {
        const cur = await client.query<{ id: string; status_verifikasi: string }>(
          "SELECT id, status_verifikasi FROM pemohon_sdm WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Data SDM tidak ditemukan");
        if (!isAdmin && cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
          throw new ForbiddenError(
            "INV-02: Data SDM yang sudah terverifikasi terkunci dan hanya dapat diubah oleh Admin Dinas"
          );
        }
        if (!isAdmin && cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
          throw new ForbiddenError("Data SDM yang sudah terverifikasi hanya dapat dihapus oleh Admin Dinas");
        }

        await client.query(
          "UPDATE pemohon_sdm_sertifikat SET deleted_at = NOW(), updated_by = $1 WHERE sdm_id = $2 AND deleted_at IS NULL",
          [session.userId, params.id]
        );
        await client.query(
          "UPDATE pemohon_sdm SET deleted_at = NOW(), updated_by = $1 WHERE id = $2",
          [session.userId, params.id]
        );

        await writeAuditLog(client, {
          aktorTipe: isAdmin ? "ADMIN_DINAS" : "PUBLIK",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_SDM",
          entitas: "pemohon_sdm",
          entitasId: params.id,
          ip,
        });

        return { id: params.id, deleted: true };
      }
    );

    return ok(res);
  }
);
