import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { computeAutomaticKewenangan, stripDangerousKeys } from "@/lib/validation";

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    const item = await withTx(
      {
        role: session.role,
        userId: session.userId,
        pemohonId: session.pemohonId,
      },
      async (client) => {
        const res = await client.query(
          `SELECT pk.*, o.dalam_kewenangan, sd.nama AS sumber_dana_nama, jk.nama AS jenis_kontrak_nama
           FROM paket_pekerjaan pk
           JOIN objek o ON o.id = pk.objek_id AND o.deleted_at IS NULL
           JOIN master_sumber_dana sd ON sd.id = pk.sumber_dana_id
           JOIN master_jenis_kontrak jk ON jk.id = pk.jenis_kontrak_id
           WHERE pk.id = $1 AND pk.deleted_at IS NULL`,
          [params.id]
        );
        if (res.rowCount === 0) throw new NotFoundError("Paket pekerjaan tidak ditemukan");
        return res.rows[0];
      }
    );
    return ok(item);
  }
);

const patchSchema = z.object({
  tahun: z.coerce.number().int().min(2000).max(2100).optional(),
  nomor_kontrak: z.string().trim().min(1).optional(),
  nama: z.string().trim().min(2).optional(),
  nilai_kontrak: z.coerce.number().min(0).optional(),
  progres_fisik: z.coerce.number().min(0).max(100).optional(),
  progres_keuangan: z.coerce.number().min(0).max(100).optional(),
  fisik_bulan: z.record(z.coerce.number().min(0).max(100)).optional(),
  keuangan_bulan: z.record(z.coerce.number().min(0).max(100)).optional(),
  status: z.string().optional(),
  skpd: z.string().optional(),
  mulai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  selesai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sumber_dana_id: z.string().uuid().optional().nullable(),
  jenis_kontrak_id: z.string().uuid().optional().nullable(),
  karakteristik: z.enum(["TAHUN_TUNGGAL", "TAHUN_JAMAK"]).optional(),
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);
    const isAdmin = session.role === "ADMIN_DINAS";

    const res = await withTx(
      {
        role: session.role,
        userId: session.userId,
        pemohonId: session.pemohonId,
      },
      async (client) => {
        const cur = await client.query<{
          id: string;
          objek_id: string;
          status_verifikasi: string;
          mulai: string;
          selesai: string;
        }>(
          `SELECT id, objek_id, status_verifikasi,
                  to_char(mulai, 'YYYY-MM-DD') AS mulai,
                  to_char(selesai, 'YYYY-MM-DD') AS selesai
           FROM paket_pekerjaan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Paket pekerjaan tidak ditemukan");
        if (!isAdmin && cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
          throw new ForbiddenError(
            "INV-02: Paket yang sudah terverifikasi terkunci dan hanya dapat diubah oleh Admin Dinas"
          );
        }
        const finalMulai = body.mulai ?? cur.rows[0].mulai;
        const finalSelesai = body.selesai ?? cur.rows[0].selesai;
        if (finalMulai && finalSelesai && finalSelesai < finalMulai) {
          throw new ValidationError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai");
        }
        const finalTahunMulai = finalMulai ? Number(finalMulai.slice(0, 4)) : null;
        const finalTahunSelesai = finalSelesai ? Number(finalSelesai.slice(0, 4)) : null;

        const nextStatus = isAdmin ? "TERVERIFIKASI" : "MENUNGGU_VERIFIKASI";
        await client.query(
          `UPDATE paket_pekerjaan
           SET nama = COALESCE($1, nama),
               nilai_kontrak = COALESCE($2, nilai_kontrak),
               progres_fisik = COALESCE($3, progres_fisik),
               progres_keuangan = COALESCE($4, progres_keuangan),
               fisik_bulan = COALESCE($5::jsonb, fisik_bulan),
               keuangan_bulan = COALESCE($6::jsonb, keuangan_bulan),
               status = COALESCE($7, status),
               skpd = COALESCE($8, skpd),
               tahun = COALESCE($14, tahun),
               nomor_kontrak = COALESCE($15, nomor_kontrak),
               mulai = COALESCE($16::date, mulai),
               selesai = COALESCE($17::date, selesai),
               tahun_mulai = COALESCE($23::int, tahun_mulai),
               tahun_selesai = COALESCE($24::int, tahun_selesai),
               sumber_dana_id = CASE WHEN $18::boolean THEN $19::uuid ELSE sumber_dana_id END,
               jenis_kontrak_id = CASE WHEN $20::boolean THEN $21::uuid ELSE jenis_kontrak_id END,
               karakteristik = COALESCE($22, karakteristik),
               status_verifikasi = $9,
               alasan_tolak = NULL,
               diverifikasi_oleh_petugas_id = CASE WHEN $10 THEN COALESCE($11, diverifikasi_oleh_petugas_id) ELSE diverifikasi_oleh_petugas_id END,
               diverifikasi_at = CASE WHEN $10 THEN COALESCE(diverifikasi_at, NOW()) ELSE diverifikasi_at END,
               updated_at = NOW(),
               updated_by = $12,
               version = version + 1
           WHERE id = $13`,
          [
            body.nama ?? null,
            body.nilai_kontrak ?? null,
            body.progres_fisik ?? null,
            body.progres_keuangan ?? null,
            body.fisik_bulan ? JSON.stringify(stripDangerousKeys(body.fisik_bulan)) : null,
            body.keuangan_bulan ? JSON.stringify(stripDangerousKeys(body.keuangan_bulan)) : null,
            body.status ?? null,
            body.skpd ?? null,
            nextStatus,
            isAdmin,
            petugasId,
            session.userId,
            params.id,
            body.tahun ?? null,
            body.nomor_kontrak ?? null,
            body.mulai ?? null,
            body.selesai ?? null,
            body.sumber_dana_id !== undefined,
            body.sumber_dana_id ?? null,
            body.jenis_kontrak_id !== undefined,
            body.jenis_kontrak_id ?? null,
            body.karakteristik ?? null,
            finalTahunMulai,
            finalTahunSelesai,
          ]
        );

        let recalculatedKewenangan: boolean | null = null;
        if (body.sumber_dana_id) {
          const sd = await client.query<{ dalam_kewenangan_kabupaten: boolean }>(
            "SELECT dalam_kewenangan_kabupaten FROM master_sumber_dana WHERE id = $1",
            [body.sumber_dana_id]
          );
          if (sd.rowCount === 0) throw new NotFoundError("Sumber dana tidak ditemukan");
          recalculatedKewenangan = computeAutomaticKewenangan({
            tipeObjek: "PAKET",
            sumberDanaDalamKewenangan: sd.rows[0].dalam_kewenangan_kabupaten,
          });
        }

        await client.query(
          `UPDATE objek
           SET nama = COALESCE($1, nama),
               dalam_kewenangan = CASE
                 WHEN $5::boolean IS NOT NULL AND is_kewenangan_override = FALSE THEN $5::boolean
                 ELSE dalam_kewenangan
               END,
               status_verifikasi = $2,
               alasan_tolak = NULL,
               updated_at = NOW(),
               updated_by = $3
           WHERE id = $4`,
          [body.nama ?? null, nextStatus, session.userId, cur.rows[0].objek_id, recalculatedKewenangan]
        );

        await writeAuditLog(client, {
          aktorTipe: isAdmin ? "ADMIN_DINAS" : "PUBLIK",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_PAKET_PEKERJAAN",
          entitas: "paket_pekerjaan",
          entitasId: params.id,
          nilaiBaru: { ...body, status_verifikasi: nextStatus },
          ip,
        });
        return { id: params.id, status_verifikasi: nextStatus };
      }
    );
    return ok(res);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdminOrVerifiedPublik(req);
    const petugasId = getPetugasIdFromReq(req);
    const isAdmin = session.role === "ADMIN_DINAS";

    const res = await withTx(
      {
        role: session.role,
        userId: session.userId,
        pemohonId: session.pemohonId,
      },
      async (client) => {
        const cur = await client.query<{ id: string; objek_id: string; status_verifikasi: string }>(
          "SELECT id, objek_id, status_verifikasi FROM paket_pekerjaan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Paket pekerjaan tidak ditemukan");
        if (cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
          throw new ConflictError("INV-13: Paket yang sudah terverifikasi tidak dapat dihapus");
        }
        const kecRef = await client.query<{ id: string }>(
          "SELECT id FROM kecelakaan WHERE paket_id = $1 AND deleted_at IS NULL LIMIT 1",
          [params.id]
        );
        if (kecRef.rowCount && kecRef.rowCount > 0) {
          throw new ConflictError("Paket yang memiliki data kecelakaan terkait tidak dapat dihapus");
        }

        await client.query(
          "UPDATE paket_pekerjaan SET deleted_at = NOW(), updated_by = $1 WHERE id = $2",
          [session.userId, params.id]
        );
        await client.query(
          "UPDATE objek SET deleted_at = NOW(), updated_by = $1 WHERE id = $2 AND deleted_at IS NULL",
          [session.userId, cur.rows[0].objek_id]
        );
        await writeAuditLog(client, {
          aktorTipe: isAdmin ? "ADMIN_DINAS" : "PUBLIK",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_PAKET_PEKERJAAN",
          entitas: "paket_pekerjaan",
          entitasId: params.id,
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
