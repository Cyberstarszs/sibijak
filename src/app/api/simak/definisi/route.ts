import { withTx } from "@/db/pool";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { ok, withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const url = new URL(req.url);
  const kode = url.searchParams.get("kode")?.trim() || null;
  const jenisTertib = url.searchParams.get("jenis_tertib")?.trim() || null;

  const items = await withTx(
    { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
    async (client) => {
      const defs = await client.query(
        `SELECT * FROM simak_definisi
         WHERE ($1::text IS NULL OR kode = $1)
           AND ($2::text IS NULL OR jenis_tertib = $2)
         ORDER BY kode`,
        [kode, jenisTertib]
      );
      const out = [];
      for (const def of defs.rows) {
        const fields = await client.query(
          "SELECT * FROM simak_field WHERE simak_definisi_id = $1 ORDER BY urutan",
          [def.id]
        );
        const butir = await client.query(
          "SELECT * FROM simak_butir WHERE simak_definisi_id = $1 ORDER BY urutan",
          [def.id]
        );
        const sasaran = await client.query(
          "SELECT jenis_pemohon, wajib FROM simak_definisi_sasaran WHERE simak_definisi_id = $1",
          [def.id]
        );
        out.push({
          ...def,
          fields: fields.rows,
          butir: butir.rows,
          sasaran: sasaran.rows,
        });
      }
      return out;
    }
  );
  return ok({ items });
});
