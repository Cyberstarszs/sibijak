import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { extractSessionFromRequest, requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const session = await extractSessionFromRequest(req);
    const role = session?.role ?? "ANONIM";
    const preview = new URL(req.url).searchParams.get("preview") === "1";

    const item = await withTx(
      { role, userId: session?.userId ?? null },
      async (client) => {
        const res = await client.query<{
          id: string;
          judul: string;
          slug: string;
          isi: string;
          status: string;
          dilihat: number;
          tgl_publish: Date | null;
        }>(
          `SELECT b.id, b.judul, b.slug, b.isi, b.status, b.dilihat, b.tgl_publish,
                b.file_id, f.nama_asli AS file_nama, f.mime AS file_mime
         FROM berita b
         LEFT JOIN file f ON f.id = b.file_id AND f.deleted_at IS NULL
         WHERE b.id = $1 AND b.deleted_at IS NULL`,
          [params.id]
        );
        if (res.rowCount === 0) throw new NotFoundError("Berita tidak ditemukan");
        // Counter dilihat tanpa audit log atau optimistic lock (9.3)
        if (res.rows[0].status === "PUBLISHED" && !(preview && role === "ADMIN_DINAS")) {
          await client.query("SELECT fn_increment_berita_views($1)", [params.id]);
        }
        return res.rows[0];
      }
    );
    return ok(item);
  }
);

const patchSchema = z.object({
  judul: z.string().trim().min(3).optional(),
  isi: z.string().trim().min(10).optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
  file_id: z.string().uuid().nullable().optional(),
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query("SELECT id FROM berita WHERE id = $1 AND deleted_at IS NULL FOR UPDATE", [params.id]);
        if (cur.rowCount === 0) throw new NotFoundError("Berita tidak ditemukan");
        if (body.file_id) {
          const fCheck = await client.query<{ id: string }>(
            "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
            [body.file_id]
          );
          if (fCheck.rowCount === 0) throw new NotFoundError("Berkas berita tidak ditemukan");
        }
        const hasFileId = Object.prototype.hasOwnProperty.call(body, "file_id");
        await client.query(
          `UPDATE berita
           SET judul = COALESCE($1, judul),
               isi = COALESCE($2, isi),
               status = COALESCE($3, status),
               file_id = CASE WHEN $4 THEN $5::uuid ELSE file_id END,
               tgl_publish = CASE WHEN $3 = 'PUBLISHED' AND tgl_publish IS NULL THEN NOW() ELSE tgl_publish END,
               updated_at = NOW(),
               updated_by = $6,
               version = version + 1
           WHERE id = $7`,
          [body.judul ?? null, body.isi ?? null, body.status ?? null, hasFileId, body.file_id ?? null, session.userId, params.id]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_BERITA",
          entitas: "berita",
          entitasId: params.id,
          nilaiBaru: body,
          ip,
        });
        return { id: params.id };
      }
    );
    return ok(res);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const del = await client.query(
          "UPDATE berita SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1, version = version + 1 WHERE id = $2 AND deleted_at IS NULL RETURNING id",
          [session.userId, params.id]
        );
        if (del.rowCount === 0) throw new NotFoundError("Berita tidak ditemukan");
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_BERITA",
          entitas: "berita",
          entitasId: params.id,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
