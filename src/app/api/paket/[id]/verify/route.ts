import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { rejectReasonSchema } from "@/lib/validation";

const verifySchema = z.object({
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK"]),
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
          "SELECT id, objek_id, status_verifikasi FROM paket_pekerjaan WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Paket pekerjaan tidak ditemukan");

        const alasanTolak = body.keputusan === "DITOLAK" ? body.alasan!.trim() : null;
        await client.query(
          `UPDATE paket_pekerjaan
           SET status_verifikasi = $1,
               alasan_tolak = $2,
               diverifikasi_oleh_petugas_id = $3,
               diverifikasi_at = NOW(),
               updated_at = NOW(),
               updated_by = $4,
               version = version + 1
           WHERE id = $5`,
          [body.keputusan, alasanTolak, petugasId, session.userId, params.id]
        );

        await client.query(
          `UPDATE objek
           SET status_verifikasi = $1,
               alasan_tolak = $2,
               updated_at = NOW(),
               updated_by = $3,
               version = version + 1
           WHERE id = $4`,
          [body.keputusan, alasanTolak, session.userId, cur.rows[0].objek_id]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: `VERIFIKASI_PAKET_${body.keputusan}`,
          entitas: "paket_pekerjaan",
          entitasId: params.id,
          nilaiLama: { status_verifikasi: cur.rows[0].status_verifikasi },
          nilaiBaru: { status_verifikasi: body.keputusan, alasan: alasanTolak },
          ip,
        });

        return { id: params.id, status_verifikasi: body.keputusan };
      }
    );

    return ok(res);
  }
);
