import { withTx } from "@/db/pool";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { paginationSchema } from "@/lib/validation";
import { createObjek } from "@/services/supervision.service";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const url = new URL(req.url);
  const { page, pageSize, search } = paginationSchema.parse(
    Object.fromEntries(url.searchParams)
  );
  const tipe = url.searchParams.get("tipe")?.trim() || null;

  const data = await withTx(
    {
      role: session.role,
      userId: session.userId,
      pemohonId: session.pemohonId,
    },
    async (client) => {
      const offset = (page - 1) * pageSize;
      const rows = await client.query(
        `SELECT o.id, o.pemohon_id, o.tipe, o.nama, o.lokasi, o.koordinat,
                o.dalam_kewenangan, o.is_kewenangan_override, o.alasan_override,
                o.status_verifikasi, o.alasan_tolak, o.created_at
         FROM objek o
         WHERE o.deleted_at IS NULL
           AND ($1::text IS NULL OR o.tipe = $1)
           AND ($2::text IS NULL OR o.nama ILIKE '%' || $2 || '%')
         ORDER BY o.created_at DESC
         LIMIT $3 OFFSET $4`,
        [tipe, search ?? null, pageSize, offset]
      );
      const countRes = await client.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM objek o
         WHERE o.deleted_at IS NULL
           AND ($1::text IS NULL OR o.tipe = $1)
           AND ($2::text IS NULL OR o.nama ILIKE '%' || $2 || '%')`,
        [tipe, search ?? null]
      );
      return { items: rows.rows, total: countRes.rows[0]?.total ?? 0, page, pageSize };
    }
  );
  return ok(data);
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const body = await parseJson<{ petugas_id?: string }>(req);
  const petugasId = getPetugasIdFromReq(req, body);

  const created = await createObjek(
    {
      role: session.role,
      userId: session.userId,
      pemohonId: session.pemohonId,
    },
    body,
    petugasId,
    ip
  );
  return ok(created, 201);
});
