import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";
import { bulkSoftDeletePelatihan } from "@/services/sijaki.service";

const schema = z.object({
  pelatihan_ids: z.array(uuidSchema).min(1),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = schema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body) ?? "";

  const res = await bulkSoftDeletePelatihan({
    adminUserId: session.userId,
    petugasId,
    pelatihanIds: body.pelatihan_ids,
    ip,
  });
  return ok(res);
});
