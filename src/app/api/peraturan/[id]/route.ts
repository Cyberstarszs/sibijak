import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { httpUrlSchema, uuidSchema } from "@/lib/validation";

const patchSchema = z.object({
  kategori: z.string().trim().min(1).optional(),
  judul: z.string().trim().min(3).optional(),
  nomor: z.string().trim().min(1).optional(),
  tahun: z.coerce.number().int().min(1945).max(2100).optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
  tautan_eksternal: httpUrlSchema.optional().nullable(),
  file_id: uuidSchema.optional().nullable(),
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query("SELECT id FROM peraturan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [params.id]);
        if (cur.rowCount === 0) throw new NotFoundError("Peraturan tidak ditemukan");
        if (body.file_id) {
          const fCheck = await client.query<{ id: string }>(
            "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
            [body.file_id]
          );
          if (fCheck.rowCount === 0) throw new NotFoundError("Berkas peraturan tidak ditemukan");
        }
        await client.query(
          `UPDATE peraturan
           SET judul = COALESCE($1, judul),
               nomor = COALESCE($2, nomor),
               tahun = COALESCE($3, tahun),
               status = COALESCE($4, status),
               tautan_eksternal = CASE WHEN $5::boolean THEN $6 ELSE tautan_eksternal END,
               file_id = CASE WHEN $7::boolean THEN $8 ELSE file_id END,
               kategori = COALESCE($11, kategori),
               updated_at = NOW(),
               updated_by = $9,
               version = version + 1
           WHERE id = $10`,
          [
            body.judul ?? null,
            body.nomor ?? null,
            body.tahun ?? null,
            body.status ?? null,
            body.tautan_eksternal !== undefined,
            body.tautan_eksternal ?? null,
            body.file_id !== undefined,
            body.file_id ?? null,
            session.userId,
            params.id,
            body.kategori ?? null,
          ]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_PERATURAN",
          entitas: "peraturan",
          entitasId: params.id,
          nilaiBaru: body,
          ip,
        });
        return { id: params.id };
      }
    );
    return ok(res);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const del = await client.query<{ id: string }>(
          "UPDATE peraturan SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1, version = version + 1 WHERE id = $2 AND deleted_at IS NULL RETURNING id",
          [session.userId, params.id]
        );
        if (del.rowCount === 0) throw new NotFoundError("Peraturan tidak ditemukan");
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_PERATURAN",
          entitas: "peraturan",
          entitasId: params.id,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
