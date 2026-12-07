import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { rejectReasonSchema } from "@/lib/validation";

const verifySchema = z.object({
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK"]).default("TERVERIFIKASI"),
  alasan: z.string().optional(),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const raw = await parseJson(req);
    const body = verifySchema.parse(raw ?? {});
    if (body.keputusan === "DITOLAK") {
      rejectReasonSchema.parse(body.alasan ?? "");
    }
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ status: string }>(
          "SELECT status FROM laporan_pengawasan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Laporan pengawasan tidak ditemukan");
        if (cur.rows[0].status === "TERVERIFIKASI") {
          throw new ValidationError("Laporan pengawasan yang sudah TERVERIFIKASI tidak dapat diubah statusnya");
        }

        await client.query(
          `UPDATE laporan_pengawasan
           SET status = $1,
               alasan_tolak = $2,
               updated_at = NOW(),
               updated_by = $3,
               version = version + 1
           WHERE id = $4 AND deleted_at IS NULL AND status <> 'TERVERIFIKASI'`,
          [
            body.keputusan,
            body.keputusan === "DITOLAK" ? body.alasan!.trim() : null,
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: `VERIFIKASI_LAPORAN_PENGAWASAN_${body.keputusan}`,
          entitas: "laporan_pengawasan",
          entitasId: params.id,
          nilaiLama: { status: cur.rows[0].status },
          nilaiBaru: { status: body.keputusan, alasan: body.alasan ?? null },
          ip,
        });
        return { id: params.id, status: body.keputusan };
      }
    );
    return ok(res);
  }
);
