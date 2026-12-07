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
        const cur = await client.query<{ id: string; status_verifikasi: string }>(
          "SELECT id, status_verifikasi FROM pemohon_sdm_sertifikat WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Sertifikat SDM tidak ditemukan");
        const currentStatus = cur.rows[0].status_verifikasi;
        if (body.keputusan === "BATAL_VERIFIKASI") {
          if (currentStatus !== "TERVERIFIKASI") {
            throw new ValidationError("Hanya sertifikat TERVERIFIKASI yang dapat dibatalkan verifikasinya");
          }
        } else if (currentStatus === "TERVERIFIKASI") {
          throw new ConflictError(
            "Sertifikat sudah TERVERIFIKASI; gunakan BATAL_VERIFIKASI terlebih dahulu untuk mengubah status"
          );
        }

        const isBatal = body.keputusan === "BATAL_VERIFIKASI";
        const nextStatus = isBatal ? "MENUNGGU_VERIFIKASI" : body.keputusan;
        await client.query(
          `UPDATE pemohon_sdm_sertifikat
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
            body.keputusan === "DITOLAK" ? body.alasan!.trim() : null,
            isBatal ? null : petugasId,
            isBatal ? null : new Date(),
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: `VERIFIKASI_SERTIFIKAT_${body.keputusan}`,
          entitas: "pemohon_sdm_sertifikat",
          entitasId: params.id,
          nilaiLama: { status_verifikasi: cur.rows[0].status_verifikasi },
          nilaiBaru: { status_verifikasi: nextStatus, alasan: body.alasan ?? null },
          ip,
        });

        return { id: params.id, status_verifikasi: nextStatus };
      }
    );

    return ok(res);
  }
);
