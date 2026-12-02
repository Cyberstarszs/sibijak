import { requireAdmin } from "@/lib/auth";
import { ok, withApiHandler } from "@/lib/http";
import { parseOptionalYearParam } from "@/lib/validation";
import { getDashboardWilayah } from "@/services/dashboard.service";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const tahun = parseOptionalYearParam(url.searchParams.get("tahun")) ?? new Date().getUTCFullYear();

  const data = await getDashboardWilayah(
    { role: "ADMIN_DINAS", userId: session.userId },
    tahun
  );
  return ok(data);
});
