import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

const schema = z.object({
  petugas_ditugaskan_id: uuidSchema,
  no_sk: z.string().trim().min(2),
  tanggal_sk: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  petugas_id: uuidSchema.optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = schema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const ren = await client.query<{ id: string; status: string }>(
          "SELECT id, status FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (ren.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");
        if (ren.rows[0].status === "SELESAI") {
          throw new ConflictError("Rencana berstatus SELESAI tidak dapat diubah");
        }

        const dup = await client.query<{ id: string }>(
          "SELECT id FROM penugasan WHERE rencana_id = $1 AND petugas_id = $2 AND deleted_at IS NULL LIMIT 1",
          [params.id, body.petugas_ditugaskan_id]
        );
        if ((dup.rowCount ?? 0) > 0) {
          throw new ConflictError("Petugas tersebut sudah ditugaskan pada rencana ini");
        }

        const pet = await client.query<{ id: string; aktif: boolean }>(
          "SELECT id, aktif FROM petugas WHERE id = $1 AND deleted_at IS NULL",
          [body.petugas_ditugaskan_id]
        );
        if (pet.rowCount === 0) throw new NotFoundError("Petugas tidak ditemukan");
        if (!pet.rows[0].aktif) {
          throw new ValidationError("Petugas berstatus nonaktif tidak dapat ditugaskan");
        }

        const ins = await client.query<{ id: string }>(
          `INSERT INTO penugasan (rencana_id, petugas_id, no_sk, tanggal_sk, created_by)
           VALUES ($1, $2, $3, $4::date, $5)
           RETURNING id`,
          [
            params.id,
            body.petugas_ditugaskan_id,
            body.no_sk,
            body.tanggal_sk,
            session.userId,
          ]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "ASSIGN_PETUGAS_RENCANA",
          entitas: "penugasan",
          entitasId: ins.rows[0].id,
          nilaiBaru: { rencana_id: params.id, petugas_ditugaskan_id: body.petugas_ditugaskan_id },
          ip,
        });
        return { id: ins.rows[0].id };
      }
    );
    return ok(res, 201);
  }
);

const patchSchema = z.object({
  penugasan_id: uuidSchema,
  no_sk: z.string().trim().min(2),
  tanggal_sk: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const ren = await client.query<{ id: string; status: string }>(
          "SELECT id, status FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (ren.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");
        if (ren.rows[0].status === "SELESAI") {
          throw new ConflictError("Rencana berstatus SELESAI tidak dapat diubah");
        }

        const upd = await client.query<{ id: string }>(
          `UPDATE penugasan
           SET no_sk = $1, tanggal_sk = $2::date, updated_at = NOW(), updated_by = $3
           WHERE id = $4 AND rencana_id = $5 AND deleted_at IS NULL
           RETURNING id`,
          [body.no_sk, body.tanggal_sk, session.userId, body.penugasan_id, params.id]
        );
        if (upd.rowCount === 0) throw new NotFoundError("Penugasan tidak ditemukan");
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_PENUGASAN_RENCANA",
          entitas: "penugasan",
          entitasId: body.penugasan_id,
          nilaiBaru: { no_sk: body.no_sk, tanggal_sk: body.tanggal_sk },
          ip,
        });
        return { id: body.penugasan_id };
      }
    );
    return ok(res);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const url = new URL(req.url);
    const penugasanId = uuidSchema.parse(url.searchParams.get("penugasan_id"));
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const ren = await client.query<{ id: string; status: string }>(
          "SELECT id, status FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (ren.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");
        if (ren.rows[0].status === "SELESAI") {
          throw new ConflictError("Rencana berstatus SELESAI tidak dapat diubah");
        }
        if (ren.rows[0].status === "AKTIF_DISAHKAN") {
          const cntRes = await client.query<{ cnt: number }>(
            "SELECT COUNT(*)::int AS cnt FROM penugasan WHERE rencana_id = $1 AND deleted_at IS NULL",
            [params.id]
          );
          if ((cntRes.rows[0]?.cnt ?? 0) <= 1) {
            throw new ConflictError("Rencana yang sudah disahkan harus memiliki minimal 1 petugas ditugaskan");
          }
        }

        const del = await client.query<{ id: string }>(
          `UPDATE penugasan SET deleted_at = NOW()
           WHERE id = $1 AND rencana_id = $2 AND deleted_at IS NULL
           RETURNING id`,
          [penugasanId, params.id]
        );
        if (del.rowCount === 0) throw new NotFoundError("Penugasan tidak ditemukan");
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "REMOVE_PETUGAS_RENCANA",
          entitas: "penugasan",
          entitasId: penugasanId,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
