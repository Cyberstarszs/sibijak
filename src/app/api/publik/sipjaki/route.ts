import { withTx } from "@/db/pool";
import { ok, withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  const url = new URL(req.url);
  const tahunParam = url.searchParams.get("tahun");
  const tahunFilter =
    tahunParam && /^\d{4}$/.test(tahunParam) ? Number(tahunParam) : null;

  const data = await withTx({ role: "SYSTEM", userId: null }, async (client) => {
    const opdAllRes = await client.query<{
      tahun: number;
      tipe_opd: string;
      kategori: string;
      bidang: string;
      seksi: string;
      level_suburusan: string;
      alamat: string;
      telepon: string;
      email: string;
      website: string | null;
      jumlah_pns: number;
      pejabat_manajerial: number;
      pejabat_fungsional: number;
      jumlah_p3k: number;
      jumlah_non_asn: number;
      data_pendukung: Record<string, unknown> | null;
      pelaksanaan_pengawasan: Record<string, unknown> | null;
    }>(
      `SELECT tahun, tipe_opd, kategori, bidang, seksi, level_suburusan,
              alamat, telepon, email, website,
              jumlah_pns, pejabat_manajerial, pejabat_fungsional,
              jumlah_p3k, jumlah_non_asn,
              data_pendukung, pelaksanaan_pengawasan
       FROM profil_opd
       WHERE deleted_at IS NULL
         AND ($1::int IS NULL OR tahun = $1)
       ORDER BY tahun DESC`,
      [tahunFilter]
    );

    const profilRow = opdAllRes.rows[0] ?? null;
    type FileMeta = { id: string; nama_asli: string; mime: string };
    let bannerFile: FileMeta | null = null;
    let dokumenFile: FileMeta | null = null;
    let renstraFile: FileMeta | null = null;
    let tupoksiFile: FileMeta | null = null;
    let strukturFile: FileMeta | null = null;
    let sekilasFile: FileMeta | null = null;
    let faqFile: FileMeta | null = null;
    let smapEtikFile: FileMeta | null = null;
    let smapIntegritasFile: FileMeta | null = null;
    let smapAntisuapFile: FileMeta | null = null;

    if (profilRow?.data_pendukung) {
      const dp = profilRow.data_pendukung;
      const getStr = (k: string) =>
        typeof dp[k] === "string" && dp[k] ? (dp[k] as string) : null;
      const bannerId = getStr("banner_file_id");
      const dokId = getStr("dokumen_file_id");
      const renstraId = getStr("renstra_file_id");
      const tupoksiId = getStr("tupoksi_file_id");
      const strukturId = getStr("struktur_file_id");
      const sekilasId = getStr("sekilas_file_id");
      const faqId = getStr("faq_file_id");
      const smapEtikId = getStr("smap_etik_file_id");
      const smapIntId = getStr("smap_integritas_file_id");
      const smapAntiId = getStr("smap_antisuap_file_id");

      const ids = Array.from(
        new Set(
          [
            bannerId,
            dokId,
            renstraId,
            tupoksiId,
            strukturId,
            sekilasId,
            faqId,
            smapEtikId,
            smapIntId,
            smapAntiId,
          ].filter((x): x is string => Boolean(x))
        )
      );
      if (ids.length > 0) {
        const filesRes = await client.query<FileMeta>(
          `SELECT id, nama_asli, mime
           FROM file
           WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
          [ids]
        );
        const byId = new Map(filesRes.rows.map((f) => [f.id, f]));
        if (bannerId) bannerFile = byId.get(bannerId) ?? null;
        if (dokId) dokumenFile = byId.get(dokId) ?? null;
        if (renstraId) renstraFile = byId.get(renstraId) ?? null;
        if (tupoksiId) tupoksiFile = byId.get(tupoksiId) ?? null;
        if (strukturId) strukturFile = byId.get(strukturId) ?? null;
        if (sekilasId) sekilasFile = byId.get(sekilasId) ?? null;
        if (faqId) faqFile = byId.get(faqId) ?? null;
        if (smapEtikId) smapEtikFile = byId.get(smapEtikId) ?? null;
        if (smapIntId) smapIntegritasFile = byId.get(smapIntId) ?? null;
        if (smapAntiId) smapAntisuapFile = byId.get(smapAntiId) ?? null;
      }
    }

    const statsRes = await client.query<{
      total_paket_terverifikasi: number;
      total_nilai_kontrak: string;
      total_rekanan_terverifikasi: number;
      total_sdm_terverifikasi: number;
      total_sertifikat_terverifikasi: number;
      total_berita_published: number;
      total_peraturan_published: number;
    }>(
      `SELECT
         (SELECT COUNT(*)::int FROM paket_pekerjaan WHERE deleted_at IS NULL AND status_verifikasi = 'TERVERIFIKASI' AND ($1::int IS NULL OR tahun = $1 OR ($1 BETWEEN tahun_mulai AND tahun_selesai))) AS total_paket_terverifikasi,
         (SELECT COALESCE(SUM(nilai_kontrak), 0)::text FROM paket_pekerjaan WHERE deleted_at IS NULL AND status_verifikasi = 'TERVERIFIKASI' AND ($1::int IS NULL OR tahun = $1 OR ($1 BETWEEN tahun_mulai AND tahun_selesai))) AS total_nilai_kontrak,
         (SELECT COUNT(*)::int FROM pemohon WHERE deleted_at IS NULL AND status_verifikasi = 'TERVERIFIKASI') AS total_rekanan_terverifikasi,
         (SELECT COUNT(*)::int FROM pemohon_sdm WHERE deleted_at IS NULL AND status_verifikasi = 'TERVERIFIKASI') AS total_sdm_terverifikasi,
         (SELECT COUNT(*)::int FROM pemohon_sdm_sertifikat WHERE deleted_at IS NULL AND status_verifikasi = 'TERVERIFIKASI') AS total_sertifikat_terverifikasi,
         (SELECT COUNT(*)::int FROM berita WHERE deleted_at IS NULL AND status = 'PUBLISHED') AS total_berita_published,
         (SELECT COUNT(*)::int FROM peraturan WHERE deleted_at IS NULL AND status = 'PUBLISHED') AS total_peraturan_published`,
      [tahunFilter]
    );

    const k3Res = await client.query<{
      total_kejadian: number;
      kejadian_tahun_berjalan: number;
      kecelakaan_nihil: boolean;
      kecelakaan_nihil_tahun: number | null;
    }>(
      `SELECT
         (SELECT COUNT(*)::int FROM kecelakaan WHERE deleted_at IS NULL) AS total_kejadian,
         (SELECT COUNT(*)::int FROM kecelakaan WHERE deleted_at IS NULL AND EXTRACT(YEAR FROM waktu AT TIME ZONE 'Asia/Jakarta')::int = COALESCE($1::int, EXTRACT(YEAR FROM NOW() AT TIME ZONE 'Asia/Jakarta')::int)) AS kejadian_tahun_berjalan,
         COALESCE((SELECT kecelakaan_nihil FROM konfigurasi_tahun WHERE ($1::int IS NULL AND aktif = TRUE) OR tahun = $1 ORDER BY tahun DESC LIMIT 1), FALSE) AS kecelakaan_nihil,
         (SELECT tahun FROM konfigurasi_tahun WHERE ($1::int IS NULL AND aktif = TRUE) OR tahun = $1 ORDER BY tahun DESC LIMIT 1) AS kecelakaan_nihil_tahun`,
      [tahunFilter]
    );

    const paketRes = await client.query(
      `SELECT pk.id, pk.nama, pk.nomor_kontrak, pk.tahun, pk.nilai_kontrak,
              pk.progres_fisik, pk.progres_keuangan, pk.status,
              pem.nama AS penyedia_nama,
              sd.nama AS sumber_dana_nama,
              jk.nama AS jenis_kontrak_nama
       FROM paket_pekerjaan pk
       JOIN pemohon pem ON pem.id = pk.penyedia_pemohon_id
       JOIN master_sumber_dana sd ON sd.id = pk.sumber_dana_id
       JOIN master_jenis_kontrak jk ON jk.id = pk.jenis_kontrak_id
       WHERE pk.deleted_at IS NULL
         AND pk.status_verifikasi = 'TERVERIFIKASI'
         AND ($1::int IS NULL OR pk.tahun = $1 OR ($1 BETWEEN pk.tahun_mulai AND pk.tahun_selesai))
       ORDER BY pk.tahun DESC, pk.created_at DESC
       LIMIT 50`,
      [tahunFilter]
    );

    const beritaRes = await client.query(
      `SELECT b.id, b.judul, b.slug, b.isi, b.dilihat, b.tgl_publish, b.created_at,
              b.file_id, f.nama_asli AS file_nama, f.mime AS file_mime
       FROM berita b
       LEFT JOIN file f ON f.id = b.file_id
       WHERE b.deleted_at IS NULL AND b.status = 'PUBLISHED'
       ORDER BY COALESCE(b.tgl_publish, b.created_at) DESC
       LIMIT 12`
    );

    const peraturanRes = await client.query(
      `SELECT p.id, p.kategori, p.judul, p.nomor, p.tahun,
              p.tautan_eksternal, p.file_id, p.created_at
       FROM peraturan p
       WHERE p.deleted_at IS NULL AND p.status = 'PUBLISHED'
       ORDER BY p.tahun DESC, p.created_at DESC
       LIMIT 20`
    );

    const pelatihanRes = await client.query(
      `SELECT p.id, p.tahun, p.nama, p.metode, p.kategori_peserta, p.lokasi, p.tanggal_mulai, p.tanggal_selesai,
              COUNT(pes.id) FILTER (WHERE pes.deleted_at IS NULL)::int AS jumlah_peserta
       FROM pelatihan p
       LEFT JOIN pelatihan_peserta pes ON pes.pelatihan_id = p.id
       WHERE p.deleted_at IS NULL
         AND ($1::int IS NULL OR p.tahun = $1)
       GROUP BY p.id
       ORDER BY p.tanggal_mulai DESC
       LIMIT 40`,
      [tahunFilter]
    );

    const kecelakaanRes = await client.query(
      `SELECT k.id, k.lokasi, k.waktu, k.deskripsi, k.masalah,
              k.korban_meninggal, k.korban_luka, k.kerugian_rupiah,
              pk.nama AS paket_nama
       FROM kecelakaan k
       JOIN paket_pekerjaan pk ON pk.id = k.paket_id
       WHERE k.deleted_at IS NULL
       ORDER BY k.waktu DESC
       LIMIT 40`
    );

    const rekananRes = await client.query(
      `SELECT id, nama, jenis_pemohon, kualifikasi_usaha, klasifikasi_usaha, asosiasi
       FROM pemohon
       WHERE deleted_at IS NULL
         AND status_verifikasi = 'TERVERIFIKASI'
         AND status_registrasi = 'TERDAFTAR'
       ORDER BY nama ASC
       LIMIT 60`
    );

    const tkkRes = await client.query(
      `SELECT s.id, s.nama, s.jabatan_kerja AS jabatan, p.nama AS perusahaan_nama,
              COALESCE(
                NULLIF(string_agg(DISTINCT CONCAT_WS(' - ', NULLIF(sert.jenis_sertifikat, ''), NULLIF(sert.klasifikasi, '')), ', '), ''),
                ''
              ) AS sertifikat
       FROM pemohon_sdm s
       JOIN pemohon p ON p.id = s.pemohon_id
       LEFT JOIN pemohon_sdm_sertifikat sert
         ON sert.sdm_id = s.id
         AND sert.deleted_at IS NULL
         AND sert.status_verifikasi = 'TERVERIFIKASI'
       WHERE s.deleted_at IS NULL
         AND s.status_verifikasi = 'TERVERIFIKASI'
         AND p.deleted_at IS NULL
       GROUP BY s.id, p.nama
       ORDER BY s.nama ASC
       LIMIT 80`
    );

    return {
      profil: profilRow
        ? {
            ...profilRow,
            banner_file: bannerFile,
            dokumen_file: dokumenFile,
            renstra_file: renstraFile,
            tupoksi_file: tupoksiFile,
            struktur_file: strukturFile,
            sekilas_file: sekilasFile,
            faq_file: faqFile,
            smap_etik_file: smapEtikFile,
            smap_integritas_file: smapIntegritasFile,
            smap_antisuap_file: smapAntisuapFile,
          }
        : null,
      opd_list: opdAllRes.rows.map((r) => ({
        tahun: r.tahun,
        tipe_opd: r.tipe_opd,
        kategori: r.kategori,
        bidang: r.bidang,
        seksi: r.seksi,
        level_suburusan: r.level_suburusan,
        alamat: r.alamat,
        telepon: r.telepon,
        email: r.email,
        website: r.website,
        jumlah_pns: r.jumlah_pns,
        pejabat_manajerial: r.pejabat_manajerial,
        pejabat_fungsional: r.pejabat_fungsional,
        jumlah_p3k: r.jumlah_p3k,
        jumlah_non_asn: r.jumlah_non_asn,
      })),
      statistik: statsRes.rows[0],
      kecelakaan: k3Res.rows[0],
      kecelakaan_items: kecelakaanRes.rows,
      pelatihan: pelatihanRes.rows,
      badan_usaha: rekananRes.rows,
      tkk: tkkRes.rows,
      paket: paketRes.rows,
      berita: beritaRes.rows,
      peraturan: peraturanRes.rows,
    };
  });

  return ok(data);
});
