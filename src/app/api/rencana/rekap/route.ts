import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { toWibDateString } from "@/lib/deadline";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

const MODUL_ENUM = z.enum(["SDM", "TIMELINE", "ANGGARAN", "PEMETAAN", "TARGET"]);

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const modulParam = url.searchParams.get("modul");
  const statusParam = url.searchParams.get("status");
  const modul = modulParam ? MODUL_ENUM.parse(modulParam) : null;

  const data = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const wil = await client.query<{ provinsi: string; kabupaten: string }>(
        "SELECT provinsi, kabupaten FROM konfigurasi_wilayah WHERE id = 1"
      );
      const wilayah = wil.rows[0] ?? {
        provinsi: "Jawa Timur",
        kabupaten: "Kabupaten Pamekasan",
      };

      const rows = await client.query(
        `SELECT pr.*, f.nama_asli AS file_nama
         FROM perencanaan_rekap_tahunan pr
         LEFT JOIN file f ON f.id = pr.file_id AND f.deleted_at IS NULL
         WHERE pr.deleted_at IS NULL
           AND ($1::text IS NULL OR pr.modul = $1)
           AND ($2::text IS NULL OR pr.status_verifikasi = $2)
         ORDER BY pr.tahun DESC, pr.modul ASC`,
        [modul, statusParam || null]
      );

      // Agregasi anggaran 5 tahun terakhir dari rekap anggaran & total pagu rencana pengawasan
      const currentYear = Number(toWibDateString(new Date()).slice(0, 4));
      const startYear = currentYear - 4;
      const rekapAng = await client.query<{ tahun: number; jumlah_anggaran: string }>(
        `SELECT tahun, jumlah_anggaran::text
         FROM perencanaan_rekap_tahunan
         WHERE deleted_at IS NULL
           AND modul = 'ANGGARAN'
           AND tahun BETWEEN $1 AND $2`,
        [startYear, currentYear]
      );
      const rencanaAng = await client.query<{ tahun: number; total_pagu: string }>(
        `SELECT tahun, COALESCE(SUM(anggaran_pagu), 0)::text AS total_pagu
         FROM rencana
         WHERE deleted_at IS NULL
           AND tahun BETWEEN $1 AND $2
         GROUP BY tahun`,
        [startYear, currentYear]
      );

      const rekapMap = new Map(rekapAng.rows.map((r) => [r.tahun, Number(r.jumlah_anggaran)]));
      const rencanaMap = new Map(rencanaAng.rows.map((r) => [r.tahun, Number(r.total_pagu)]));
      const anggaran5Tahun: Array<{ tahun: number; nilai: number }> = [];
      for (let y = startYear; y <= currentYear; y++) {
        const val = rekapMap.has(y) ? (rekapMap.get(y) ?? 0) : (rencanaMap.get(y) ?? 0);
        anggaran5Tahun.push({ tahun: y, nilai: val });
      }

      return {
        wilayah,
        items: rows.rows,
        anggaran_5_tahun: anggaran5Tahun,
      };
    }
  );
  return ok(data);
});

const upsertSchema = z.object({
  tahun: z.coerce.number().int().min(2000).max(2100),
  modul: MODUL_ENUM,
  jumlah_sdm: z.coerce.number().int().min(0).optional().nullable(),
  jumlah_anggaran: z.coerce.number().min(0).optional().nullable(),
  target_usaha: z.coerce.number().int().min(0).default(0),
  target_penyelenggaraan: z.coerce.number().int().min(0).default(0),
  target_pemanfaatan: z.coerce.number().int().min(0).default(0),
  file_id: uuidSchema.optional().nullable(),
  catatan: z.string().trim().optional().nullable(),
  verifikasi_langsung: z.boolean().default(false),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = upsertSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const res = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      if (body.file_id) {
        const fCheck = await client.query<{ id: string }>(
          "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
          [body.file_id]
        );
        if (fCheck.rowCount === 0) throw new NotFoundError("Berkas rekap tidak ditemukan");
      }
      const status = body.verifikasi_langsung ? "TERVERIFIKASI" : "DRAFT";
      await client.query("SELECT pg_advisory_xact_lock(hashtext('rekap:' || $1 || ':' || $2))", [
        String(body.tahun),
        body.modul,
      ]);
      const existing = await client.query<{ id: string; status_verifikasi: string }>(
        `SELECT id, status_verifikasi FROM perencanaan_rekap_tahunan
         WHERE tahun = $1 AND modul = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [body.tahun, body.modul]
      );

      let recordId: string;
      if (existing.rowCount && existing.rowCount > 0) {
        if (existing.rows[0].status_verifikasi === "TERVERIFIKASI") {
          throw new ConflictError(
            "Data rekap tahun ini sudah TERVERIFIKASI; buka ke Draf terlebih dahulu sebelum mengubah"
          );
        }
        recordId = existing.rows[0].id;
        await client.query(
          `UPDATE perencanaan_rekap_tahunan
           SET jumlah_sdm = CASE WHEN $11 THEN $1 ELSE jumlah_sdm END,
               jumlah_anggaran = CASE WHEN $12 THEN $2 ELSE jumlah_anggaran END,
               target_usaha = $3,
               target_penyelenggaraan = $4,
               target_pemanfaatan = $5,
               file_id = CASE WHEN $13 THEN $6 ELSE file_id END,
               catatan = CASE WHEN $14 THEN $7 ELSE catatan END,
               status_verifikasi = $8,
               updated_at = NOW(),
               updated_by = $9
           WHERE id = $10`,
          [
            body.jumlah_sdm ?? null,
            body.jumlah_anggaran ?? null,
            body.target_usaha,
            body.target_penyelenggaraan,
            body.target_pemanfaatan,
            body.file_id ?? null,
            body.catatan ?? null,
            status,
            session.userId,
            recordId,
            body.jumlah_sdm !== undefined,
            body.jumlah_anggaran !== undefined,
            body.file_id !== undefined,
            body.catatan !== undefined,
          ]
        );
      } else {
        const ins = await client.query<{ id: string }>(
          `INSERT INTO perencanaan_rekap_tahunan (
             tahun, modul, jumlah_sdm, jumlah_anggaran,
             target_usaha, target_penyelenggaraan, target_pemanfaatan,
             file_id, catatan, status_verifikasi, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           RETURNING id`,
          [
            body.tahun,
            body.modul,
            body.jumlah_sdm ?? null,
            body.jumlah_anggaran ?? null,
            body.target_usaha,
            body.target_penyelenggaraan,
            body.target_pemanfaatan,
            body.file_id ?? null,
            body.catatan ?? null,
            status,
            session.userId,
          ]
        );
        recordId = ins.rows[0].id;
      }

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "UPSERT_PERENCANAAN_REKAP",
        entitas: "perencanaan_rekap_tahunan",
        entitasId: recordId,
        nilaiBaru: body,
        ip,
      });

      return { id: recordId, status_verifikasi: status };
    }
  );
  return ok(res, 201);
});

const patchSchema = z.object({
  id: uuidSchema,
  status_verifikasi: z.enum(["DRAFT", "TERVERIFIKASI"]),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = patchSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const res = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const cur = await client.query<{ status_verifikasi: string }>(
        "SELECT status_verifikasi FROM perencanaan_rekap_tahunan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [body.id]
      );
      if (cur.rowCount === 0) throw new NotFoundError("Data rekap perencanaan tidak ditemukan");
      await client.query(
        `UPDATE perencanaan_rekap_tahunan
         SET status_verifikasi = $1, updated_at = NOW(), updated_by = $2
         WHERE id = $3 AND deleted_at IS NULL`,
        [body.status_verifikasi, session.userId, body.id]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: `VERIFY_PERENCANAAN_REKAP_${body.status_verifikasi}`,
        entitas: "perencanaan_rekap_tahunan",
        entitasId: body.id,
        nilaiLama: { status_verifikasi: cur.rows[0].status_verifikasi },
        nilaiBaru: { status_verifikasi: body.status_verifikasi },
        ip,
      });
      return { id: body.id, status_verifikasi: body.status_verifikasi };
    }
  );
  return ok(res);
});

export const DELETE = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const id = uuidSchema.parse(url.searchParams.get("id"));
  const petugasId = getPetugasIdFromReq(req);

  const res = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const cur = await client.query<{ status_verifikasi: string }>(
        "SELECT status_verifikasi FROM perencanaan_rekap_tahunan WHERE id = $1 AND deleted_at IS NULL",
        [id]
      );
      if (cur.rowCount === 0) throw new NotFoundError("Data rekap perencanaan tidak ditemukan");
      if (cur.rows[0].status_verifikasi === "TERVERIFIKASI") {
        throw new ConflictError("Data yang sudah TERVERIFIKASI tidak dapat dihapus; ubah ke Draf terlebih dahulu");
      }

      await client.query(
        "UPDATE perencanaan_rekap_tahunan SET deleted_at = NOW(), updated_by = $1 WHERE id = $2",
        [session.userId, id]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "DELETE_PERENCANAAN_REKAP",
        entitas: "perencanaan_rekap_tahunan",
        entitasId: id,
        ip,
      });
      return { deleted: true };
    }
  );
  return ok(res);
});
