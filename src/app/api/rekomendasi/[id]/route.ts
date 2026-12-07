import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { toWibDateString, wibEndOfDay } from "@/lib/deadline";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

const patchSchema = z.object({
  aksi: z.enum(["EDIT", "SAMPAIKAN", "SELESAI", "PERPANJANG_TENGGAT"]),
  uraian: z.string().trim().min(10).optional(),
  tindakan: z.string().trim().min(10).optional(),
  tenggat: z.string().date("Format tenggat harus YYYY-MM-DD yang valid").optional(),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const updated = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const curRes = await client.query<{
          id: string;
          objek_id: string;
          status: string;
          uraian: string;
          tindakan: string;
          tenggat: Date;
        }>(
          `SELECT id, objek_id, status, uraian, tindakan, tenggat
           FROM rekomendasi
           WHERE id = $1 AND deleted_at IS NULL
           FOR UPDATE`,
          [params.id]
        );
        if (curRes.rowCount === 0) {
          throw new NotFoundError("Rekomendasi tidak ditemukan");
        }
        const cur = curRes.rows[0];
        let nextStatus = cur.status;
        const nextUraian = body.uraian ?? cur.uraian;
        const nextTindakan = body.tindakan ?? cur.tindakan;
        const nextTenggat = body.tenggat ? wibEndOfDay(body.tenggat) : cur.tenggat;

        if (body.aksi === "EDIT") {
          if (cur.status === "SELESAI") {
            throw new ConflictError("Rekomendasi yang sudah SELESAI tidak dapat diubah");
          }
        } else if (body.aksi === "SAMPAIKAN") {
          if (cur.status !== "DRAFT") {
            throw new ValidationError("Hanya rekomendasi berstatus DRAFT yang dapat disampaikan");
          }
          nextStatus = "MENUNGGU_TINDAK_LANJUT";
        } else if (body.aksi === "PERPANJANG_TENGGAT") {
          if (!body.tenggat) {
            throw new ValidationError("Tanggal tenggat baru wajib diisi");
          }
          if (cur.status === "SELESAI") {
            throw new ValidationError("Rekomendasi yang sudah SELESAI tidak dapat diperpanjang");
          }
          if (body.tenggat < toWibDateString(new Date())) {
            throw new ValidationError("Tanggal tenggat perpanjangan tidak boleh di masa lalu");
          }
          nextStatus = cur.status === "DRAFT" ? "DRAFT" : "MENUNGGU_TINDAK_LANJUT";
        } else if (body.aksi === "SELESAI") {
          if (!["MENUNGGU_TINDAK_LANJUT", "LEWAT_TENGGAT"].includes(cur.status)) {
            throw new ValidationError("Hanya rekomendasi aktif yang dapat diselesaikan");
          }
          const verifiedTl = await client.query<{ cnt: number }>(
            `SELECT COUNT(*)::int AS cnt
             FROM tindak_lanjut
             WHERE rekomendasi_id = $1 AND deleted_at IS NULL AND status_verifikasi = 'TERVERIFIKASI'`,
            [params.id]
          );
          if ((verifiedTl.rows[0]?.cnt ?? 0) === 0) {
            throw new ValidationError(
              "Belum ada bukti tindak lanjut yang TERVERIFIKASI untuk menyelesaikan rekomendasi ini"
            );
          }
          nextStatus = "SELESAI";
        }

        await client.query(
          `UPDATE rekomendasi
           SET uraian = $1,
               tindakan = $2,
               tenggat = $3,
               status = $4,
               updated_at = NOW(),
               updated_by = $5,
               version = version + 1
           WHERE id = $6`,
          [nextUraian, nextTindakan, nextTenggat, nextStatus, session.userId, params.id]
        );

        if (body.aksi === "EDIT") {
          if (cur.status === "SELESAI") {
            throw new ConflictError("Rekomendasi yang sudah SELESAI tidak dapat diubah");
          }
        } else if (body.aksi === "SAMPAIKAN") {
          const targets = await client.query<{ user_id: string }>(
            `SELECT DISTINCT u.id AS user_id
             FROM objek o
             LEFT JOIN paket_pekerjaan pk ON pk.objek_id = o.id AND pk.deleted_at IS NULL
             JOIN pemohon pem ON pem.id IN (o.pemohon_id, pk.pengguna_jasa_pemohon_id, pk.penyedia_pemohon_id) AND pem.deleted_at IS NULL
             JOIN users u ON u.id = pem.user_id AND u.deleted_at IS NULL AND u.status_akun = 'AKTIF'
             WHERE o.id = $1 AND o.deleted_at IS NULL`,
            [cur.objek_id]
          );
          const objInfo = await client.query<{ nama: string }>(
            "SELECT nama FROM objek WHERE id = $1",
            [cur.objek_id]
          );
          const objNama = objInfo.rows[0]?.nama ?? "Objek Pengawasan";
          const tenggatStr = toWibDateString(nextTenggat);
          for (const t of targets.rows) {
            await client.query(
              `INSERT INTO notifikasi (user_id, jenis, judul, isi, tautan)
               VALUES ($1, 'REKOMENDASI_BARU', $2, $3, '/portal/tindak-lanjut')`,
              [
                t.user_id,
                "Rekomendasi Perbaikan Simak Baru",
                `${objNama}: ${nextTindakan.slice(0, 140)} (tenggat ${tenggatStr})`,
              ]
            );
          }
        }

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: `REKOMENDASI_${body.aksi}`,
          entitas: "rekomendasi",
          entitasId: params.id,
          nilaiLama: { status: cur.status },
          nilaiBaru: { status: nextStatus, tenggat: nextTenggat },
          ip,
        });

        return { id: params.id, status: nextStatus };
      }
    );

    return ok(updated);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const petugasId = getPetugasIdFromReq(req);

    const deleted = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const curRes = await client.query<{ status: string }>(
          "SELECT status FROM rekomendasi WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (curRes.rowCount === 0) {
          throw new NotFoundError("Rekomendasi tidak ditemukan");
        }
        if (curRes.rows[0].status === "SELESAI") {
          throw new ValidationError("Rekomendasi berstatus SELESAI tidak dapat dihapus");
        }

        await client.query(
          "UPDATE tindak_lanjut SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1 WHERE rekomendasi_id = $2 AND deleted_at IS NULL",
          [session.userId, params.id]
        );
        await client.query(
          "UPDATE rekomendasi SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1 WHERE id = $2",
          [session.userId, params.id]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "DELETE_REKOMENDASI",
          entitas: "rekomendasi",
          entitasId: params.id,
          ip,
        });
        return { deleted: true };
      }
    );

    return ok(deleted);
  }
);
