import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, withParamApiHandler } from "@/lib/http";

export const DELETE = withParamApiHandler<{ tlId: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ id: string; rek_status: string }>(
          `SELECT tl.id, r.status AS rek_status
           FROM tindak_lanjut tl
           JOIN rekomendasi r ON r.id = tl.rekomendasi_id AND r.deleted_at IS NULL
           WHERE tl.id = $1 AND tl.deleted_at IS NULL`,
          [params.tlId]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Bukti tindak lanjut tidak ditemukan");
        if (cur.rows[0].rek_status === "SELESAI") {
          throw new ConflictError(
            "Bukti pada rekomendasi SELESAI tidak dapat dihapus; batalkan verifikasi terlebih dahulu"
          );
        }
        await client.query(
          `UPDATE tindak_lanjut
           SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1
           WHERE id = $2`,
          [session.userId, params.tlId]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_TINDAK_LANJUT",
          entitas: "tindak_lanjut",
          entitasId: params.tlId,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
