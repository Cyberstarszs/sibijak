import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { rejectReasonSchema } from "@/lib/validation";

const verifySchema = z.object({
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK", "BATAL_VERIFIKASI"]),
  alasan: z.string().optional(),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = verifySchema.parse(await parseJson(req));
    if (body.keputusan === "DITOLAK") {
      rejectReasonSchema.parse(body.alasan ?? "");
    }
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ id: string; objek_id: string; status_verifikasi: string }>(
          "SELECT id, objek_id, status_verifikasi FROM paket_pekerjaan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Paket pekerjaan tidak ditemukan");

        const currentStatus = cur.rows[0].status_verifikasi;
        if (body.keputusan === "BATAL_VERIFIKASI") {
          if (currentStatus !== "TERVERIFIKASI") {
            throw new ValidationError("Hanya paket TERVERIFIKASI yang dapat dibatalkan verifikasinya");
          }
          const inUse = await client.query<{ id: string }>(
            `SELECT id FROM rencana_objek WHERE objek_id = $1 AND deleted_at IS NULL
             UNION ALL
             SELECT id FROM permintaan_simak WHERE objek_id = $1 AND deleted_at IS NULL
             UNION ALL
             SELECT id FROM kecelakaan WHERE paket_id = $2 AND deleted_at IS NULL
             UNION ALL
             SELECT id FROM insidental WHERE objek_id = $1 AND deleted_at IS NULL
             UNION ALL
             SELECT id FROM pengaduan WHERE objek_id = $1 AND deleted_at IS NULL
             LIMIT 1`,
            [cur.rows[0].objek_id, params.id]
          );
          if (inUse.rowCount && inUse.rowCount > 0) {
            throw new ConflictError(
              "Paket sudah memiliki data rencana, permintaan simak, kecelakaan, atau pengaduan aktif sehingga verifikasi tidak dapat dibatalkan"
            );
          }
        } else if (currentStatus === "TERVERIFIKASI") {
          throw new ConflictError(
            "Paket sudah TERVERIFIKASI; gunakan BATAL_VERIFIKASI terlebih dahulu untuk mengubah status"
          );
        }

        const isBatal = body.keputusan === "BATAL_VERIFIKASI";
        const nextStatus = isBatal ? "MENUNGGU_VERIFIKASI" : body.keputusan;
        const alasanTolak = body.keputusan === "DITOLAK" ? body.alasan!.trim() : null;
        await client.query(
          `UPDATE paket_pekerjaan
           SET status_verifikasi = $1,
               alasan_tolak = $2,
               diverifikasi_oleh_petugas_id = $3,
               diverifikasi_at = $4,
               updated_at = NOW(),
               updated_by = $5,
               version = version + 1
           WHERE id = $6`,
          [
            nextStatus,
            alasanTolak,
            isBatal ? null : petugasId,
            isBatal ? null : new Date(),
            session.userId,
            params.id,
          ]
        );

        await client.query(
          `UPDATE objek
           SET status_verifikasi = $1,
               alasan_tolak = $2,
               updated_at = NOW(),
               updated_by = $3,
               version = version + 1
           WHERE id = $4 AND deleted_at IS NULL`,
          [nextStatus, alasanTolak, session.userId, cur.rows[0].objek_id]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: `VERIFIKASI_PAKET_${body.keputusan}`,
          entitas: "paket_pekerjaan",
          entitasId: params.id,
          nilaiLama: { status_verifikasi: cur.rows[0].status_verifikasi },
          nilaiBaru: { status_verifikasi: nextStatus, alasan: alasanTolak },
          ip,
        });

        return { id: params.id, status_verifikasi: nextStatus };
      }
    );

    return ok(res);
  }
);
