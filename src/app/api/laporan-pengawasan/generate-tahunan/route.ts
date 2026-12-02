import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { generateLaporanTahunanOtomatis } from "@/services/reporting.service";

const schema = z.object({
  tahun: z.coerce.number().int().min(2000).max(2100),
  jenis_tertib: z.enum(["USAHA", "PENYELENGGARAAN", "PEMANFAATAN"]).optional().nullable(),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = schema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body) ?? "";

  const generated = await generateLaporanTahunanOtomatis({
    adminUserId: session.userId,
    petugasId,
    tahun: body.tahun,
    jenisTertib: body.jenis_tertib,
    ip,
  });
  return ok(generated, 201);
});
