import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { decryptSensitive } from "@/lib/crypto";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

function maskNik(nik: string): string {
  if (nik.length <= 6) return "******";
  return `${nik.slice(0, 4)}********${nik.slice(-4)}`;
}

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const session = await requireAdmin(req);
    const data = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const pel = await client.query(
          `SELECT p.*, lp.id AS laporan_pelatihan_id, lp.status_verifikasi,
                  lp.alasan_tolak, lp.catatan AS laporan_catatan,
                  lp.file_id AS laporan_file_id, f.nama_asli AS laporan_file_nama
           FROM pelatihan p
           LEFT JOIN laporan_pelatihan lp ON lp.pelatihan_id = p.id AND lp.deleted_at IS NULL
           LEFT JOIN file f ON f.id = lp.file_id
           WHERE p.id = $1 AND p.deleted_at IS NULL`,
          [params.id]
        );
        if (pel.rowCount === 0) throw new NotFoundError("Pelatihan tidak ditemukan");

        const pesertaRes = await client.query<{
          id: string;
          nama: string;
          jenis_kelamin: string;
          nik_encrypted: string;
          created_at: Date;
        }>(
          `SELECT id, nama, jenis_kelamin, nik_encrypted, created_at
           FROM pelatihan_peserta
           WHERE pelatihan_id = $1 AND deleted_at IS NULL
           ORDER BY nama`,
          [params.id]
        );

        const peserta = pesertaRes.rows.map((row) => ({
          id: row.id,
          nama: row.nama,
          jenis_kelamin: row.jenis_kelamin,
          nik_masked: maskNik(decryptSensitive(row.nik_encrypted)),
          created_at: row.created_at,
        }));

        return { pelatihan: pel.rows[0], peserta };
      }
    );
    return ok(data);
  }
);

const patchSchema = z.object({
  nama: z.string().trim().min(3).optional(),
  metode: z.string().trim().min(1).optional(),
  kategori_peserta: z.enum(["UMUM", "TENAGA_AHLI", "TENAGA_TERAMPIL"]).optional(),
  lokasi: z.string().trim().min(2).optional(),
  tanggal_mulai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  tanggal_selesai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  laporan_catatan: z.string().optional().nullable(),
  laporan_file_id: uuidSchema.optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ status_verifikasi: string | null }>(
          `SELECT lp.status_verifikasi
           FROM pelatihan p
           LEFT JOIN laporan_pelatihan lp ON lp.pelatihan_id = p.id AND lp.deleted_at IS NULL
           WHERE p.id = $1 AND p.deleted_at IS NULL`,
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Pelatihan tidak ditemukan");
        if (cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
          throw new ConflictError("Pelatihan dengan laporan TERVERIFIKASI tidak dapat diubah langsung");
        }

        await client.query(
          `UPDATE pelatihan
           SET nama = COALESCE($1, nama),
               metode = COALESCE($2, metode),
               kategori_peserta = COALESCE($3, kategori_peserta),
               lokasi = COALESCE($4, lokasi),
               tanggal_mulai = COALESCE($5::date, tanggal_mulai),
               tanggal_selesai = COALESCE($6::date, tanggal_selesai),
               updated_at = NOW(),
               updated_by = $7,
               version = version + 1
           WHERE id = $8`,
          [
            body.nama ?? null,
            body.metode ?? null,
            body.kategori_peserta ?? null,
            body.lokasi ?? null,
            body.tanggal_mulai ?? null,
            body.tanggal_selesai ?? null,
            session.userId,
            params.id,
          ]
        );

        if (body.laporan_catatan !== undefined || body.laporan_file_id !== undefined) {
          await client.query(
            `UPDATE laporan_pelatihan
             SET catatan = CASE WHEN $1::boolean THEN $2 ELSE catatan END,
                 file_id = CASE WHEN $3::boolean THEN $4::uuid ELSE file_id END,
                 updated_at = NOW(),
                 updated_by = $5
             WHERE pelatihan_id = $6 AND deleted_at IS NULL`,
            [
              body.laporan_catatan !== undefined,
              body.laporan_catatan ?? null,
              body.laporan_file_id !== undefined,
              body.laporan_file_id ?? null,
              session.userId,
              params.id,
            ]
          );
        }

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_PELATIHAN",
          entitas: "pelatihan",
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
