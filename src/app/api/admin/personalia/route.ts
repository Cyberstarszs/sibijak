import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const rows = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query(
        "SELECT id, nama, nip, jabatan, peran, aktif, created_at FROM petugas WHERE deleted_at IS NULL ORDER BY nama ASC"
      );
      return res.rows;
    }
  );
  return ok({ items: rows });
});

const createSchema = z.object({
  nama: z.string().trim().min(2).max(150),
  nip: z.string().trim().min(5).max(50),
  jabatan: z.string().trim().min(2).max(150),
  peran: z.string().trim().min(2).max(100),
  aktif: z.boolean().default(true),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const created = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const countBefore = await client.query<{ total: number }>(
        "SELECT COUNT(*)::int AS total FROM petugas WHERE deleted_at IS NULL"
      );
      const isBootstrap = (countBefore.rows[0]?.total ?? 0) === 0;
      const res = await client.query<{ id: string }>(
        `INSERT INTO petugas (nama, nip, jabatan, peran, aktif, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [body.nama, body.nip, body.jabatan, body.peran, body.aktif, session.userId]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId: petugasId ?? (isBootstrap ? res.rows[0].id : null),
        aksi: "CREATE_PETUGAS",
        entitas: "petugas",
        entitasId: res.rows[0].id,
        nilaiBaru: { nama: body.nama, nip: body.nip },
        allowBootstrapOrEmergency: isBootstrap,
        ip,
      });
      return { id: res.rows[0].id };
    }
  );

  return ok(created, 201);
});
