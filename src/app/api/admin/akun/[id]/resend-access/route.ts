import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { resendPemohonAccessEmail } from "@/services/auth.service";

const resendSchema = z
  .object({
    petugas_id: z.string().uuid().optional(),
  })
  .optional();

export const POST = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const hasBody =
      req.headers.get("content-type") !== null ||
      (req.headers.get("content-length") !== null && req.headers.get("content-length") !== "0");
    const raw = hasBody ? await parseJson(req) : {};
    const body = resendSchema.parse(raw);
    const petugasId = getPetugasIdFromReq(req, body) ?? "";

    const res = await resendPemohonAccessEmail({
      adminUserId: session.userId,
      petugasId,
      pemohonId: params.id,
      ip,
    });
    return ok(res);
  }
);
