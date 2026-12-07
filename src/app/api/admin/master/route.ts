import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const data = await withTx({ role: "ADMIN_DINAS", userId: session.userId }, async (client) => {
    const wilayah = await client.query("SELECT provinsi, kabupaten FROM konfigurasi_wilayah WHERE id = 1");
    const tahun = await client.query("SELECT * FROM konfigurasi_tahun ORDER BY tahun DESC");
    const sumberDana = await client.query("SELECT * FROM master_sumber_dana ORDER BY aktif DESC, nama");
    const jenisKontrak = await client.query("SELECT * FROM master_jenis_kontrak ORDER BY aktif DESC, nama");
    const kualifikasi = await client.query("SELECT * FROM master_kualifikasi_usaha ORDER BY aktif DESC, nama");
    const kategoriPeraturan = await client.query("SELECT * FROM master_kategori_peraturan ORDER BY aktif DESC, kode");
    const metodePelatihan = await client.query("SELECT * FROM master_metode_pelatihan ORDER BY aktif DESC, kode");
    const libur = await client.query("SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal, keterangan FROM hari_libur ORDER BY tanggal DESC");
    const simak = await client.query("SELECT * FROM simak_definisi ORDER BY kode");
    return {
      wilayah: wilayah.rows[0],
      tahun: tahun.rows,
      sumber_dana: sumberDana.rows,
      jenis_kontrak: jenisKontrak.rows,
      kualifikasi_usaha: kualifikasi.rows,
      kategori_peraturan: kategoriPeraturan.rows,
      metode_pelatihan: metodePelatihan.rows,
      hari_libur: libur.rows,
      simak_definisi: simak.rows,
    };
  });
  return ok(data);
});

const masterActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("ADD_HOLIDAY"),
    tanggal: z.string().date("Format tanggal harus YYYY-MM-DD yang valid"),
    keterangan: z.string().trim().min(2).max(200),
    petugas_id: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal("DELETE_HOLIDAY"),
    tanggal: z.string().date("Format tanggal harus YYYY-MM-DD yang valid"),
    petugas_id: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal("UPSERT_TAHUN"),
    tahun: z.coerce.number().int().min(2000).max(2100),
    aktif: z.boolean().default(true),
    kecelakaan_nihil: z.boolean().optional(),
    kecelakaan_nihil_catatan: z.string().trim().max(500).optional().nullable(),
    petugas_id: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal("UPDATE_WILAYAH"),
    provinsi: z.string().trim().min(2).max(100),
    kabupaten: z.string().trim().min(2).max(100),
    petugas_id: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal("UPSERT_SUMBER_DANA"),
    kode: z.string().trim().min(1).max(50),
    nama: z.string().trim().min(2).max(150),
    dalam_kewenangan_kabupaten: z.boolean().default(true),
    aktif: z.boolean().default(true),
    petugas_id: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal("UPSERT_JENIS_KONTRAK"),
    kode: z.string().trim().min(1).max(50),
    nama: z.string().trim().min(2).max(150),
    aktif: z.boolean().default(true),
    petugas_id: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal("UPSERT_KUALIFIKASI"),
    kode: z.string().trim().min(1).max(50),
    nama: z.string().trim().min(2).max(150),
    dalam_kewenangan_kabupaten: z.boolean().default(true),
    aktif: z.boolean().default(true),
    petugas_id: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal("UPSERT_KATEGORI_PERATURAN"),
    kode: z.string().trim().min(1).max(50),
    nama: z.string().trim().min(2).max(150),
    aktif: z.boolean().default(true),
    petugas_id: z.string().uuid().optional(),
  }),
  z.object({
    type: z.literal("UPSERT_METODE_PELATIHAN"),
    kode: z.string().trim().min(1).max(50),
    nama: z.string().trim().min(2).max(150),
    aktif: z.boolean().default(true),
    petugas_id: z.string().uuid().optional(),
  }),
]);

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = masterActionSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const res = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      if (body.type === "ADD_HOLIDAY") {
        await client.query(
          `INSERT INTO hari_libur (tanggal, keterangan, created_by)
           VALUES ($1::date, $2, $3)
           ON CONFLICT (tanggal) DO UPDATE SET keterangan = EXCLUDED.keterangan`,
          [body.tanggal, body.keterangan, session.userId]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPSERT_HARI_LIBUR",
          entitas: "hari_libur",
          nilaiBaru: { tanggal: body.tanggal, keterangan: body.keterangan },
          ip,
        });
        return { tanggal: body.tanggal };
      }

      if (body.type === "DELETE_HOLIDAY") {
        const del = await client.query("DELETE FROM hari_libur WHERE tanggal = $1::date", [
          body.tanggal,
        ]);
        if (del.rowCount === 0) {
          throw new NotFoundError("Hari libur tidak ditemukan");
        }
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "DELETE_HARI_LIBUR",
          entitas: "hari_libur",
          nilaiBaru: { tanggal: body.tanggal },
          ip,
        });
        return { deleted: body.tanggal };
      }

      if (body.type === "UPDATE_WILAYAH") {
        await client.query(
          `UPDATE konfigurasi_wilayah SET provinsi = $1, kabupaten = $2, updated_at = NOW() WHERE id = 1`,
          [body.provinsi, body.kabupaten]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_WILAYAH",
          entitas: "konfigurasi_wilayah",
          nilaiBaru: { provinsi: body.provinsi, kabupaten: body.kabupaten },
          ip,
        });
        return { provinsi: body.provinsi, kabupaten: body.kabupaten };
      }

      if (body.type === "UPSERT_SUMBER_DANA") {
        const upRes = await client.query<{ id: string; kode: string; nama: string }>(
          `INSERT INTO master_sumber_dana (kode, nama, dalam_kewenangan_kabupaten, aktif)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (kode) DO UPDATE
           SET nama = EXCLUDED.nama,
               dalam_kewenangan_kabupaten = EXCLUDED.dalam_kewenangan_kabupaten,
               aktif = EXCLUDED.aktif,
               updated_at = NOW()
           RETURNING id, kode, nama`,
          [body.kode, body.nama, body.dalam_kewenangan_kabupaten, body.aktif]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPSERT_SUMBER_DANA",
          entitas: "master_sumber_dana",
          nilaiBaru: { kode: body.kode, nama: body.nama, aktif: body.aktif },
          ip,
        });
        return upRes.rows[0];
      }

      if (body.type === "UPSERT_JENIS_KONTRAK") {
        await client.query(
          `INSERT INTO master_jenis_kontrak (kode, nama, aktif)
           VALUES ($1, $2, $3)
           ON CONFLICT (kode) DO UPDATE
           SET nama = EXCLUDED.nama, aktif = EXCLUDED.aktif, updated_at = NOW()`,
          [body.kode, body.nama, body.aktif]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPSERT_JENIS_KONTRAK",
          entitas: "master_jenis_kontrak",
          nilaiBaru: { kode: body.kode, nama: body.nama, aktif: body.aktif },
          ip,
        });
        return { kode: body.kode };
      }

      if (body.type === "UPSERT_KUALIFIKASI") {
        await client.query(
          `INSERT INTO master_kualifikasi_usaha (kode, nama, dalam_kewenangan_kabupaten, aktif)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (kode) DO UPDATE
           SET nama = EXCLUDED.nama,
               dalam_kewenangan_kabupaten = EXCLUDED.dalam_kewenangan_kabupaten,
               aktif = EXCLUDED.aktif`,
          [body.kode, body.nama, body.dalam_kewenangan_kabupaten, body.aktif]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPSERT_KUALIFIKASI",
          entitas: "master_kualifikasi_usaha",
          nilaiBaru: { kode: body.kode, nama: body.nama, aktif: body.aktif },
          ip,
        });
        return { kode: body.kode };
      }

      if (body.type === "UPSERT_KATEGORI_PERATURAN") {
        await client.query(
          `INSERT INTO master_kategori_peraturan (kode, nama, aktif)
           VALUES ($1, $2, $3)
           ON CONFLICT (kode) DO UPDATE SET nama = EXCLUDED.nama, aktif = EXCLUDED.aktif`,
          [body.kode, body.nama, body.aktif]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPSERT_KATEGORI_PERATURAN",
          entitas: "master_kategori_peraturan",
          nilaiBaru: { kode: body.kode, nama: body.nama, aktif: body.aktif },
          ip,
        });
        return { kode: body.kode };
      }

      if (body.type === "UPSERT_METODE_PELATIHAN") {
        await client.query(
          `INSERT INTO master_metode_pelatihan (kode, nama, aktif)
           VALUES ($1, $2, $3)
           ON CONFLICT (kode) DO UPDATE SET nama = EXCLUDED.nama, aktif = EXCLUDED.aktif`,
          [body.kode, body.nama, body.aktif]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPSERT_METODE_PELATIHAN",
          entitas: "master_metode_pelatihan",
          nilaiBaru: { kode: body.kode, nama: body.nama, aktif: body.aktif },
          ip,
        });
        return { kode: body.kode };
      }

      if (body.kecelakaan_nihil === true) {
        const acc = await client.query<{ id: string }>(
          `SELECT id FROM kecelakaan
           WHERE deleted_at IS NULL
             AND EXTRACT(YEAR FROM waktu AT TIME ZONE 'Asia/Jakarta')::int = $1
           LIMIT 1`,
          [body.tahun]
        );
        if ((acc.rowCount ?? 0) > 0) {
          throw new ConflictError(
            `Tahun ${body.tahun} sudah memiliki catatan kecelakaan konstruksi sehingga tidak dapat ditandai kecelakaan nihil`
          );
        }
      }

      await client.query(
        `INSERT INTO konfigurasi_tahun (
           tahun, aktif, kecelakaan_nihil, kecelakaan_nihil_catatan,
           kecelakaan_nihil_oleh_petugas_id, kecelakaan_nihil_at
         ) VALUES ($1, $2, COALESCE($3, FALSE), $4, CASE WHEN $3 IS TRUE THEN $5 ELSE NULL END, CASE WHEN $3 IS TRUE THEN NOW() ELSE NULL END)
         ON CONFLICT (tahun) DO UPDATE SET
           aktif = EXCLUDED.aktif,
           kecelakaan_nihil = COALESCE($3, konfigurasi_tahun.kecelakaan_nihil),
           kecelakaan_nihil_catatan = CASE WHEN $6::boolean THEN $4 ELSE konfigurasi_tahun.kecelakaan_nihil_catatan END,
           kecelakaan_nihil_oleh_petugas_id = CASE WHEN $3 IS TRUE THEN $5 WHEN $3 IS FALSE THEN NULL ELSE konfigurasi_tahun.kecelakaan_nihil_oleh_petugas_id END,
           kecelakaan_nihil_at = CASE WHEN $3 IS TRUE THEN NOW() WHEN $3 IS FALSE THEN NULL ELSE konfigurasi_tahun.kecelakaan_nihil_at END,
           updated_at = NOW()`,
        [
          body.tahun,
          body.aktif,
          body.kecelakaan_nihil ?? null,
          body.kecelakaan_nihil_catatan ?? null,
          petugasId,
          body.kecelakaan_nihil_catatan !== undefined,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "UPSERT_KONFIGURASI_TAHUN",
        entitas: "konfigurasi_tahun",
        nilaiBaru: body,
        ip,
      });
      return { tahun: body.tahun };
    }
  );
  return ok(res);
});
