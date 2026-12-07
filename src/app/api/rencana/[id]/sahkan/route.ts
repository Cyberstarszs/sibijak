import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";

const schema = z.object({
  status: z.enum(["AKTIF_DISAHKAN", "SELESAI", "DRAFT"]).default("AKTIF_DISAHKAN"),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = schema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ status: string }>(
          "SELECT status FROM rencana WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");

        const currentStatus = cur.rows[0].status;
        if (body.status === "AKTIF_DISAHKAN" && currentStatus !== "DRAFT") {
          throw new ValidationError(
            `Rencana berstatus ${currentStatus} tidak dapat disahkan ulang ke AKTIF_DISAHKAN`
          );
        }
        if (body.status === "AKTIF_DISAHKAN") {
          const counts = await client.query<{ obj_cnt: number; pet_cnt: number }>(
            `SELECT
               (SELECT COUNT(*)::int FROM rencana_objek WHERE rencana_id = $1 AND deleted_at IS NULL) AS obj_cnt,
               (SELECT COUNT(*)::int FROM penugasan WHERE rencana_id = $1 AND deleted_at IS NULL) AS pet_cnt`,
            [params.id]
          );
          if ((counts.rows[0]?.obj_cnt ?? 0) === 0 || (counts.rows[0]?.pet_cnt ?? 0) === 0) {
            throw new ValidationError(
              "Rencana wajib memiliki minimal 1 objek pengawasan dan 1 penugasan petugas sebelum disahkan"
            );
          }
        }
        if (body.status === "SELESAI" && currentStatus !== "AKTIF_DISAHKAN") {
          throw new ValidationError(
            "Rencana hanya dapat ditandai SELESAI setelah berstatus AKTIF_DISAHKAN"
          );
        }
        if (body.status === "DRAFT" && currentStatus !== "AKTIF_DISAHKAN") {
          throw new ValidationError(
            "Pengesahan hanya dapat dibatalkan dari status AKTIF_DISAHKAN"
          );
        }
        if (body.status === "DRAFT") {
          const usedSimak = await client.query<{ id: string }>(
            "SELECT id FROM permintaan_simak WHERE rencana_id = $1 AND deleted_at IS NULL LIMIT 1",
            [params.id]
          );
          if (usedSimak.rowCount && usedSimak.rowCount > 0) {
            throw new ConflictError(
              "Pengesahan tidak dapat dibatalkan karena rencana sudah memiliki permintaan Simak aktif"
            );
          }
        }

        await client.query(
          "UPDATE rencana SET status = $1, updated_at = NOW(), updated_by = $2, version = version + 1 WHERE id = $3",
          [body.status, session.userId, params.id]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_STATUS_RENCANA",
          entitas: "rencana",
          entitasId: params.id,
          nilaiLama: { status: cur.rows[0].status },
          nilaiBaru: { status: body.status },
          ip,
        });
        return { id: params.id, status: body.status };
      }
    );
    return ok(res);
  }
);
