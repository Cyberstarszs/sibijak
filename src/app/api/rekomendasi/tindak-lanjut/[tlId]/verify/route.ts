import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { rejectReasonSchema, uuidSchema } from "@/lib/validation";

const verifyTlSchema = z.object({
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK"]),
  alasan: z.string().optional(),
  tutup_selesai: z.boolean().default(false),
  petugas_id: uuidSchema.optional(),
});

export const POST = withParamApiHandler<{ tlId: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = verifyTlSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    if (body.keputusan === "DITOLAK") {
      rejectReasonSchema.parse(body.alasan ?? "");
    }

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const curRes = await client.query<{
          id: string;
          rekomendasi_id: string;
          status_verifikasi: string;
        }>(
          `SELECT id, rekomendasi_id, status_verifikasi
           FROM tindak_lanjut
           WHERE id = $1 AND deleted_at IS NULL
           FOR UPDATE`,
          [params.tlId]
        );
        if (curRes.rowCount === 0) {
          throw new NotFoundError("Bukti tindak lanjut tidak ditemukan");
        }
        const cur = curRes.rows[0];
        if (cur.status_verifikasi !== "MENUNGGU_VERIFIKASI") {
          throw new ValidationError(
            `Bukti dengan status ${cur.status_verifikasi} tidak dapat diverifikasi ulang`
          );
        }

        await client.query(
          `UPDATE tindak_lanjut
           SET status_verifikasi = $1,
               alasan_tolak = $2,
               updated_at = NOW(),
               updated_by = $3,
               version = version + 1
           WHERE id = $4`,
          [
            body.keputusan,
            body.keputusan === "DITOLAK" ? (body.alasan ?? "").trim() : null,
            session.userId,
            params.tlId,
          ]
        );

        let rekomendasiStatus: string | undefined;
        if (body.keputusan === "TERVERIFIKASI" && body.tutup_selesai) {
          await client.query(
            `UPDATE rekomendasi
             SET status = 'SELESAI',
                 updated_at = NOW(),
                 updated_by = $1,
                 version = version + 1
             WHERE id = $2 AND deleted_at IS NULL`,
            [session.userId, cur.rekomendasi_id]
          );
          rekomendasiStatus = "SELESAI";
        }

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi:
            body.keputusan === "TERVERIFIKASI"
              ? "VERIFY_TINDAK_LANJUT"
              : "REJECT_TINDAK_LANJUT",
          entitas: "tindak_lanjut",
          entitasId: params.tlId,
          nilaiLama: { status_verifikasi: cur.status_verifikasi },
          nilaiBaru: {
            status_verifikasi: body.keputusan,
            alasan: body.alasan ?? null,
            rekomendasiStatus,
          },
          ip,
        });

        return {
          id: params.tlId,
          status_verifikasi: body.keputusan,
          rekomendasi_status: rekomendasiStatus,
        };
      }
    );

    return ok(res);
  }
);
