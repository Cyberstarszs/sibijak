import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin, requireAdminOrVerifiedPublik } from "@/lib/auth";
import { evaluateDeadlinesIdempotent, wibEndOfDay } from "@/lib/deadline";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const url = new URL(req.url);
  const jenisTertib = url.searchParams.get("jenis_tertib") || null;
  const statusFilter = url.searchParams.get("status") || null;
  const tahunParam = url.searchParams.get("tahun");
  const tahunNum = tahunParam && /^\d{4}$/.test(tahunParam) ? Number(tahunParam) : null;

  if (session.role === "ADMIN_DINAS") {
    await withTx({ role: "SYSTEM", userId: session.userId }, async (c) => {
      await evaluateDeadlinesIdempotent(c);
    });
  }

  const data = await withTx(
    {
      role: session.role,
      userId: session.userId,
      pemohonId: session.pemohonId,
    },
    async (client) => {
      const itemsRes = await client.query<{
        id: string;
        simak_isian_id: string;
        objek_id: string;
        objek_nama: string;
        objek_tipe: string;
        pemohon_nama: string | null;
        kode_simak: string;
        jenis_tertib: string;
        tanggal_pengawasan: string | null;
        tahun_pengawasan: number | null;
        uraian: string;
        tindakan: string;
        tenggat: string;
        status: string;
        created_at: string;
        tindak_lanjut: Array<{
          id: string;
          versi: number;
          uraian: string;
          file_id: string | null;
          file_nama: string | null;
          status_verifikasi: string;
          alasan_tolak: string | null;
          created_at: string;
        }>;
      }>(
        `SELECT r.id, r.simak_isian_id, r.objek_id,
                o.nama AS objek_nama, o.tipe AS objek_tipe, pem.nama AS pemohon_nama,
                sd.kode AS kode_simak, sd.jenis_tertib,
                si.tanggal_pengawasan::text AS tanggal_pengawasan,
                EXTRACT(YEAR FROM COALESCE(si.tanggal_pengawasan::timestamptz, r.created_at) AT TIME ZONE 'Asia/Jakarta')::int AS tahun_pengawasan,
                r.uraian, r.tindakan, r.tenggat, r.status, r.created_at,
                COALESCE(
                  (SELECT json_agg(
                     json_build_object(
                       'id', tl.id,
                       'versi', tl.versi,
                       'uraian', tl.uraian,
                       'file_id', tl.file_id,
                       'file_nama', f.nama_asli,
                       'status_verifikasi', tl.status_verifikasi,
                       'alasan_tolak', tl.alasan_tolak,
                       'created_at', tl.created_at
                     ) ORDER BY tl.versi DESC, tl.created_at DESC
                   )
                   FROM tindak_lanjut tl
                   LEFT JOIN file f ON f.id = tl.file_id AND f.deleted_at IS NULL
                   WHERE tl.rekomendasi_id = r.id AND tl.deleted_at IS NULL),
                  '[]'::json
                ) AS tindak_lanjut
         FROM rekomendasi r
         JOIN simak_isian si ON si.id = r.simak_isian_id AND si.deleted_at IS NULL
         JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         JOIN objek o ON o.id = r.objek_id AND o.deleted_at IS NULL
         LEFT JOIN pemohon pem ON pem.id = o.pemohon_id AND pem.deleted_at IS NULL
         WHERE r.deleted_at IS NULL
           AND ($4::boolean = FALSE OR r.status <> 'DRAFT')
           AND ($1::text IS NULL OR sd.jenis_tertib = $1)
           AND ($2::text IS NULL OR r.status = $2)
           AND ($3::int IS NULL OR EXTRACT(YEAR FROM COALESCE(si.tanggal_pengawasan::timestamptz, r.created_at) AT TIME ZONE 'Asia/Jakarta')::int = $3)
         ORDER BY
           CASE r.status
             WHEN 'LEWAT_TENGGAT' THEN 0
             WHEN 'MENUNGGU_TINDAK_LANJUT' THEN 1
             WHEN 'DRAFT' THEN 2
             ELSE 3
           END,
           r.tenggat ASC`,
        [jenisTertib, statusFilter, tahunNum, session.role === "PUBLIK"]
      );

      const allRes = await client.query<{
        status: string;
        pending_tl: number;
      }>(
        `SELECT r.status,
                (SELECT COUNT(*)::int FROM tindak_lanjut tl
                 WHERE tl.rekomendasi_id = r.id
                   AND tl.deleted_at IS NULL
                   AND tl.status_verifikasi = 'MENUNGGU_VERIFIKASI') AS pending_tl
         FROM rekomendasi r
         JOIN simak_isian si ON si.id = r.simak_isian_id AND si.deleted_at IS NULL
         JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
         JOIN objek o ON o.id = r.objek_id AND o.deleted_at IS NULL
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         WHERE r.deleted_at IS NULL
           AND ($3::boolean = FALSE OR r.status <> 'DRAFT')
           AND ($1::text IS NULL OR sd.jenis_tertib = $1)
           AND ($2::int IS NULL OR EXTRACT(YEAR FROM COALESCE(si.tanggal_pengawasan::timestamptz, r.created_at) AT TIME ZONE 'Asia/Jakarta')::int = $2)`,
        [jenisTertib, tahunNum, session.role === "PUBLIK"]
      );

      const kartu = {
        total: allRes.rows.length,
        menunggu: allRes.rows.filter((x) => x.status === "MENUNGGU_TINDAK_LANJUT").length,
        selesai: allRes.rows.filter((x) => x.status === "SELESAI").length,
        lewat_tenggat: allRes.rows.filter((x) => x.status === "LEWAT_TENGGAT").length,
        pending_bukti: allRes.rows.reduce((sum, x) => sum + (x.pending_tl ?? 0), 0),
      };

      return { kartu, items: itemsRes.rows };
    }
  );

  return ok(data);
});

const createSchema = z.object({
  simak_isian_id: uuidSchema,
  uraian: z.string().trim().min(10, "Uraian temuan minimal 10 karakter"),
  tindakan: z.string().trim().min(10, "Tindakan perbaikan minimal 10 karakter"),
  tenggat: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tenggat YYYY-MM-DD"),
  sampaikan_langsung: z.boolean().default(true),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const created = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const isianRes = await client.query<{
        id: string;
        status_verifikasi: string;
        objek_id: string;
        objek_nama: string;
        kode_simak: string;
        jenis_tertib: string;
      }>(
        `SELECT si.id, si.status_verifikasi, ps.objek_id, o.nama AS objek_nama,
                sd.kode AS kode_simak, sd.jenis_tertib
         FROM simak_isian si
         JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
         JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         WHERE si.id = $1 AND si.deleted_at IS NULL
         FOR SHARE OF si`,
        [body.simak_isian_id]
      );
      if (isianRes.rowCount === 0) {
        throw new NotFoundError("Isian Daftar Simak tidak ditemukan");
      }
      const isian = isianRes.rows[0];
      if (isian.status_verifikasi !== "TERVERIFIKASI") {
        throw new ValidationError(
          "INV-11: Rekomendasi hanya dapat diterbitkan dari Daftar Simak yang sudah TERVERIFIKASI"
        );
      }

      const status = body.sampaikan_langsung ? "MENUNGGU_TINDAK_LANJUT" : "DRAFT";
      const tenggatTs = wibEndOfDay(body.tenggat);

      const ins = await client.query<{ id: string }>(
        `INSERT INTO rekomendasi (
           simak_isian_id, objek_id, uraian, tindakan, tenggat, status, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [
          isian.id,
          isian.objek_id,
          body.uraian,
          body.tindakan,
          tenggatTs,
          status,
          session.userId,
        ]
      );
      const rekomId = ins.rows[0].id;

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "CREATE_REKOMENDASI",
        entitas: "rekomendasi",
        entitasId: rekomId,
        nilaiBaru: {
          simak_isian_id: isian.id,
          objek_id: isian.objek_id,
          status,
          tenggat: body.tenggat,
        },
        ip,
      });

      if (status === "MENUNGGU_TINDAK_LANJUT") {
        const targets = await client.query<{ user_id: string }>(
          `SELECT DISTINCT u.id AS user_id
           FROM objek o
           LEFT JOIN paket_pekerjaan pk ON pk.objek_id = o.id AND pk.deleted_at IS NULL
           JOIN pemohon pem ON pem.id IN (o.pemohon_id, pk.pengguna_jasa_pemohon_id, pk.penyedia_pemohon_id) AND pem.deleted_at IS NULL
           JOIN users u ON u.id = pem.user_id AND u.deleted_at IS NULL AND u.status_akun = 'AKTIF'
           WHERE o.id = $1 AND o.deleted_at IS NULL`,
          [isian.objek_id]
        );
        for (const t of targets.rows) {
          await client.query(
            `INSERT INTO notifikasi (user_id, jenis, judul, isi, tautan)
             VALUES ($1, 'REKOMENDASI_BARU', $2, $3, '/portal/tindak-lanjut')`,
            [
              t.user_id,
              `Rekomendasi Perbaikan Simak ${isian.kode_simak}`,
              `${isian.objek_nama}: ${body.tindakan.slice(0, 140)} (tenggat ${body.tenggat})`,
            ]
          );
        }
      }

      return { id: rekomId, status };
    }
  );

  return ok(created, 201);
});
