import { z } from "zod";
import { withTx } from "@/db/pool";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";
import { submitOrSaveSimakIsian } from "@/services/supervision.service";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const url = new URL(req.url);
  const rawPermintaanId = url.searchParams.get("permintaan_id");
  const permintaanId = rawPermintaanId ? uuidSchema.parse(rawPermintaanId) : null;

  const items = await withTx(
    { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
    async (client) => {
      const res = await client.query(
        `SELECT si.*, ps.objek_id, sd.id AS simak_definisi_id, sd.kode AS kode_simak,
                COALESCE(
                  (SELECT json_agg(
                     json_build_object(
                       'id', sl.id,
                       'file_id', sl.file_id,
                       'jenis', sl.jenis,
                       'nama_asli', f.nama_asli,
                       'created_at', sl.created_at
                     ) ORDER BY sl.created_at ASC
                   )
                   FROM simak_lampiran sl
                   JOIN file f ON f.id = sl.file_id AND f.deleted_at IS NULL
                   WHERE sl.simak_isian_id = si.id AND sl.deleted_at IS NULL),
                  '[]'::json
                ) AS lampiran,
                COALESCE(
                  (SELECT json_agg(
                     json_build_object(
                       'id', sp.id,
                       'simak_butir_id', sp.simak_butir_id,
                       'hasil', sp.hasil,
                       'temuan', sp.temuan,
                       'skor', sp.skor
                     )
                   )
                   FROM simak_penilaian sp
                   WHERE sp.simak_isian_id = si.id),
                  '[]'::json
                ) AS penilaian
         FROM simak_isian si
         JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         WHERE si.deleted_at IS NULL
           AND ($1::uuid IS NULL OR si.permintaan_id = $1)
         ORDER BY si.versi DESC, si.created_at DESC`,
        [permintaanId]
      );
      return res.rows;
    }
  );
  return ok({ items });
});

const submitSchema = z.object({
  permintaan_id: uuidSchema,
  tanggal_pengawasan: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  jawaban: z.record(z.unknown()).default({}),
  submit: z.boolean().default(true),
  createRevisionIfVerified: z.boolean().default(false),
  lampiran: z
    .array(
      z.object({
        file_id: uuidSchema,
        jenis: z.enum(["SURAT_PERNYATAAN", "BUKTI"]),
      })
    )
    .optional(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const body = submitSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const res = await submitOrSaveSimakIsian({
    ctx: {
      role: session.role,
      userId: session.userId,
      pemohonId: session.pemohonId,
    },
    permintaanId: body.permintaan_id,
    jawaban: body.jawaban,
    tanggalPengawasan: body.tanggal_pengawasan,
    submit: body.submit,
    enforceRequiredFields: body.submit,
    diinputAdmin: session.role === "ADMIN_DINAS",
    petugasId,
    lampiran: body.lampiran,
    createRevisionIfVerified: body.createRevisionIfVerified,
    ip,
  });

  return ok(res, 201);
});
