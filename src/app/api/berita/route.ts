import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { extractSessionFromRequest, requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await extractSessionFromRequest(req);
  const role = session?.role ?? "ANONIM";

  const items = await withTx(
    { role, userId: session?.userId ?? null },
    async (client) => {
      const res = await client.query(
        `SELECT b.id, b.judul, b.slug, b.isi, b.status, b.dilihat, b.tgl_publish, b.created_at, b.updated_at,
                b.file_id, f.nama_asli AS file_nama, f.mime AS file_mime
         FROM berita b
         LEFT JOIN file f ON f.id = b.file_id AND f.deleted_at IS NULL
         WHERE b.deleted_at IS NULL
         ORDER BY COALESCE(b.tgl_publish, b.created_at) DESC`
      );
      return res.rows;
    }
  );
  return ok({ items });
});

const createSchema = z.object({
  judul: z.string().trim().min(3),
  isi: z.string().trim().min(10),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  file_id: uuidSchema.optional().nullable(),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const slugBase =
    body.judul
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "berita";
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const created = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      if (body.file_id) {
        const fCheck = await client.query<{ id: string }>(
          "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
          [body.file_id]
        );
        if (fCheck.rowCount === 0) throw new NotFoundError("Berkas berita tidak ditemukan");
      }
      const res = await client.query<{ id: string }>(
        `INSERT INTO berita (judul, slug, isi, status, file_id, tgl_publish, created_by)
         VALUES ($1, $2, $3, $4, $5, CASE WHEN $4 = 'PUBLISHED' THEN NOW() ELSE NULL END, $6)
         RETURNING id`,
        [body.judul, slug, body.isi, body.status, body.file_id ?? null, session.userId]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "CREATE_BERITA",
        entitas: "berita",
        entitasId: res.rows[0].id,
        nilaiBaru: { judul: body.judul, status: body.status },
        ip,
      });
      return { id: res.rows[0].id, slug, status: body.status };
    }
  );

  return ok(created, 201);
});
