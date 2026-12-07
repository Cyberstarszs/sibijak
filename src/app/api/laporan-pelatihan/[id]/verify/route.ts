import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { rejectReasonSchema } from "@/lib/validation";

const schema = z.object({
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK", "BATAL_VERIFIKASI"]),
  alasan: z.string().optional(),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = schema.parse(await parseJson(req));
    if (body.keputusan !== "TERVERIFIKASI") {
      rejectReasonSchema.parse(body.alasan ?? "");
    }
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ status_verifikasi: string }>(
          `SELECT lp.status_verifikasi
           FROM laporan_pelatihan lp
           JOIN pelatihan p ON p.id = lp.pelatihan_id AND p.deleted_at IS NULL
           WHERE lp.id = $1 AND lp.deleted_at IS NULL
           FOR UPDATE OF lp`,
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Laporan pelatihan tidak ditemukan");
        const currentStatus = cur.rows[0].status_verifikasi;
        if (body.keputusan === "BATAL_VERIFIKASI") {
          if (currentStatus !== "TERVERIFIKASI") {
            throw new ValidationError("Hanya laporan pelatihan TERVERIFIKASI yang dapat dibatalkan verifikasinya");
          }
        } else if (currentStatus === "TERVERIFIKASI") {
          throw new ConflictError(
            "Laporan pelatihan sudah TERVERIFIKASI; gunakan BATAL_VERIFIKASI terlebih dahulu"
          );
        }

        const nextStatus =
          body.keputusan === "BATAL_VERIFIKASI" ? "DRAFT" : body.keputusan;

        await client.query(
          `UPDATE laporan_pelatihan
           SET status_verifikasi = $1,
               alasan_tolak = $2,
               updated_at = NOW(),
               updated_by = $3,
               version = version + 1
           WHERE id = $4`,
          [
            nextStatus,
            body.keputusan === "TERVERIFIKASI" ? null : body.alasan!.trim(),
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: `VERIFIKASI_LAPORAN_PELATIHAN_${body.keputusan}`,
          entitas: "laporan_pelatihan",
          entitasId: params.id,
          nilaiLama: { status_verifikasi: cur.rows[0].status_verifikasi },
          nilaiBaru: { status_verifikasi: nextStatus },
          ip,
        });
        return { id: params.id, status_verifikasi: nextStatus };
      }
    );
    return ok(res);
  }
);
