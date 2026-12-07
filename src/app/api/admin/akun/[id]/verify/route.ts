import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { verifyPemohonAccountByAdmin } from "@/services/auth.service";

const verifySchema = z.object({
  keputusan: z.enum(["TERVERIFIKASI", "DITOLAK", "BATAL_VERIFIKASI"]),
  alasan: z.string().optional(),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = verifySchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body) ?? "";

    const res = await verifyPemohonAccountByAdmin({
      adminUserId: session.userId,
      petugasId,
      pemohonId: params.id,
      keputusan: body.keputusan,
      alasan: body.alasan,
      ip,
    });
    return ok(res);
  }
);
