import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";
import { verifySimakIsian } from "@/services/supervision.service";

const schema = z.object({
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK", "BATAL_VERIFIKASI"]),
  alasan: z.string().optional(),
  kesimpulan: z.string().optional(),
  penilaian: z
    .array(
      z.object({
        simak_butir_id: uuidSchema,
        hasil: z.enum(["SESUAI", "TIDAK", "NA"]),
        temuan: z.string().optional().nullable(),
        skor: z.coerce.number().min(0),
      })
    )
    .optional(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = schema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body) ?? "";

    const res = await verifySimakIsian({
      adminUserId: session.userId,
      petugasId,
      isianId: params.id,
      keputusan: body.keputusan,
      alasan: body.alasan,
      kesimpulan: body.kesimpulan,
      penilaian: body.penilaian,
      ip,
    });
    return ok(res);
  }
);
