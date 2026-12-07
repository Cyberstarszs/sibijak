import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const session = await requireAdmin(req);
    const id = uuidSchema.parse(params.id);
    const data = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const ren = await client.query(
          "SELECT * FROM rencana WHERE id = $1 AND deleted_at IS NULL",
          [id]
        );
        if (ren.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");

        const objekList = await client.query(
          `SELECT ro.id, ro.jadwal_mulai, ro.jadwal_selesai,
                  o.id AS objek_id, o.nama, o.tipe, o.lokasi, o.koordinat, o.dalam_kewenangan,
                  EXISTS (
                    SELECT 1
                    FROM pemohon pem
                    JOIN users u ON u.id = pem.user_id AND u.deleted_at IS NULL AND u.status_akun = 'AKTIF'
                    LEFT JOIN paket_pekerjaan pk ON pk.objek_id = o.id AND pk.deleted_at IS NULL
                    WHERE pem.deleted_at IS NULL
                      AND pem.id IN (o.pemohon_id, pk.pengguna_jasa_pemohon_id, pk.penyedia_pemohon_id)
                  ) AS has_portal_akun,
                  EXISTS (
                    SELECT 1 FROM pemohon pem
                    JOIN users u ON u.id = pem.user_id AND u.deleted_at IS NULL AND u.status_akun = 'AKTIF'
                    WHERE pem.id = o.pemohon_id AND pem.deleted_at IS NULL
                  ) AS has_portal_pemilik,
                  EXISTS (
                    SELECT 1 FROM paket_pekerjaan pk
                    JOIN pemohon pem ON pem.id = COALESCE(pk.pengguna_jasa_pemohon_id, o.pemohon_id) AND pem.deleted_at IS NULL
                    JOIN users u ON u.id = pem.user_id AND u.deleted_at IS NULL AND u.status_akun = 'AKTIF'
                    WHERE pk.objek_id = o.id AND pk.deleted_at IS NULL
                  ) AS has_portal_ppk,
                  EXISTS (
                    SELECT 1 FROM paket_pekerjaan pk
                    JOIN pemohon pem ON pem.id = pk.penyedia_pemohon_id AND pem.deleted_at IS NULL
                    JOIN users u ON u.id = pem.user_id AND u.deleted_at IS NULL AND u.status_akun = 'AKTIF'
                    WHERE pk.objek_id = o.id AND pk.deleted_at IS NULL
                  ) AS has_portal_penyedia
           FROM rencana_objek ro
           JOIN objek o ON o.id = ro.objek_id AND o.deleted_at IS NULL
           WHERE ro.rencana_id = $1 AND ro.deleted_at IS NULL`,
          [id]
        );

        const penugasan = await client.query(
          `SELECT pg.id, pg.no_sk, pg.tanggal_sk, pt.id AS petugas_id, pt.nama, pt.nip, pt.jabatan, pt.peran
           FROM penugasan pg
           JOIN petugas pt ON pt.id = pg.petugas_id AND pt.deleted_at IS NULL
           WHERE pg.rencana_id = $1 AND pg.deleted_at IS NULL`,
          [id]
        );

        return {
          rencana: ren.rows[0],
          objek: objekList.rows,
          penugasan: penugasan.rows,
        };
      }
    );
    return ok(data);
  }
);

const patchSchema = z.object({
  judul: z.string().trim().min(3).optional(),
  anggaran_pagu: z.coerce.number().min(0).optional(),
  anggaran_realisasi: z.coerce.number().min(0).optional(),
  sumber_dana_id: z.string().uuid().optional().nullable(),
  catatan_target: z.string().optional().nullable(),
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
        const cur = await client.query<{ id: string; status: string }>(
          "SELECT id, status FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");
        if (cur.rows[0].status === "SELESAI") {
          throw new ConflictError("Rencana berstatus SELESAI tidak dapat diubah");
        }

        const clearSumberDana = body.sumber_dana_id === null;
        const clearCatatan = body.catatan_target === null;

        await client.query(
          `UPDATE rencana
           SET judul = COALESCE($1, judul),
               anggaran_pagu = COALESCE($2, anggaran_pagu),
               anggaran_realisasi = COALESCE($3, anggaran_realisasi),
               sumber_dana_id = CASE WHEN $8 THEN NULL ELSE COALESCE($4, sumber_dana_id) END,
               catatan_target = CASE WHEN $9 THEN NULL ELSE COALESCE($5, catatan_target) END,
               updated_at = NOW(),
               updated_by = $6,
               version = version + 1
           WHERE id = $7`,
          [
            body.judul ?? null,
            body.anggaran_pagu ?? null,
            body.anggaran_realisasi ?? null,
            body.sumber_dana_id ?? null,
            body.catatan_target ?? null,
            session.userId,
            params.id,
            clearSumberDana,
            clearCatatan,
          ]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_RENCANA",
          entitas: "rencana",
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
        const cur = await client.query<{ status: string }>(
          "SELECT status FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");
        if (cur.rows[0].status !== "DRAFT") {
          throw new ConflictError("Hanya rencana berstatus DRAFT yang dapat dihapus");
        }
        await client.query(
          "UPDATE rencana_objek SET deleted_at = NOW() WHERE rencana_id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        await client.query(
          "UPDATE penugasan SET deleted_at = NOW(), updated_by = $1 WHERE rencana_id = $2 AND deleted_at IS NULL",
          [session.userId, params.id]
        );
        await client.query(
          "UPDATE rencana SET deleted_at = NOW(), updated_by = $1 WHERE id = $2",
          [session.userId, params.id]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_RENCANA",
          entitas: "rencana",
          entitasId: params.id,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
