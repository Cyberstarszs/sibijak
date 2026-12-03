import { z } from "zod";
import { withTx } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { parseOptionalYearParam, uuidSchema } from "@/lib/validation";
import { createLaporanPengawasan } from "@/services/reporting.service";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const tab = url.searchParams.get("tab"); // SEMUA | RUTIN | TAHUNAN | UJI_PETIK
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));
  const rawTertib = url.searchParams.get("jenis_tertib");
  const jenisTertib =
    rawTertib && ["USAHA", "PENYELENGGARAAN", "PEMANFAATAN"].includes(rawTertib)
      ? rawTertib
      : null;
  const mappedJenis =
    tab === "UJI_PETIK" ? "INSIDENTAL" : tab === "RUTIN" || tab === "TAHUNAN" ? tab : null;

  const data = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const summary = await client.query(
        `SELECT
           COUNT(*)::int AS semua,
           COUNT(*) FILTER (WHERE jenis = 'RUTIN')::int AS rutin,
           COUNT(*) FILTER (WHERE jenis = 'TAHUNAN')::int AS tahunan,
           COUNT(*) FILTER (WHERE jenis = 'INSIDENTAL')::int AS uji_petik
         FROM laporan_pengawasan
         WHERE deleted_at IS NULL
           AND ($1::int IS NULL OR tahun = $1)
           AND ($2::text IS NULL OR jenis_tertib IS NULL OR jenis_tertib = $2)`,
        [tahunNum, jenisTertib]
      );
      const items = await client.query(
        `SELECT * FROM laporan_pengawasan
         WHERE deleted_at IS NULL
           AND ($1::int IS NULL OR tahun = $1)
           AND ($2::text IS NULL OR jenis = $2)
           AND ($3::text IS NULL OR jenis_tertib IS NULL OR jenis_tertib = $3)
         ORDER BY tahun DESC, created_at DESC`,
        [tahunNum, mappedJenis, jenisTertib]
      );
      return { kartu: summary.rows[0], items: items.rows };
    }
  );
  return ok(data);
});

const createSchema = z.object({
  jenis: z.enum(["RUTIN", "INSIDENTAL", "TAHUNAN"]),
  jenis_tertib: z.enum(["USAHA", "PENYELENGGARAAN", "PEMANFAATAN"]).optional().nullable(),
  tahun: z.coerce.number().int().min(2000).max(2100),
  periode: z.string().optional().nullable(),
  judul: z.string().trim().min(3),
  ringkasan: z.record(z.unknown()).optional(),
  file_id: uuidSchema.optional().nullable(),
  rekomendasi_ids: z.array(uuidSchema).optional(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  if (body.jenis === "TAHUNAN") {
    throw new ValidationError(
      "INV-09: Laporan tahunan pengawasan dihasilkan otomatis via /api/laporan-pengawasan/generate-tahunan"
    );
  }
  const petugasId = getPetugasIdFromReq(req, body) ?? "";
  const created = await createLaporanPengawasan({
    adminUserId: session.userId,
    petugasId,
    jenis: body.jenis,
    jenisTertib: body.jenis_tertib,
    tahun: body.tahun,
    periode: body.periode,
    judul: body.judul,
    ringkasan: body.ringkasan,
    fileId: body.file_id,
    rekomendasiIds: body.rekomendasi_ids,
    ip,
  });
  return ok(created, 201);
});
