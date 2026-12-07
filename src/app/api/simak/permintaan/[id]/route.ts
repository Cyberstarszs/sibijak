import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

const patchSchema = z.object({
  tenggat: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sasaran_peran: z.enum(["PEMILIK", "PPK", "PENYEDIA_BUJK"]).optional(),
  jenis_pengawasan: z.enum(["RUTIN", "INSIDENTAL"]).optional(),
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
        const cur = await client.query<{ id: string; status: string }>(
          "SELECT id, status FROM permintaan_simak WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Permintaan simak tidak ditemukan");
        if (
          ["TERVERIFIKASI", "TIDAK_MENYAMPAIKAN", "LEWAT_TENGGAT_PERBAIKAN"].includes(
            cur.rows[0].status
          )
        ) {
          throw new ConflictError(
            `Permintaan simak berstatus ${cur.rows[0].status} tidak dapat diubah`
          );
        }
        if (body.sasaran_peran || body.jenis_pengawasan) {
          const hasIsian = await client.query<{ id: string }>(
            "SELECT id FROM simak_isian WHERE permintaan_id = $1 AND deleted_at IS NULL LIMIT 1",
            [params.id]
          );
          if ((hasIsian.rowCount ?? 0) > 0) {
            throw new ConflictError(
              "Sasaran peran atau jenis pengawasan tidak dapat diubah setelah isian Simak dibuat"
            );
          }
        }

        await client.query(
          `UPDATE permintaan_simak
           SET tenggat = COALESCE($1::timestamptz, tenggat),
               sasaran_peran = COALESCE($2, sasaran_peran),
               jenis_pengawasan = COALESCE($3, jenis_pengawasan),
               updated_at = NOW(),
               updated_by = $4,
               version = version + 1
           WHERE id = $5`,
          [
            body.tenggat ? `${body.tenggat}T23:59:59+07:00` : null,
            body.sasaran_peran ?? null,
            body.jenis_pengawasan ?? null,
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_PERMINTAAN_SIMAK",
          entitas: "permintaan_simak",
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
        const cur = await client.query<{ id: string }>(
          "SELECT id FROM permintaan_simak WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Permintaan simak tidak ditemukan");

        const locked = await client.query<{ id: string }>(
          `SELECT si.id
           FROM simak_isian si
           LEFT JOIN rekomendasi r ON r.simak_isian_id = si.id AND r.deleted_at IS NULL
           WHERE si.permintaan_id = $1
             AND si.deleted_at IS NULL
             AND (si.status_verifikasi = 'TERVERIFIKASI' OR r.id IS NOT NULL)
           LIMIT 1`,
          [params.id]
        );
        if (locked.rowCount && locked.rowCount > 0) {
          throw new ConflictError(
            "INV-13: Permintaan simak yang sudah terverifikasi atau memiliki rekomendasi tidak dapat dihapus"
          );
        }

        await client.query(
          `UPDATE simak_lampiran
           SET deleted_at = NOW()
           WHERE deleted_at IS NULL
             AND simak_isian_id IN (SELECT id FROM simak_isian WHERE permintaan_id = $1 AND deleted_at IS NULL)`,
          [params.id]
        );
        await client.query(
          "UPDATE simak_isian SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1 WHERE permintaan_id = $2 AND deleted_at IS NULL",
          [session.userId, params.id]
        );
        const del = await client.query<{ id: string }>(
          `UPDATE permintaan_simak
           SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1
           WHERE id = $2 AND deleted_at IS NULL
           RETURNING id`,
          [session.userId, params.id]
        );
        if (del.rowCount === 0) throw new NotFoundError("Permintaan simak tidak ditemukan");

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_PERMINTAAN_SIMAK",
          entitas: "permintaan_simak",
          entitasId: params.id,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
