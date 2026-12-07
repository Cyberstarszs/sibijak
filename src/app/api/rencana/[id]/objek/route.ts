import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

const schema = z.object({
  objek_id: uuidSchema,
  jadwal_mulai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  jadwal_selesai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = schema.parse(await parseJson(req));
    if (body.jadwal_mulai && body.jadwal_selesai && body.jadwal_selesai < body.jadwal_mulai) {
      throw new ValidationError("Tanggal selesai jadwal harus >= tanggal mulai");
    }
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const ren = await client.query<{ id: string; status: string; jenis_tertib: string }>(
          "SELECT id, status, jenis_tertib FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (ren.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");
        if (ren.rows[0].status === "SELESAI") {
          throw new ConflictError("Rencana berstatus SELESAI tidak dapat diubah");
        }

        const obj = await client.query<{
          tipe: string;
          dalam_kewenangan: boolean;
          status_verifikasi: string;
        }>(
          "SELECT tipe, dalam_kewenangan, status_verifikasi FROM objek WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
          [body.objek_id]
        );
        if (obj.rowCount === 0) throw new NotFoundError("Objek tidak ditemukan");
        const expectedTipe =
          ren.rows[0].jenis_tertib === "USAHA"
            ? "USAHA"
            : ren.rows[0].jenis_tertib === "PENYELENGGARAAN"
              ? "PAKET"
              : "BANGUNAN";
        if (obj.rows[0].tipe !== expectedTipe) {
          throw new ValidationError(
            `Objek bertipe ${obj.rows[0].tipe} tidak sesuai untuk rencana ${ren.rows[0].jenis_tertib} (wajib ${expectedTipe})`
          );
        }
        if (!obj.rows[0].dalam_kewenangan) {
          throw new ValidationError(
            "INV-08: Objek di luar kewenangan tidak dapat ditambahkan ke rencana pengawasan"
          );
        }
        if (obj.rows[0].status_verifikasi !== "TERVERIFIKASI") {
          throw new ValidationError(
            "FR-REN-03: Objek rencana harus berstatus TERVERIFIKASI"
          );
        }

        const ins = await client.query<{ id: string }>(
          `INSERT INTO rencana_objek (rencana_id, objek_id, jadwal_mulai, jadwal_selesai, created_by)
           VALUES ($1, $2, $3::date, $4::date, $5)
           RETURNING id`,
          [
            params.id,
            body.objek_id,
            body.jadwal_mulai ?? null,
            body.jadwal_selesai ?? null,
            session.userId,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "ADD_OBJEK_RENCANA",
          entitas: "rencana_objek",
          entitasId: ins.rows[0].id,
          nilaiBaru: { rencana_id: params.id, objek_id: body.objek_id },
          ip,
        });

        return { id: ins.rows[0].id };
      }
    );
    return ok(res, 201);
  }
);

const patchScheduleSchema = z.object({
  rencana_objek_id: uuidSchema,
  jadwal_mulai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  jadwal_selesai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchScheduleSchema.parse(await parseJson(req));
    if (body.jadwal_mulai && body.jadwal_selesai && body.jadwal_selesai < body.jadwal_mulai) {
      throw new ValidationError("Tanggal selesai jadwal harus >= tanggal mulai");
    }
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const ren = await client.query<{ status: string }>(
          "SELECT status FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (ren.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");
        if (ren.rows[0].status === "SELESAI") {
          throw new ConflictError("Rencana berstatus SELESAI tidak dapat diubah");
        }

        const upd = await client.query<{ id: string }>(
          `UPDATE rencana_objek
           SET jadwal_mulai = $1::date,
               jadwal_selesai = $2::date
           WHERE id = $3 AND rencana_id = $4 AND deleted_at IS NULL
           RETURNING id`,
          [body.jadwal_mulai ?? null, body.jadwal_selesai ?? null, body.rencana_objek_id, params.id]
        );
        if (upd.rowCount === 0) {
          throw new NotFoundError("Objek pada rencana tidak ditemukan");
        }
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_JADWAL_OBJEK_RENCANA",
          entitas: "rencana_objek",
          entitasId: body.rencana_objek_id,
          nilaiBaru: { jadwal_mulai: body.jadwal_mulai ?? null, jadwal_selesai: body.jadwal_selesai ?? null },
          ip,
        });
        return { id: upd.rows[0].id };
      }
    );
    return ok(res);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const url = new URL(req.url);
    const rowId = uuidSchema.parse(url.searchParams.get("rencana_objek_id"));
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const ren = await client.query<{ status: string }>(
          "SELECT status FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (ren.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");
        if (ren.rows[0].status === "SELESAI") {
          throw new ConflictError("Rencana berstatus SELESAI tidak dapat diubah");
        }
        const curRo = await client.query<{ objek_id: string }>(
          "SELECT objek_id FROM rencana_objek WHERE id = $1 AND rencana_id = $2 AND deleted_at IS NULL",
          [rowId, params.id]
        );
        if (curRo.rowCount === 0) throw new NotFoundError("Objek pada rencana tidak ditemukan");
        const usedSimak = await client.query<{ id: string }>(
          "SELECT id FROM permintaan_simak WHERE rencana_id = $1 AND objek_id = $2 AND deleted_at IS NULL LIMIT 1",
          [params.id, curRo.rows[0].objek_id]
        );
        if (usedSimak.rowCount && usedSimak.rowCount > 0) {
          throw new ConflictError("Objek tidak dapat dihapus karena sudah memiliki permintaan Simak pada rencana ini");
        }
        if (ren.rows[0].status === "AKTIF_DISAHKAN") {
          const cntRes = await client.query<{ cnt: number }>(
            "SELECT COUNT(*)::int AS cnt FROM rencana_objek WHERE rencana_id = $1 AND deleted_at IS NULL",
            [params.id]
          );
          if ((cntRes.rows[0]?.cnt ?? 0) <= 1) {
            throw new ConflictError("Rencana yang sudah disahkan harus memiliki minimal 1 objek pengawasan");
          }
        }

        const del = await client.query<{ id: string }>(
          `UPDATE rencana_objek SET deleted_at = NOW()
           WHERE id = $1 AND rencana_id = $2 AND deleted_at IS NULL
           RETURNING id`,
          [rowId, params.id]
        );
        if (del.rowCount === 0) throw new NotFoundError("Objek pada rencana tidak ditemukan");
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "REMOVE_OBJEK_RENCANA",
          entitas: "rencana_objek",
          entitasId: rowId,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
