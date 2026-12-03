import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { assertFilesOwnedByUser, uuidSchema } from "@/lib/validation";

const createCertSchema = z.object({
  sdm_id: uuidSchema,
  jenis_sertifikat: z.enum(["SKK", "SKA", "SKT", "LAINNYA"]).default("SKK"),
  nomor_sertifikat: z.string().trim().min(3),
  klasifikasi: z.string().trim().min(2),
  subklasifikasi: z.string().trim().optional().nullable(),
  jenjang: z.string().trim().optional().nullable(),
  penerbit: z.string().trim().optional().nullable(),
  tanggal_terbit: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  tanggal_berlaku: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  file_id: uuidSchema.optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const body = createCertSchema.parse(await parseJson(req));
  if (body.tanggal_terbit && body.tanggal_berlaku && body.tanggal_berlaku < body.tanggal_terbit) {
    throw new ValidationError("Tanggal berlaku sertifikat tidak boleh lebih awal dari tanggal terbit");
  }
  const petugasId = getPetugasIdFromReq(req, body);
  const isAdmin = session.role === "ADMIN_DINAS";
  const initialStatus = isAdmin ? "TERVERIFIKASI" : "MENUNGGU_VERIFIKASI";

  const created = await withTx(
    { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
    async (client) => {
      const sdm = await client.query<{ id: string; pemohon_id: string }>(
        "SELECT id, pemohon_id FROM pemohon_sdm WHERE id = $1 AND deleted_at IS NULL",
        [body.sdm_id]
      );
      if (sdm.rowCount === 0) throw new NotFoundError("Data SDM tidak ditemukan");

      if (!isAdmin && body.file_id) {
        await assertFilesOwnedByUser(client, [body.file_id], session.userId);
      }

      const res = await client.query<{ id: string }>(
        `INSERT INTO pemohon_sdm_sertifikat (
           sdm_id, pemohon_id, jenis_sertifikat, nomor_sertifikat,
           klasifikasi, subklasifikasi, jenjang, penerbit,
           tanggal_terbit, tanggal_berlaku, file_id,
           status_verifikasi, diverifikasi_oleh_petugas_id, diverifikasi_at, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         RETURNING id`,
        [
          body.sdm_id,
          sdm.rows[0].pemohon_id,
          body.jenis_sertifikat,
          body.nomor_sertifikat,
          body.klasifikasi,
          body.subklasifikasi ?? null,
          body.jenjang ?? null,
          body.penerbit ?? null,
          body.tanggal_terbit || null,
          body.tanggal_berlaku || null,
          body.file_id ?? null,
          initialStatus,
          isAdmin ? petugasId : null,
          isAdmin ? new Date() : null,
          session.userId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: isAdmin ? "ADMIN_DINAS" : "PUBLIK",
        userId: session.userId,
        petugasId,
        aksi: "CREATE_SDM_SERTIFIKAT",
        entitas: "pemohon_sdm_sertifikat",
        entitasId: res.rows[0].id,
        nilaiBaru: {
          sdm_id: body.sdm_id,
          jenis_sertifikat: body.jenis_sertifikat,
          nomor_sertifikat: body.nomor_sertifikat,
          status_verifikasi: initialStatus,
        },
        ip,
      });

      return { id: res.rows[0].id, status_verifikasi: initialStatus };
    }
  );

  return ok(created, 201);
});

export const DELETE = withApiHandler(async (req, { ip }) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const url = new URL(req.url);
  const id = uuidSchema.parse(url.searchParams.get("id"));
  const petugasId = getPetugasIdFromReq(req);
  const isAdmin = session.role === "ADMIN_DINAS";

  const res = await withTx(
    { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
    async (client) => {
      const cur = await client.query<{ id: string; status_verifikasi: string }>(
        "SELECT id, status_verifikasi FROM pemohon_sdm_sertifikat WHERE id = $1 AND deleted_at IS NULL",
        [id]
      );
      if (cur.rowCount === 0) throw new NotFoundError("Sertifikat tidak ditemukan");
      if (!isAdmin && cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
        throw new ForbiddenError("Sertifikat terverifikasi hanya dapat dihapus Admin Dinas");
      }

      await client.query(
        "UPDATE pemohon_sdm_sertifikat SET deleted_at = NOW(), updated_by = $1 WHERE id = $2",
        [session.userId, id]
      );

      await writeAuditLog(client, {
        aktorTipe: isAdmin ? "ADMIN_DINAS" : "PUBLIK",
        userId: session.userId,
        petugasId,
        aksi: "DELETE_SDM_SERTIFIKAT",
        entitas: "pemohon_sdm_sertifikat",
        entitasId: id,
        ip,
      });

      return { id, deleted: true };
    }
  );

  return ok(res);
});
