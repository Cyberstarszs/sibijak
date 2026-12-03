import { ok, withApiHandler } from "@/lib/http";
import { fetchPublicSipjakiData } from "@/lib/public-data";

export const GET = withApiHandler(async (req) => {
  const url = new URL(req.url);
  const tahunParam = url.searchParams.get("tahun");
  const tahunFilter =
    tahunParam && /^\d{4}$/.test(tahunParam) ? Number(tahunParam) : null;

  const data = await fetchPublicSipjakiData(tahunFilter);
  return ok(data);
});
