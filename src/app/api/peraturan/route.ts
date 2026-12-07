import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { extractSessionFromRequest, requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { httpUrlSchema, uuidSchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await extractSessionFromRequest(req);
  const role = session?.role ?? "ANONIM";

  const items = await withTx(
    { role, userId: session?.userId ?? null },
    async (client) => {
      const res = await client.query(
        `SELECT p.id, p.kategori, p.judul, p.nomor, p.tahun, p.status,
                p.tautan_eksternal, p.file_id, f.nama_asli AS file_nama, p.created_at
         FROM peraturan p
         LEFT JOIN file f ON f.id = p.file_id AND f.deleted_at IS NULL
         WHERE p.deleted_at IS NULL
         ORDER BY p.tahun DESC, p.created_at DESC`
      );
      return res.rows;
    }
  );
  return ok({ items });
});

const createSchema = z.object({
  kategori: z.string().trim().min(1),
  judul: z.string().trim().min(3),
  nomor: z.string().trim().min(1),
  tahun: z.coerce.number().int().min(1945).max(2100),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("PUBLISHED"),
  tautan_eksternal: httpUrlSchema.optional().nullable(),
  file_id: uuidSchema.optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const created = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      if (body.file_id) {
        const fCheck = await client.query<{ id: string }>(
          "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
          [body.file_id]
        );
        if (fCheck.rowCount === 0) throw new NotFoundError("Berkas peraturan tidak ditemukan");
      }
      const res = await client.query<{ id: string }>(
        `INSERT INTO peraturan (
           kategori, judul, nomor, tahun, status, tautan_eksternal, file_id, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          body.kategori,
          body.judul,
          body.nomor,
          body.tahun,
          body.status,
          body.tautan_eksternal ?? null,
          body.file_id ?? null,
          session.userId,
        ]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "CREATE_PERATURAN",
        entitas: "peraturan",
        entitasId: res.rows[0].id,
        nilaiBaru: body,
        ip,
      });
      return { id: res.rows[0].id };
    }
  );
  return ok(created, 201);
});
