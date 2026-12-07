import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { blindIndex, encryptSensitive } from "@/lib/crypto";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { normalizeDigitsId, validateNikDigits } from "@/lib/registration-validation";
import { uuidSchema } from "@/lib/validation";

function maskNik(nik?: string | null): string | null {
  if (!nik) return null;
  const clean = nik.replace(/\s+/g, "");
  if (clean.length < 8) return "****";
  return `${clean.slice(0, 6)}******${clean.slice(-4)}`;
}

export const GET = withApiHandler(async (req) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const url = new URL(req.url);
  const rawPemohonId = url.searchParams.get("pemohon_id");
  const filterPemohonId = rawPemohonId ? uuidSchema.parse(rawPemohonId) : null;
  const filterStatus = url.searchParams.get("status") || null;

  const items = await withTx(
    {
      role: session.role,
      userId: session.userId,
      pemohonId: session.pemohonId,
    },
    async (client) => {
      const sdmRes = await client.query<{
        id: string;
        pemohon_id: string;
        perusahaan_nama: string;
        nama: string;
        nik_masked: string | null;
        jenis_kelamin: string;
        jabatan_kerja: string;
        pendidikan: string | null;
        telepon: string | null;
        status_verifikasi: string;
        alasan_tolak: string | null;
        created_at: string;
      }>(
        `SELECT s.id, s.pemohon_id, p.nama AS perusahaan_nama, s.nama, s.nik_masked,
                s.jenis_kelamin, s.jabatan_kerja, s.pendidikan, s.telepon,
                s.status_verifikasi, s.alasan_tolak, s.created_at
         FROM pemohon_sdm s
         JOIN pemohon p ON p.id = s.pemohon_id AND p.deleted_at IS NULL
         WHERE s.deleted_at IS NULL
           AND ($1::uuid IS NULL OR s.pemohon_id = $1)
           AND ($2::text IS NULL OR s.status_verifikasi = $2)
         ORDER BY CASE WHEN s.status_verifikasi = 'MENUNGGU_VERIFIKASI' THEN 0 ELSE 1 END, s.created_at DESC`,
        [filterPemohonId, filterStatus]
      );

      const sdmIds = sdmRes.rows.map((r) => r.id);
      const certMap = new Map<string, Array<{
        id: string;
        sdm_id: string;
        jenis_sertifikat: string;
        nomor_sertifikat: string;
        klasifikasi: string;
        subklasifikasi: string | null;
        jenjang: string | null;
        penerbit: string | null;
        tanggal_terbit: string | null;
        tanggal_berlaku: string | null;
        file_id: string | null;
        file_nama: string | null;
        status_verifikasi: string;
        alasan_tolak: string | null;
      }>>();

      if (sdmIds.length > 0) {
        const certsRes = await client.query<{
          id: string;
          sdm_id: string;
          jenis_sertifikat: string;
          nomor_sertifikat: string;
          klasifikasi: string;
          subklasifikasi: string | null;
          jenjang: string | null;
          penerbit: string | null;
          tanggal_terbit: string | null;
          tanggal_berlaku: string | null;
          file_id: string | null;
          file_nama: string | null;
          status_verifikasi: string;
          alasan_tolak: string | null;
        }>(
          `SELECT sc.id, sc.sdm_id, sc.jenis_sertifikat, sc.nomor_sertifikat,
                  sc.klasifikasi, sc.subklasifikasi, sc.jenjang, sc.penerbit,
                  sc.tanggal_terbit::text, sc.tanggal_berlaku::text,
                  sc.file_id, f.nama_asli AS file_nama,
                  sc.status_verifikasi, sc.alasan_tolak
           FROM pemohon_sdm_sertifikat sc
           LEFT JOIN file f ON f.id = sc.file_id AND f.deleted_at IS NULL
           WHERE sc.sdm_id = ANY($1::uuid[]) AND sc.deleted_at IS NULL
           ORDER BY sc.created_at DESC`,
          [sdmIds]
        );
        for (const c of certsRes.rows) {
          const list = certMap.get(c.sdm_id) ?? [];
          list.push(c);
          certMap.set(c.sdm_id, list);
        }
      }

      return sdmRes.rows.map((s) => ({
        ...s,
        sertifikat: certMap.get(s.id) ?? [],
      }));
    }
  );

  return ok({ items });
});

const createSdmSchema = z.object({
  pemohon_id: uuidSchema.optional(),
  nama: z.string().trim().min(2),
  nik: z
    .string()
    .trim()
    .transform((v) => normalizeDigitsId(v))
    .superRefine((val, ctx) => {
      if (!val) return;
      const err = validateNikDigits(val);
      if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    })
    .optional()
    .nullable(),
  jenis_kelamin: z.enum(["L", "P"]).default("L"),
  jabatan_kerja: z.string().trim().min(2),
  pendidikan: z.string().trim().optional().nullable(),
  telepon: z.string().trim().optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const body = createSdmSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const ownerPemohonId =
    session.role === "PUBLIK" ? session.pemohonId! : body.pemohon_id;
  if (!ownerPemohonId) {
    throw new ValidationError("Perusahaan (pemohon_id) wajib dipilih");
  }

  const isAdmin = session.role === "ADMIN_DINAS";
  const initialStatus = isAdmin ? "TERVERIFIKASI" : "MENUNGGU_VERIFIKASI";
  const nikEnc = body.nik ? encryptSensitive(body.nik) : null;
  const nikHash = body.nik ? blindIndex(body.nik) : null;
  const nikMasked = maskNik(body.nik);

  const created = await withTx(
    {
      role: session.role,
      userId: session.userId,
      pemohonId: session.pemohonId,
    },
    async (client) => {
      if (isAdmin) {
        const pemCheck = await client.query<{ id: string }>(
          "SELECT id FROM pemohon WHERE id = $1 AND deleted_at IS NULL",
          [ownerPemohonId]
        );
        if (pemCheck.rowCount === 0) {
          throw new NotFoundError("Perusahaan (pemohon) tidak ditemukan atau sudah dihapus");
        }
      }
      const res = await client.query<{ id: string }>(
        `INSERT INTO pemohon_sdm (
           pemohon_id, nama, nik_encrypted, nik_hash, nik_masked,
           jenis_kelamin, jabatan_kerja, pendidikan, telepon,
           status_verifikasi, diverifikasi_oleh_petugas_id, diverifikasi_at, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING id`,
        [
          ownerPemohonId,
          body.nama,
          nikEnc,
          nikHash,
          nikMasked,
          body.jenis_kelamin,
          body.jabatan_kerja,
          body.pendidikan ?? null,
          body.telepon ?? null,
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
        aksi: "CREATE_SDM",
        entitas: "pemohon_sdm",
        entitasId: res.rows[0].id,
        nilaiBaru: { nama: body.nama, jabatan_kerja: body.jabatan_kerja, status_verifikasi: initialStatus },
        ip,
      });

      return { id: res.rows[0].id, status_verifikasi: initialStatus };
    }
  );

  return ok(created, 201);
});
