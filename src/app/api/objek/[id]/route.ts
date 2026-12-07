import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    const data = await withTx(
      { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
      async (client) => {
        const res = await client.query(
          `SELECT o.*, pem.nama AS pemohon_nama, pem.jenis_pemohon
           FROM objek o
           LEFT JOIN pemohon pem ON pem.id = o.pemohon_id AND pem.deleted_at IS NULL
           WHERE o.id = $1 AND o.deleted_at IS NULL`,
          [params.id]
        );
        if (res.rowCount === 0) throw new NotFoundError("Objek tidak ditemukan");
        return res.rows[0];
      }
    );
    return ok(data);
  }
);

const patchSchema = z.object({
  nama: z.string().trim().min(2).optional(),
  lokasi: z.string().trim().optional().nullable(),
  koordinat: z.string().trim().optional().nullable(),
  submit: z.boolean().optional(),
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const updated = await withTx(
      { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
      async (client) => {
        const cur = await client.query<{ status_verifikasi: string }>(
          "SELECT status_verifikasi FROM objek WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Objek tidak ditemukan");
        const status = cur.rows[0].status_verifikasi;

        if (status === "TERVERIFIKASI") {
          throw new ConflictError("INV-02: Objek TERVERIFIKASI tidak dapat diubah langsung");
        }
        if (session.role === "PUBLIK" && status !== "DRAFT" && status !== "DITOLAK") {
          throw new ForbiddenError("Pemilik hanya dapat mengubah objek pada status DRAFT atau DITOLAK");
        }

        const isAdmin = session.role === "ADMIN_DINAS";
        const nextStatus = body.submit
          ? isAdmin
            ? "TERVERIFIKASI"
            : "MENUNGGU_VERIFIKASI"
          : status;
        await client.query(
          `UPDATE objek
           SET nama = COALESCE($1, nama),
               lokasi = COALESCE($2, lokasi),
               koordinat = COALESCE($3, koordinat),
               status_verifikasi = $4,
               alasan_tolak = NULL,
               updated_at = NOW(),
               updated_by = $5,
               version = version + 1
           WHERE id = $6`,
          [
            body.nama ?? null,
            body.lokasi ?? null,
            body.koordinat ?? null,
            nextStatus,
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: session.role === "ADMIN_DINAS" ? "ADMIN_DINAS" : "PUBLIK",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_OBJEK",
          entitas: "objek",
          entitasId: params.id,
          nilaiLama: { status_verifikasi: status },
          nilaiBaru: { status_verifikasi: nextStatus },
          ip,
        });

        return { id: params.id, status_verifikasi: nextStatus };
      }
    );
    return ok(updated);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    if (session.role !== "ADMIN_DINAS") {
      throw new ForbiddenError("Hanya Admin Dinas yang dapat menghapus lunak objek");
    }
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ status_verifikasi: string }>(
          "SELECT status_verifikasi FROM objek WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Objek tidak ditemukan");
        if (cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
          throw new ConflictError("INV-13: Objek TERVERIFIKASI tidak dapat dihapus");
        }
        const deps = await client.query<{ id: string }>(
          `SELECT id FROM paket_pekerjaan WHERE objek_id = $1 AND deleted_at IS NULL
           UNION ALL
           SELECT id FROM insidental WHERE objek_id = $1 AND deleted_at IS NULL
           LIMIT 1`,
          [params.id]
        );
        if (deps.rowCount && deps.rowCount > 0) {
          throw new ConflictError("Objek masih terkait dengan paket pekerjaan atau pengawasan insidental aktif");
        }
        await client.query(
          "UPDATE objek SET deleted_at = NOW(), updated_by = $1 WHERE id = $2",
          [session.userId, params.id]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_OBJEK",
          entitas: "objek",
          entitasId: params.id,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
