import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { rejectReasonSchema } from "@/lib/validation";

const schema = z.object({
  dalam_kewenangan: z.boolean(),
  alasan_override: rejectReasonSchema,
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = schema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ dalam_kewenangan: boolean }>(
          "SELECT dalam_kewenangan FROM objek WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Objek tidak ditemukan");

        if (!body.dalam_kewenangan) {
          const inUse = await client.query<{ id: string }>(
            `SELECT id FROM rencana_objek WHERE objek_id = $1 AND deleted_at IS NULL
             UNION ALL
             SELECT id FROM permintaan_simak WHERE objek_id = $1 AND deleted_at IS NULL
             LIMIT 1`,
            [params.id]
          );
          if ((inUse.rowCount ?? 0) > 0) {
            throw new ConflictError(
              "Objek sudah terdaftar dalam rencana atau permintaan simak aktif sehingga tidak dapat diubah ke luar kewenangan"
            );
          }
        }

        await client.query(
          `UPDATE objek
           SET dalam_kewenangan = $1,
               is_kewenangan_override = TRUE,
               alasan_override = $2,
               updated_at = NOW(),
               updated_by = $3,
               version = version + 1
           WHERE id = $4`,
          [body.dalam_kewenangan, body.alasan_override, session.userId, params.id]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "OVERRIDE_KEWENANGAN_OBJEK",
          entitas: "objek",
          entitasId: params.id,
          nilaiLama: { dalam_kewenangan: cur.rows[0].dalam_kewenangan },
          nilaiBaru: {
            dalam_kewenangan: body.dalam_kewenangan,
            alasan_override: body.alasan_override,
          },
          ip,
        });

        return { id: params.id, dalam_kewenangan: body.dalam_kewenangan };
      }
    );

    return ok(res);
  }
);
