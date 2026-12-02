import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";

const schema = z.object({
  status: z.enum(["AKTIF_DISAHKAN", "SELESAI"]).default("AKTIF_DISAHKAN"),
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
          "SELECT status FROM rencana WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Rencana tidak ditemukan");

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
