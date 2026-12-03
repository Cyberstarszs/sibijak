import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, withParamApiHandler } from "@/lib/http";
import { deletePemohonAkunByAdmin } from "@/services/auth.service";

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const petugasId = getPetugasIdFromReq(req) ?? "";

    const res = await deletePemohonAkunByAdmin({
      adminUserId: session.userId,
      petugasId,
      pemohonId: params.id,
      ip,
    });
    return ok(res);
  }
);
