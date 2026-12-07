import { withTx } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { decryptSensitive } from "@/lib/crypto";
import { ok, withApiHandler } from "@/lib/http";
import { paginationSchema } from "@/lib/validation";

function maskNpwp(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length < 6) return "***";
  return `${digits.slice(0, 4)}****${digits.slice(-4)}`;
}

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const { page, pageSize, search } = paginationSchema.parse(
    Object.fromEntries(url.searchParams)
  );
  const rawStatus = url.searchParams.get("status")?.trim().toUpperCase();
  const status =
    rawStatus && ["MENUNGGU_VERIFIKASI", "TERVERIFIKASI", "DITOLAK"].includes(rawStatus)
      ? rawStatus
      : null;
  const escapedSearch = search
    ? search.replace(/[\\%_]/g, (m) => `\\${m}`)
    : null;

  const data = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const offset = (page - 1) * pageSize;
      const rows = await client.query<{
        id: string;
        user_id: string | null;
        email: string | null;
        status_akun: string | null;
        status_registrasi: string;
        jenis_pemohon: string;
        sub_jenis: string | null;
        nama: string;
        nama_pemilik: string | null;
        nib: string | null;
        npwp_encrypted: string | null;
        alamat: string | null;
        kontak: string | null;
        kualifikasi_usaha: string | null;
        klasifikasi_usaha: string | null;
        asosiasi: string | null;
        status_verifikasi: string;
        alasan_tolak: string | null;
        created_at: string;
      }>(
        `SELECT p.id, p.user_id, u.email, u.status_akun, p.status_registrasi,
                p.jenis_pemohon, p.sub_jenis, p.nama, p.nama_pemilik, p.nib, p.npwp_encrypted,
                p.alamat, p.kontak, p.kualifikasi_usaha, p.klasifikasi_usaha, p.asosiasi,
                p.status_verifikasi, p.alasan_tolak, p.created_at
         FROM pemohon p
         LEFT JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
         WHERE p.deleted_at IS NULL
           AND ($1::text IS NULL OR p.status_verifikasi = $1)
           AND ($2::text IS NULL OR p.nama ILIKE '%' || $2 || '%' ESCAPE '\\' OR p.nib ILIKE '%' || $2 || '%' ESCAPE '\\' OR COALESCE(u.email, '') ILIKE '%' || $2 || '%' ESCAPE '\\')
         ORDER BY CASE WHEN p.status_verifikasi = 'MENUNGGU_VERIFIKASI' THEN 0 ELSE 1 END, p.created_at DESC
         LIMIT $3 OFFSET $4`,
        [status, escapedSearch, pageSize, offset]
      );

      const countRes = await client.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM pemohon p
         LEFT JOIN users u ON u.id = p.user_id AND u.deleted_at IS NULL
         WHERE p.deleted_at IS NULL
           AND ($1::text IS NULL OR p.status_verifikasi = $1)
           AND ($2::text IS NULL OR p.nama ILIKE '%' || $2 || '%' ESCAPE '\\' OR p.nib ILIKE '%' || $2 || '%' ESCAPE '\\' OR COALESCE(u.email, '') ILIKE '%' || $2 || '%' ESCAPE '\\')`,
        [status, escapedSearch]
      );

      const items = rows.rows.map((r) => {
        let npwpMasked: string | null = null;
        if (r.npwp_encrypted) {
          try {
            npwpMasked = maskNpwp(decryptSensitive(r.npwp_encrypted));
          } catch {
            npwpMasked = "***";
          }
        }
        return {
          id: r.id,
          user_id: r.user_id,
          email: r.email,
          status_akun: r.status_akun,
          status_registrasi: r.status_registrasi,
          jenis_pemohon: r.jenis_pemohon,
          sub_jenis: r.sub_jenis,
          nama: r.nama,
          nama_pemilik: r.nama_pemilik,
          nib: r.nib,
          npwp_masked: npwpMasked,
          alamat: r.alamat,
          kontak: r.kontak,
          kualifikasi_usaha: r.kualifikasi_usaha,
          klasifikasi_usaha: r.klasifikasi_usaha,
          asosiasi: r.asosiasi,
          status_verifikasi: r.status_verifikasi,
          alasan_tolak: r.alasan_tolak,
          created_at: r.created_at,
        };
      });

      return { items, total: countRes.rows[0]?.total ?? 0, page, pageSize };
    }
  );

  return ok(data);
});
