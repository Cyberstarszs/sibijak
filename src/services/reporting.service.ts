import { z } from "zod";
import { DbContext, withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { wibEndOfDay } from "@/lib/deadline";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  assertFilesOwnedByUser,
  rejectReasonSchema,
  stripDangerousKeys,
  uuidSchema,
} from "@/lib/validation";

export const createLaporanPelakuSchema = z.object({
  objek_id: uuidSchema.optional().nullable(),
  jenis: z.enum(["USAHA_TAHUNAN", "PENYELENGGARAAN", "PEMANFAATAN"]),
  tahun: z.coerce.number().int().min(2000).max(2100),
  periode: z.string().trim().min(1).max(30).default("TAHUNAN"),
  file_id: uuidSchema,
  submit: z.boolean().default(true),
  createRevisionIfVerified: z.boolean().default(false),
});

export async function createOrSubmitLaporanPelaku(
  ctx: DbContext,
  rawInput: unknown,
  ip: string,
  now: Date = new Date()
) {
  const input = createLaporanPelakuSchema.parse(rawInput);
  if (ctx.role !== "PUBLIK" || !ctx.pemohonId) {
    throw new ValidationError("Laporan pelaku hanya dibuat oleh pengguna PUBLIK");
  }

  const normalizedPeriode =
    input.jenis === "USAHA_TAHUNAN" ? "TAHUNAN" : input.periode.toUpperCase();
  const resolvedObjekId =
    input.jenis === "USAHA_TAHUNAN" ? null : (input.objek_id ?? null);

  if (input.jenis !== "USAHA_TAHUNAN" && !resolvedObjekId) {
    throw new ValidationError(
      "Laporan penyelenggaraan/pemanfaatan wajib merujuk objek (PAKET/BANGUNAN)"
    );
  }

  // FR-LAP-01 (A-11): batas laporan usaha tahunan BUJK = 31 Januari tahun berikutnya 23:59:59 WIB
  const tenggat =
    input.jenis === "USAHA_TAHUNAN"
      ? wibEndOfDay(`${input.tahun + 1}-01-31`)
      : null;
  const terlambat = tenggat ? now > tenggat : false;
  const statusVerifikasi = input.submit ? "MENUNGGU_VERIFIKASI" : "DRAFT";

  return withTx(ctx, async (client) => {
    if (ctx.userId) {
      await assertFilesOwnedByUser(client, [input.file_id], ctx.userId);
    }
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('lap_pel:' || $1 || ':' || COALESCE($2::text, '') || ':' || $3 || ':' || $4 || ':' || $5))",
      [ctx.pemohonId, resolvedObjekId, input.jenis, String(input.tahun), normalizedPeriode]
    );
    const existing = await client.query<{
      id: string;
      versi: number;
      status_verifikasi: string;
    }>(
      `SELECT id, versi, status_verifikasi
       FROM laporan_pelaku
       WHERE pemohon_id = $1
         AND objek_id IS NOT DISTINCT FROM $2
         AND jenis = $3
         AND tahun = $4
         AND periode = $5
         AND deleted_at IS NULL
         AND is_versi_aktif = TRUE
       FOR UPDATE`,
      [ctx.pemohonId, resolvedObjekId, input.jenis, input.tahun, normalizedPeriode]
    );

    if (existing.rowCount && existing.rowCount > 0) {
      const row = existing.rows[0];
      if (row.status_verifikasi === "DRAFT" || row.status_verifikasi === "DITOLAK") {
        await client.query(
          `UPDATE laporan_pelaku
           SET file_id = $1,
               status_verifikasi = $2,
               alasan_tolak = NULL,
               tenggat = $3,
               terlambat = $4,
               updated_at = NOW(),
               updated_by = $5,
               version = version + 1
           WHERE id = $6`,
          [
            input.file_id,
            statusVerifikasi,
            tenggat,
            terlambat,
            ctx.userId,
            row.id,
          ]
        );
        await writeAuditLog(client, {
          aktorTipe: "PUBLIK",
          userId: ctx.userId,
          aksi: input.submit ? "SUBMIT_LAPORAN_PELAKU" : "SAVE_DRAFT_LAPORAN_PELAKU",
          entitas: "laporan_pelaku",
          entitasId: row.id,
          nilaiBaru: { versi: row.versi, status_verifikasi: statusVerifikasi, terlambat },
          ip,
        });
        return {
          id: row.id,
          versi: row.versi,
          status_verifikasi: statusVerifikasi,
          terlambat,
        };
      }

      if (row.status_verifikasi === "TERVERIFIKASI" && input.createRevisionIfVerified) {
        const nextVer = row.versi + 1;
        await client.query(
          "UPDATE laporan_pelaku SET is_versi_aktif = FALSE WHERE id = $1",
          [row.id]
        );
        const ins = await client.query<{ id: string }>(
          `INSERT INTO laporan_pelaku (
             pemohon_id, objek_id, jenis, tahun, periode, versi, is_versi_aktif,
             file_id, status_verifikasi, tenggat, terlambat, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, $8, $9, $10, $11)
           RETURNING id`,
          [
            ctx.pemohonId,
            resolvedObjekId,
            input.jenis,
            input.tahun,
            normalizedPeriode,
            nextVer,
            input.file_id,
            statusVerifikasi,
            tenggat,
            terlambat,
            ctx.userId,
          ]
        );
        await writeAuditLog(client, {
          aktorTipe: "PUBLIK",
          userId: ctx.userId,
          aksi: "REVISI_LAPORAN_PELAKU",
          entitas: "laporan_pelaku",
          entitasId: ins.rows[0].id,
          nilaiBaru: { versi: nextVer, terlambat },
          ip,
        });
        return {
          id: ins.rows[0].id,
          versi: nextVer,
          status_verifikasi: statusVerifikasi,
          terlambat,
        };
      }

      throw new ConflictError(
        "INV-06: Laporan pelaku untuk pemilik, objek, jenis, tahun, dan periode tersebut sudah ada"
      );
    }

    const ins = await client.query<{ id: string }>(
      `INSERT INTO laporan_pelaku (
         pemohon_id, objek_id, jenis, tahun, periode, versi, is_versi_aktif,
         file_id, status_verifikasi, tenggat, terlambat, created_by
       ) VALUES ($1, $2, $3, $4, $5, 1, TRUE, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        ctx.pemohonId,
        resolvedObjekId,
        input.jenis,
        input.tahun,
        normalizedPeriode,
        input.file_id,
        statusVerifikasi,
        tenggat,
        terlambat,
        ctx.userId,
      ]
    );

    await writeAuditLog(client, {
      aktorTipe: "PUBLIK",
      userId: ctx.userId,
      aksi: "CREATE_LAPORAN_PELAKU",
      entitas: "laporan_pelaku",
      entitasId: ins.rows[0].id,
      nilaiBaru: {
        jenis: input.jenis,
        tahun: input.tahun,
        periode: normalizedPeriode,
        terlambat,
        status_verifikasi: statusVerifikasi,
      },
      ip,
    });

    return {
      id: ins.rows[0].id,
      versi: 1,
      status_verifikasi: statusVerifikasi,
      terlambat,
    };
  });
}

export async function verifyLaporanPelaku(params: {
  adminUserId: string;
  petugasId: string;
  laporanId: string;
  keputusan: "TERVERIFIKASI" | "DITOLAK";
  alasan?: string;
  ip: string;
}) {
  if (params.keputusan === "DITOLAK") {
    rejectReasonSchema.parse(params.alasan ?? "");
  }

  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      const res = await client.query<{ status_verifikasi: string }>(
        "SELECT status_verifikasi FROM laporan_pelaku WHERE id = $1 AND deleted_at IS NULL",
        [params.laporanId]
      );
      if (res.rowCount === 0) throw new NotFoundError("Laporan pelaku tidak ditemukan");

      await client.query(
        `UPDATE laporan_pelaku
         SET status_verifikasi = $1,
             alasan_tolak = $2,
             updated_at = NOW(),
             updated_by = $3,
             version = version + 1
         WHERE id = $4`,
        [
          params.keputusan,
          params.keputusan === "DITOLAK" ? params.alasan!.trim() : null,
          params.adminUserId,
          params.laporanId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: `VERIFIKASI_LAPORAN_PELAKU_${params.keputusan}`,
        entitas: "laporan_pelaku",
        entitasId: params.laporanId,
        nilaiLama: { status_verifikasi: res.rows[0].status_verifikasi },
        nilaiBaru: { status_verifikasi: params.keputusan },
        ip: params.ip,
      });

      return { id: params.laporanId, status_verifikasi: params.keputusan };
    }
  );
}

export async function createLaporanPengawasan(params: {
  adminUserId: string;
  petugasId: string;
  jenis: "RUTIN" | "INSIDENTAL";
  jenisTertib?: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN" | null;
  tahun: number;
  periode?: string | null;
  judul: string;
  ringkasan?: Record<string, unknown>;
  fileId?: string | null;
  rekomendasiIds?: string[];
  ip: string;
}) {
  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      if (params.fileId) {
        const fCheck = await client.query<{ id: string }>(
          "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
          [params.fileId]
        );
        if (fCheck.rowCount === 0) {
          throw new NotFoundError("Berkas laporan tidak ditemukan");
        }
      }
      if (params.rekomendasiIds?.length) {
        const uniqRek = Array.from(new Set(params.rekomendasiIds));
        const rCheck = await client.query<{ id: string }>(
          "SELECT id FROM rekomendasi WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL",
          [uniqRek]
        );
        if ((rCheck.rowCount ?? 0) !== uniqRek.length) {
          throw new NotFoundError("Sebagian rekomendasi terkait tidak ditemukan");
        }
      }
      const ins = await client.query<{ id: string }>(
        `INSERT INTO laporan_pengawasan (
           jenis, jenis_tertib, tahun, periode, judul, ringkasan, file_id,
           status, dihasilkan_otomatis, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'DRAFT', FALSE, $8)
         RETURNING id`,
        [
          params.jenis,
          params.jenisTertib ?? null,
          params.tahun,
          params.periode ?? null,
          params.judul,
          JSON.stringify(stripDangerousKeys(params.ringkasan ?? {})),
          params.fileId ?? null,
          params.adminUserId,
        ]
      );
      const id = ins.rows[0].id;

      if (params.rekomendasiIds?.length) {
        for (const rekId of params.rekomendasiIds) {
          await client.query(
            `INSERT INTO laporan_pengawasan_rekomendasi (laporan_pengawasan_id, rekomendasi_id)
             VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [id, rekId]
          );
        }
      }

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "CREATE_LAPORAN_PENGAWASAN",
        entitas: "laporan_pengawasan",
        entitasId: id,
        nilaiBaru: { jenis: params.jenis, tahun: params.tahun, status: "DRAFT" },
        ip: params.ip,
      });

      return { id, status: "DRAFT" };
    }
  );
}

export async function generateLaporanTahunanOtomatis(params: {
  adminUserId: string;
  petugasId: string;
  tahun: number;
  jenisTertib?: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN" | null;
  ip: string;
}) {
  return withTx(
    { role: "ADMIN_DINAS", userId: params.adminUserId },
    async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        `tahunan:${params.tahun}:${params.jenisTertib ?? "__ALL__"}`,
      ]);
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM laporan_pengawasan
         WHERE deleted_at IS NULL
           AND tahun = $1
           AND jenis = 'TAHUNAN'
           AND jenis_tertib IS NOT DISTINCT FROM $2
         LIMIT 1`,
        [params.tahun, params.jenisTertib ?? null]
      );
      if (existing.rowCount && existing.rowCount > 0) {
        throw new ConflictError(
          `Laporan tahunan untuk tahun ${params.tahun}${params.jenisTertib ? ` (${params.jenisTertib})` : ""} sudah pernah digenerate`
        );
      }

      const sumber = await client.query<{
        id: string;
        jenis: string;
        jenis_tertib: string | null;
        periode: string | null;
        judul: string;
      }>(
        `SELECT id, jenis, jenis_tertib, periode, judul
         FROM laporan_pengawasan
         WHERE deleted_at IS NULL
           AND tahun = $1
           AND jenis IN ('RUTIN', 'INSIDENTAL')
           AND status = 'TERVERIFIKASI'
           AND ($2::text IS NULL OR jenis_tertib = $2)`,
        [params.tahun, params.jenisTertib ?? null]
      );

      const rekap = {
        tahun: params.tahun,
        jenis_tertib: params.jenisTertib ?? "SEMUA",
        jumlah_laporan_rutin: sumber.rows.filter((r) => r.jenis === "RUTIN").length,
        jumlah_laporan_insidental: sumber.rows.filter((r) => r.jenis === "INSIDENTAL").length,
        sumber_laporan_ids: sumber.rows.map((r) => r.id),
      };

      const judul = `Laporan Tahunan Pengawasan Jasa Konstruksi Tahun ${params.tahun}${params.jenisTertib ? ` (${params.jenisTertib})` : ""}`;
      const ins = await client.query<{ id: string }>(
        `INSERT INTO laporan_pengawasan (
           jenis, jenis_tertib, tahun, periode, judul, ringkasan,
           status, dihasilkan_otomatis, created_by
         ) VALUES ('TAHUNAN', $1, $2, 'TAHUNAN', $3, $4, 'TERVERIFIKASI', TRUE, $5)
         RETURNING id`,
        [
          params.jenisTertib ?? null,
          params.tahun,
          judul,
          JSON.stringify(rekap),
          params.adminUserId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: params.adminUserId,
        petugasId: params.petugasId,
        aksi: "GENERATE_LAPORAN_TAHUNAN_OTOMATIS",
        entitas: "laporan_pengawasan",
        entitasId: ins.rows[0].id,
        nilaiBaru: rekap,
        ip: params.ip,
      });

      return { id: ins.rows[0].id, judul, ringkasan: rekap };
    }
  );
}
