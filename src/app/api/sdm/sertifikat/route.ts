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

      if (body.file_id) {
        if (!isAdmin) {
          await assertFilesOwnedByUser(client, [body.file_id], session.userId);
        } else {
          const fCheck = await client.query<{ id: string }>(
            "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
            [body.file_id]
          );
          if (fCheck.rowCount === 0) throw new NotFoundError("Berkas sertifikat tidak ditemukan");
        }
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

const patchCertSchema = z.object({
  id: uuidSchema,
  jenis_sertifikat: z.enum(["SKK", "SKA", "SKT", "LAINNYA"]).optional(),
  nomor_sertifikat: z.string().trim().min(3).optional(),
  klasifikasi: z.string().trim().min(2).optional(),
  subklasifikasi: z.string().trim().optional().nullable(),
  jenjang: z.string().trim().optional().nullable(),
  penerbit: z.string().trim().optional().nullable(),
  tanggal_terbit: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  tanggal_berlaku: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  file_id: uuidSchema.optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withApiHandler(async (req, { ip }) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const body = patchCertSchema.parse(await parseJson(req));
  if (body.tanggal_terbit && body.tanggal_berlaku && body.tanggal_berlaku < body.tanggal_terbit) {
    throw new ValidationError("Tanggal berlaku sertifikat tidak boleh lebih awal dari tanggal terbit");
  }
  const petugasId = getPetugasIdFromReq(req, body);
  const isAdmin = session.role === "ADMIN_DINAS";

  const res = await withTx(
    { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
    async (client) => {
      const cur = await client.query<{
        id: string;
        status_verifikasi: string;
        tanggal_terbit: string | null;
        tanggal_berlaku: string | null;
      }>(
        `SELECT id, status_verifikasi, tanggal_terbit::text, tanggal_berlaku::text
         FROM pemohon_sdm_sertifikat WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [body.id]
      );
      if (cur.rowCount === 0) throw new NotFoundError("Sertifikat tidak ditemukan");
      if (!isAdmin && cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
        throw new ForbiddenError("Sertifikat terverifikasi hanya dapat diubah Admin Dinas");
      }

      const effectiveTerbit =
        body.tanggal_terbit !== undefined ? body.tanggal_terbit : cur.rows[0].tanggal_terbit;
      const effectiveBerlaku =
        body.tanggal_berlaku !== undefined ? body.tanggal_berlaku : cur.rows[0].tanggal_berlaku;
      if (effectiveTerbit && effectiveBerlaku && effectiveBerlaku < effectiveTerbit) {
        throw new ValidationError("Tanggal berlaku sertifikat tidak boleh lebih awal dari tanggal terbit");
      }

      if (body.file_id) {
        if (!isAdmin) {
          await assertFilesOwnedByUser(client, [body.file_id], session.userId);
        } else {
          const fCheck = await client.query<{ id: string }>(
            "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
            [body.file_id]
          );
          if (fCheck.rowCount === 0) throw new NotFoundError("Berkas sertifikat tidak ditemukan");
        }
      }

      const nextStatus = isAdmin ? cur.rows[0].status_verifikasi : "MENUNGGU_VERIFIKASI";
      await client.query(
        `UPDATE pemohon_sdm_sertifikat
         SET jenis_sertifikat = COALESCE($1, jenis_sertifikat),
             nomor_sertifikat = COALESCE($2, nomor_sertifikat),
             klasifikasi = COALESCE($3, klasifikasi),
             subklasifikasi = CASE WHEN $4::boolean THEN $5 ELSE subklasifikasi END,
             jenjang = CASE WHEN $6::boolean THEN $7 ELSE jenjang END,
             penerbit = CASE WHEN $8::boolean THEN $9 ELSE penerbit END,
             tanggal_terbit = CASE WHEN $10::boolean THEN $11::date ELSE tanggal_terbit END,
             tanggal_berlaku = CASE WHEN $12::boolean THEN $13::date ELSE tanggal_berlaku END,
             file_id = CASE WHEN $14::boolean THEN $15::uuid ELSE file_id END,
             status_verifikasi = $16,
             alasan_tolak = CASE WHEN $16 = 'MENUNGGU_VERIFIKASI' THEN NULL ELSE alasan_tolak END,
             updated_at = NOW(),
             updated_by = $17,
             version = version + 1
         WHERE id = $18`,
        [
          body.jenis_sertifikat ?? null,
          body.nomor_sertifikat ?? null,
          body.klasifikasi ?? null,
          body.subklasifikasi !== undefined,
          body.subklasifikasi ?? null,
          body.jenjang !== undefined,
          body.jenjang ?? null,
          body.penerbit !== undefined,
          body.penerbit ?? null,
          body.tanggal_terbit !== undefined,
          body.tanggal_terbit ?? null,
          body.tanggal_berlaku !== undefined,
          body.tanggal_berlaku ?? null,
          body.file_id !== undefined,
          body.file_id ?? null,
          nextStatus,
          session.userId,
          body.id,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: isAdmin ? "ADMIN_DINAS" : "PUBLIK",
        userId: session.userId,
        petugasId,
        aksi: "UPDATE_SDM_SERTIFIKAT",
        entitas: "pemohon_sdm_sertifikat",
        entitasId: body.id,
        nilaiBaru: body,
        ip,
      });

      return { id: body.id };
    }
  );

  return ok(res);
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
        "SELECT id, status_verifikasi FROM pemohon_sdm_sertifikat WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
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
