import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { httpUrlSchema, rejectReasonSchema, uuidSchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const items = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query(
        `SELECT pp.*, f.nama_asli AS file_nama
         FROM perencanaan_pelatihan pp
         LEFT JOIN file f ON f.id = pp.file_id AND f.deleted_at IS NULL
         WHERE pp.deleted_at IS NULL
         ORDER BY pp.tahun DESC`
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
      await client.query("SELECT pg_advisory_xact_lock(hashtext('perencanaan_pelatihan:' || $1))", [
        String(body.tahun),
      ]);
      const dup = await client.query<{ id: string }>(
        "SELECT id FROM perencanaan_pelatihan WHERE tahun = $1 AND deleted_at IS NULL LIMIT 1",
        [body.tahun]
      );
      if (dup.rowCount && dup.rowCount > 0) {
        throw new ConflictError(`Perencanaan pelatihan untuk tahun ${body.tahun} sudah terdaftar`);
      }

      if (body.file_id) {
        const fCheck = await client.query<{ id: string }>(
          "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
          [body.file_id]
        );
        if (fCheck.rowCount === 0) throw new NotFoundError("Berkas perencanaan tidak ditemukan");
      }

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

const verifyOrEditSchema = z.object({
  id: uuidSchema,
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK", "BATAL_VERIFIKASI"]).optional(),
  alasan: z.string().optional(),
  target: z.coerce.number().int().min(0).optional(),
  tautan_dokumen: httpUrlSchema.optional().nullable(),
  file_id: uuidSchema.optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = verifyOrEditSchema.parse(await parseJson(req));
  if (body.keputusan === "DITOLAK") rejectReasonSchema.parse(body.alasan ?? "");
  const petugasId = getPetugasIdFromReq(req, body);

  const res = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const cur = await client.query<{ id: string; status_verifikasi: string }>(
        "SELECT id, status_verifikasi FROM perencanaan_pelatihan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [body.id]
      );
      if (cur.rowCount === 0) throw new NotFoundError("Perencanaan pelatihan tidak ditemukan");

      if (body.keputusan) {
        const currentStatus = cur.rows[0].status_verifikasi;
        if (body.keputusan === "BATAL_VERIFIKASI") {
          if (currentStatus !== "TERVERIFIKASI") {
            throw new ValidationError("Hanya perencanaan TERVERIFIKASI yang dapat dibatalkan verifikasinya");
          }
        } else if (currentStatus === "TERVERIFIKASI") {
          throw new ConflictError(
            "Perencanaan sudah TERVERIFIKASI; gunakan BATAL_VERIFIKASI terlebih dahulu"
          );
        }
        const nextStatus =
          body.keputusan === "BATAL_VERIFIKASI" ? "DRAFT" : body.keputusan;
        await client.query(
          `UPDATE perencanaan_pelatihan
           SET status_verifikasi = $1, alasan_tolak = $2, updated_at = NOW(), updated_by = $3, version = version + 1
           WHERE id = $4`,
          [
            nextStatus,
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
        return { id: body.id, status_verifikasi: nextStatus };
      }

      if (cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
        throw new ConflictError("INV-13: Target perencanaan TERVERIFIKASI tidak dapat diubah");
      }
      if (body.file_id) {
        const fCheck = await client.query<{ id: string }>(
          "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
          [body.file_id]
        );
        if (fCheck.rowCount === 0) throw new NotFoundError("Berkas perencanaan tidak ditemukan");
      }

      await client.query(
        `UPDATE perencanaan_pelatihan
         SET target = COALESCE($1, target),
             tautan_dokumen = CASE WHEN $2::boolean THEN $3 ELSE tautan_dokumen END,
             file_id = CASE WHEN $4::boolean THEN $5::uuid ELSE file_id END,
             status_verifikasi = 'DRAFT',
             alasan_tolak = NULL,
             updated_at = NOW(),
             updated_by = $6,
             version = version + 1
         WHERE id = $7`,
        [
          body.target ?? null,
          body.tautan_dokumen !== undefined,
          body.tautan_dokumen ?? null,
          body.file_id !== undefined,
          body.file_id ?? null,
          session.userId,
          body.id,
        ]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "UPDATE_PERENCANAAN_PELATIHAN",
        entitas: "perencanaan_pelatihan",
        entitasId: body.id,
        nilaiBaru: { target: body.target },
        ip,
      });
      return { id: body.id, status_verifikasi: "DRAFT" };
    }
  );
  return ok(res);
});

export const DELETE = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const id = uuidSchema.parse(url.searchParams.get("id"));
  const petugasId = getPetugasIdFromReq(req);

  const res = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const cur = await client.query<{ id: string; status_verifikasi: string }>(
        "SELECT id, status_verifikasi FROM perencanaan_pelatihan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id]
      );
      if (cur.rowCount === 0) throw new NotFoundError("Perencanaan pelatihan tidak ditemukan");
      if (cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
        throw new ConflictError("INV-13: Target perencanaan TERVERIFIKASI tidak dapat dihapus");
      }
      await client.query(
        "UPDATE perencanaan_pelatihan SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1 WHERE id = $2",
        [session.userId, id]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "SOFT_DELETE_PERENCANAAN_PELATIHAN",
        entitas: "perencanaan_pelatihan",
        entitasId: id,
        ip,
      });
      return { id, deleted: true };
    }
  );
  return ok(res);
});
