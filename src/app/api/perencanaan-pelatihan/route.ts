import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { httpUrlSchema, rejectReasonSchema, uuidSchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const items = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query(
        "SELECT * FROM perencanaan_pelatihan WHERE deleted_at IS NULL ORDER BY tahun DESC"
      );
      return res.rows;
    }
  );
  return ok({ items });
});

const schema = z.object({
  tahun: z.coerce.number().int().min(2000).max(2100),
  target: z.coerce.number().int().min(0),
  tautan_dokumen: httpUrlSchema.optional().nullable(),
  file_id: uuidSchema.optional().nullable(),
  verifikasi_langsung: z.boolean().default(false),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = schema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);
  const status = body.verifikasi_langsung ? "TERVERIFIKASI" : "DRAFT";

  const saved = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO perencanaan_pelatihan (
           tahun, target, tautan_dokumen, file_id, status_verifikasi, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          body.tahun,
          body.target,
          body.tautan_dokumen ?? null,
          body.file_id ?? null,
          status,
          session.userId,
        ]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "CREATE_PERENCANAAN_PELATIHAN",
        entitas: "perencanaan_pelatihan",
        entitasId: res.rows[0].id,
        nilaiBaru: { tahun: body.tahun, target: body.target, status },
        ip,
      });
      return { id: res.rows[0].id, status_verifikasi: status };
    }
  );
  return ok(saved, 201);
});

const verifySchema = z.object({
  id: uuidSchema,
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK"]),
  alasan: z.string().optional(),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = verifySchema.parse(await parseJson(req));
  if (body.keputusan === "DITOLAK") rejectReasonSchema.parse(body.alasan ?? "");
  const petugasId = getPetugasIdFromReq(req, body);

  const res = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const cur = await client.query(
        "SELECT id FROM perencanaan_pelatihan WHERE id = $1 AND deleted_at IS NULL",
        [body.id]
      );
      if (cur.rowCount === 0) throw new NotFoundError("Perencanaan pelatihan tidak ditemukan");
      await client.query(
        `UPDATE perencanaan_pelatihan
         SET status_verifikasi = $1, alasan_tolak = $2, updated_at = NOW(), updated_by = $3, version = version + 1
         WHERE id = $4`,
        [
          body.keputusan,
          body.keputusan === "DITOLAK" ? body.alasan!.trim() : null,
          session.userId,
          body.id,
        ]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: `VERIFIKASI_PERENCANAAN_PELATIHAN_${body.keputusan}`,
        entitas: "perencanaan_pelatihan",
        entitasId: body.id,
        ip,
      });
      return { id: body.id, status_verifikasi: body.keputusan };
    }
  );
  return ok(res);
});
