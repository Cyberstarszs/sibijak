import { withTx } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { ok, withApiHandler } from "@/lib/http";
import { parseOptionalYearParam } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));

  const items = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query(
        `SELECT tahun, target, total_tkk, terpenuhi, capaian_persen::text
         FROM v_rekap_pelatihan
         WHERE ($1::int IS NULL OR tahun = $1)
         ORDER BY tahun DESC`,
        [tahunNum]
      );
      return res.rows.map((r) => ({
        tahun: r.tahun,
        target: r.target,
        total_tkk: r.total_tkk,
        terpenuhi: r.terpenuhi,
        capaian_persen: r.capaian_persen !== null ? Number(r.capaian_persen) : null,
      }));
    }
  );
  return ok({ items });
});
