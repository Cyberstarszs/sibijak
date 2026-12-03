import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { httpUrlSchema, parseOptionalYearParam, stripDangerousKeys } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));

  const data = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query(
        `SELECT * FROM profil_opd
         WHERE deleted_at IS NULL AND ($1::int IS NULL OR tahun = $1)
         ORDER BY tahun DESC`,
        [tahunNum]
      );
      return { items: res.rows };
    }
  );
  return ok(data);
});

const upsertSchema = z.object({
  tahun: z.coerce.number().int().min(2000).max(2100),
  tipe_opd: z.string().trim().min(1),
  kategori: z.string().trim().min(1),
  bidang: z.string().trim().min(1),
  seksi: z.string().trim().min(1),
  level_suburusan: z.string().trim().min(1),
  alamat: z.string().trim().min(3),
  telepon: z.string().trim().min(5),
  email: z.string().email(),
  website: z.union([httpUrlSchema, z.literal("")]).optional().nullable(),
  jumlah_pns: z.coerce.number().int().min(0),
  pejabat_manajerial: z.coerce.number().int().min(0),
  pejabat_fungsional: z.coerce.number().int().min(0),
  jumlah_p3k: z.coerce.number().int().min(0),
  jumlah_non_asn: z.coerce.number().int().min(0),
  data_pendukung: z.record(z.unknown()).default({}),
  pelaksanaan_pengawasan: z.record(z.unknown()).default({}),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = upsertSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const peringatan =
    body.pejabat_manajerial + body.pejabat_fungsional > body.jumlah_pns
      ? "Peringatan: jumlah pejabat manajerial + fungsional melebihi jumlah PNS"
      : null;

  const saved = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO profil_opd (
           tahun, tipe_opd, kategori, bidang, seksi, level_suburusan,
           alamat, telepon, email, website, jumlah_pns, pejabat_manajerial,
           pejabat_fungsional, jumlah_p3k, jumlah_non_asn,
           data_pendukung, pelaksanaan_pengawasan, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (tahun) WHERE deleted_at IS NULL
         DO UPDATE SET
           tipe_opd = EXCLUDED.tipe_opd,
           kategori = EXCLUDED.kategori,
           bidang = EXCLUDED.bidang,
           seksi = EXCLUDED.seksi,
           level_suburusan = EXCLUDED.level_suburusan,
           alamat = EXCLUDED.alamat,
           telepon = EXCLUDED.telepon,
           email = EXCLUDED.email,
           website = EXCLUDED.website,
           jumlah_pns = EXCLUDED.jumlah_pns,
           pejabat_manajerial = EXCLUDED.pejabat_manajerial,
           pejabat_fungsional = EXCLUDED.pejabat_fungsional,
           jumlah_p3k = EXCLUDED.jumlah_p3k,
           jumlah_non_asn = EXCLUDED.jumlah_non_asn,
           data_pendukung = EXCLUDED.data_pendukung,
           pelaksanaan_pengawasan = EXCLUDED.pelaksanaan_pengawasan,
           updated_at = NOW(),
           updated_by = $18,
           version = profil_opd.version + 1
         RETURNING id`,
        [
          body.tahun,
          body.tipe_opd,
          body.kategori,
          body.bidang,
          body.seksi,
          body.level_suburusan,
          body.alamat,
          body.telepon,
          body.email,
          body.website ?? null,
          body.jumlah_pns,
          body.pejabat_manajerial,
          body.pejabat_fungsional,
          body.jumlah_p3k,
          body.jumlah_non_asn,
          JSON.stringify(stripDangerousKeys(body.data_pendukung)),
          JSON.stringify(stripDangerousKeys(body.pelaksanaan_pengawasan)),
          session.userId,
        ]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "UPSERT_PROFIL_OPD",
        entitas: "profil_opd",
        entitasId: res.rows[0].id,
        nilaiBaru: { tahun: body.tahun },
        ip,
      });

      return { id: res.rows[0].id, peringatan };
    }
  );

  return ok(saved);
});
