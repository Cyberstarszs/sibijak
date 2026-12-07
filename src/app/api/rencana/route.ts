import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { parseOptionalYearParam, uuidSchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));
  const jenisTertib = url.searchParams.get("jenis_tertib")?.trim() || null;

  const data = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const rows = await client.query(
        `SELECT r.*,
                sd.nama AS sumber_dana_nama,
                (SELECT COUNT(*)::int FROM rencana_objek ro WHERE ro.rencana_id = r.id AND ro.deleted_at IS NULL) AS jumlah_objek,
                (SELECT COUNT(*)::int FROM penugasan pg WHERE pg.rencana_id = r.id AND pg.deleted_at IS NULL) AS jumlah_penugasan
         FROM rencana r
         LEFT JOIN master_sumber_dana sd ON sd.id = r.sumber_dana_id
         WHERE r.deleted_at IS NULL
           AND ($1::int IS NULL OR r.tahun = $1)
           AND ($2::text IS NULL OR r.jenis_tertib = $2)
         ORDER BY r.tahun DESC, r.created_at DESC`,
        [tahunNum, jenisTertib]
      );
      return { items: rows.rows };
    }
  );
  return ok(data);
});

const createSchema = z.object({
  tahun: z.coerce.number().int().min(2000).max(2100),
  jenis_tertib: z.enum(["USAHA", "PENYELENGGARAAN", "PEMANFAATAN"]),
  judul: z.string().trim().min(3),
  anggaran_pagu: z.coerce.number().min(0).default(0),
  anggaran_realisasi: z.coerce.number().min(0).default(0),
  sumber_dana_id: uuidSchema.optional().nullable(),
  catatan_target: z.string().optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const created = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO rencana (
           tahun, jenis_tertib, judul, anggaran_pagu, anggaran_realisasi,
           sumber_dana_id, catatan_target, status, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'DRAFT', $8)
         RETURNING id`,
        [
          body.tahun,
          body.jenis_tertib,
          body.judul,
          body.anggaran_pagu,
          body.anggaran_realisasi,
          body.sumber_dana_id ?? null,
          body.catatan_target ?? null,
          session.userId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "CREATE_RENCANA",
        entitas: "rencana",
        entitasId: res.rows[0].id,
        nilaiBaru: body,
        ip,
      });

      return { id: res.rows[0].id, status: "DRAFT" };
    }
  );

  return ok(created, 201);
});
