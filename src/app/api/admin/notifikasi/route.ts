import { withTx } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { ok, withApiHandler } from "@/lib/http";

function tertibSlug(jenisTertib: string | null | undefined): string {
  if (jenisTertib === "PENYELENGGARAAN") return "penyelenggaraan";
  if (jenisTertib === "PEMANFAATAN") return "pemanfaatan";
  return "usaha";
}

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);

  const data = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const akunRes = await client.query<{ id: string; nama: string; nib: string | null; created_at: string }>(
        `SELECT id, nama, nib, created_at
         FROM pemohon
         WHERE status_registrasi = 'TERDAFTAR'
           AND status_verifikasi = 'MENUNGGU_VERIFIKASI'
           AND deleted_at IS NULL
         ORDER BY created_at DESC
         LIMIT 15`
      );
      const sdmRes = await client.query<{ id: string; nama: string; perusahaan_nama: string; created_at: string }>(
        `SELECT s.id, s.nama, p.nama AS perusahaan_nama, s.created_at
         FROM pemohon_sdm s
         JOIN pemohon p ON p.id = s.pemohon_id AND p.deleted_at IS NULL
         WHERE s.status_verifikasi = 'MENUNGGU_VERIFIKASI'
           AND s.deleted_at IS NULL
         ORDER BY s.created_at DESC
         LIMIT 15`
      );
      const certRes = await client.query<{ id: string; nomor_sertifikat: string; sdm_nama: string; created_at: string }>(
        `SELECT sc.id, sc.nomor_sertifikat, s.nama AS sdm_nama, sc.created_at
         FROM pemohon_sdm_sertifikat sc
         JOIN pemohon_sdm s ON s.id = sc.sdm_id AND s.deleted_at IS NULL
         JOIN pemohon p ON p.id = s.pemohon_id AND p.deleted_at IS NULL
         WHERE sc.status_verifikasi = 'MENUNGGU_VERIFIKASI'
           AND sc.deleted_at IS NULL
         ORDER BY sc.created_at DESC
         LIMIT 15`
      );
      const paketRes = await client.query<{ id: string; nama: string; nomor_kontrak: string; created_at: string }>(
        `SELECT id, nama, nomor_kontrak, created_at
         FROM paket_pekerjaan
         WHERE status_verifikasi = 'MENUNGGU_VERIFIKASI'
           AND deleted_at IS NULL
         ORDER BY created_at DESC
         LIMIT 15`
      );
      const objekRes = await client.query<{ id: string; nama: string; tipe: string; created_at: string }>(
        `SELECT id, nama, tipe, created_at
         FROM objek
         WHERE status_verifikasi = 'MENUNGGU_VERIFIKASI'
           AND deleted_at IS NULL
         ORDER BY created_at DESC
         LIMIT 15`
      );
      const simakRes = await client.query<{
        id: string;
        kode_simak: string;
        jenis_tertib: string;
        objek_nama: string;
        updated_at: string;
      }>(
        `SELECT si.id, sd.kode AS kode_simak, sd.jenis_tertib, o.nama AS objek_nama, si.updated_at
         FROM simak_isian si
         JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
         WHERE si.is_versi_aktif = TRUE
           AND si.status_verifikasi = 'MENUNGGU_VERIFIKASI'
           AND si.deleted_at IS NULL
         ORDER BY si.updated_at DESC
         LIMIT 15`
      );
      const tlRes = await client.query<{
        id: string;
        kode_simak: string;
        jenis_tertib: string;
        objek_nama: string;
        created_at: string;
      }>(
        `SELECT tl.id, sd.kode AS kode_simak, sd.jenis_tertib, o.nama AS objek_nama, tl.created_at
         FROM tindak_lanjut tl
         JOIN rekomendasi r ON r.id = tl.rekomendasi_id AND r.deleted_at IS NULL
         JOIN simak_isian si ON si.id = r.simak_isian_id AND si.deleted_at IS NULL
         JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         JOIN objek o ON o.id = r.objek_id AND o.deleted_at IS NULL
         WHERE tl.status_verifikasi = 'MENUNGGU_VERIFIKASI'
           AND tl.deleted_at IS NULL
         ORDER BY tl.created_at DESC
         LIMIT 15`
      );
      const countRes = await client.query<{
        akun: number;
        sdm: number;
        cert: number;
        paket: number;
        objek: number;
        simak: number;
        tl: number;
      }>(
        `SELECT
           (SELECT COUNT(*)::int FROM pemohon WHERE status_registrasi = 'TERDAFTAR' AND status_verifikasi = 'MENUNGGU_VERIFIKASI' AND deleted_at IS NULL) AS akun,
           (SELECT COUNT(*)::int FROM pemohon_sdm s JOIN pemohon p ON p.id = s.pemohon_id AND p.deleted_at IS NULL WHERE s.status_verifikasi = 'MENUNGGU_VERIFIKASI' AND s.deleted_at IS NULL) AS sdm,
           (SELECT COUNT(*)::int FROM pemohon_sdm_sertifikat sc JOIN pemohon_sdm s ON s.id = sc.sdm_id AND s.deleted_at IS NULL JOIN pemohon p ON p.id = s.pemohon_id AND p.deleted_at IS NULL WHERE sc.status_verifikasi = 'MENUNGGU_VERIFIKASI' AND sc.deleted_at IS NULL) AS cert,
           (SELECT COUNT(*)::int FROM paket_pekerjaan WHERE status_verifikasi = 'MENUNGGU_VERIFIKASI' AND deleted_at IS NULL) AS paket,
           (SELECT COUNT(*)::int FROM objek WHERE status_verifikasi = 'MENUNGGU_VERIFIKASI' AND deleted_at IS NULL) AS objek,
           (SELECT COUNT(*)::int FROM simak_isian si JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL WHERE si.is_versi_aktif = TRUE AND si.status_verifikasi = 'MENUNGGU_VERIFIKASI' AND si.deleted_at IS NULL) AS simak,
           (SELECT COUNT(*)::int FROM tindak_lanjut tl JOIN rekomendasi r ON r.id = tl.rekomendasi_id AND r.deleted_at IS NULL JOIN simak_isian si ON si.id = r.simak_isian_id AND si.deleted_at IS NULL JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL JOIN objek o ON o.id = r.objek_id AND o.deleted_at IS NULL WHERE tl.status_verifikasi = 'MENUNGGU_VERIFIKASI' AND tl.deleted_at IS NULL) AS tl`
      );

      const items = [
        ...akunRes.rows.map((r) => ({
          id: `akun-${r.id}`,
          kategori: "Registrasi Rekanan",
          judul: r.nama,
          subjudul: `NIB ${r.nib ?? "-"} menunggu persetujuan`,
          href: "/admin/administrasi?tab=akun",
          created_at: r.created_at,
        })),
        ...sdmRes.rows.map((r) => ({
          id: `sdm-${r.id}`,
          kategori: "SDM Rekanan",
          judul: r.nama,
          subjudul: `${r.perusahaan_nama} menunggu verifikasi`,
          href: "/admin/sijaki?tab=sdm",
          created_at: r.created_at,
        })),
        ...certRes.rows.map((r) => ({
          id: `cert-${r.id}`,
          kategori: "Sertifikat SDM",
          judul: `${r.sdm_nama} (${r.nomor_sertifikat})`,
          subjudul: "Sertifikat menunggu verifikasi",
          href: "/admin/sijaki?tab=sdm",
          created_at: r.created_at,
        })),
        ...paketRes.rows.map((r) => ({
          id: `paket-${r.id}`,
          kategori: "Paket Pekerjaan",
          judul: r.nama,
          subjudul: `No. ${r.nomor_kontrak} menunggu verifikasi`,
          href: "/admin/sijaki?tab=paket",
          created_at: r.created_at,
        })),
        ...objekRes.rows.map((r) => ({
          id: `objek-${r.id}`,
          kategori: "Objek Pengawasan",
          judul: r.nama,
          subjudul: `Objek ${r.tipe} menunggu verifikasi`,
          href: "/admin/sijaki?tab=objek",
          created_at: r.created_at,
        })),
        ...simakRes.rows.map((r) => ({
          id: `simak-${r.id}`,
          kategori: "Daftar Simak",
          judul: `${r.kode_simak} · ${r.objek_nama}`,
          subjudul: "Isian simak menunggu verifikasi",
          href: `/admin/pengawasan/${tertibSlug(r.jenis_tertib)}?tab=simak`,
          created_at: r.updated_at,
        })),
        ...tlRes.rows.map((r) => ({
          id: `tl-${r.id}`,
          kategori: "Tindak Lanjut",
          judul: `${r.kode_simak} · ${r.objek_nama}`,
          subjudul: "Bukti tindak lanjut menunggu verifikasi",
          href: `/admin/pengawasan/${tertibSlug(r.jenis_tertib)}?tab=rekomendasi`,
          created_at: r.created_at,
        })),
      ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      const cRow = countRes.rows[0];
      const counts = {
        akun: cRow?.akun ?? 0,
        sdm: (cRow?.sdm ?? 0) + (cRow?.cert ?? 0),
        paket: cRow?.paket ?? 0,
        objek: cRow?.objek ?? 0,
        simak: cRow?.simak ?? 0,
        tindak_lanjut: cRow?.tl ?? 0,
      };

      const routes = {
        simak: `/admin/pengawasan/${tertibSlug(simakRes.rows[0]?.jenis_tertib)}?tab=simak`,
        tindak_lanjut: `/admin/pengawasan/${tertibSlug(tlRes.rows[0]?.jenis_tertib)}?tab=rekomendasi`,
      };

      const total =
        counts.akun +
        counts.sdm +
        counts.paket +
        counts.objek +
        counts.simak +
        counts.tindak_lanjut;

      return { total, counts, routes, items };
    }
  );

  return ok(data);
});
