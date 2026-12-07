import { withTx } from "@/db/pool";

export interface PublicFileRef {
  id: string;
  nama_asli: string;
  mime: string;
}

export interface PublicOpdRow {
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
}

export interface PublicProfilOpd extends PublicOpdRow {
  data_pendukung?: Record<string, unknown> | null;
  pelaksanaan_pengawasan?: Record<string, unknown> | null;
  banner_file?: PublicFileRef | null;
  dokumen_file?: PublicFileRef | null;
  renstra_file?: PublicFileRef | null;
  tupoksi_file?: PublicFileRef | null;
  struktur_file?: PublicFileRef | null;
  sekilas_file?: PublicFileRef | null;
  faq_file?: PublicFileRef | null;
  smap_etik_file?: PublicFileRef | null;
  smap_integritas_file?: PublicFileRef | null;
  smap_antisuap_file?: PublicFileRef | null;
}

export interface PublicPaketRow {
  id: string;
  nama: string;
  tahun: number;
  nilai_kontrak: string | null;
  progres_fisik: string | number;
  status: string;
  penyedia_nama: string;
  sumber_dana_nama: string;
  jenis_kontrak_nama: string;
}

export interface PublicBeritaRow {
  id: string;
  judul: string;
  slug: string;
  isi: string;
  dilihat: number;
  tgl_publish: string | null;
  created_at: string;
  file_id?: string | null;
  file_nama?: string | null;
  file_mime?: string | null;
}

export interface PublicPeraturanRow {
  id: string;
  kategori: string;
  judul: string;
  nomor: string;
  tahun: number;
  tautan_eksternal: string | null;
  file_id: string | null;
  created_at: string;
}

export interface PublicPelatihanRow {
  id: string;
  tahun: number;
  nama: string;
  metode: string;
  kategori_peserta?: string | null;
  lokasi: string | null;
  tanggal_mulai: string;
  tanggal_selesai: string;
  jumlah_peserta: number;
}

export interface PublicKecelakaanRow {
  id: string;
  lokasi: string;
  waktu: string;
  deskripsi: string;
  korban_meninggal: number;
  korban_luka: number;
  paket_nama: string;
}

export interface PublicBadanUsahaRow {
  id: string;
  nama: string;
  jenis_pemohon: string;
  kualifikasi_usaha: string | null;
  klasifikasi_usaha: string | null;
  asosiasi: string | null;
}

export interface PublicTkkRow {
  id: string;
  nama: string;
  jabatan: string | null;
  sertifikat: string;
}

export interface PublikSipjakiData {
  profil: PublicProfilOpd | null;
  opd_list: PublicOpdRow[];
  statistik: {
    total_paket_terverifikasi: number;
    total_nilai_kontrak: string;
    total_rekanan_terverifikasi: number;
    total_sdm_terverifikasi: number;
    total_sertifikat_terverifikasi: number;
    total_berita_published: number;
    total_peraturan_published: number;
  };
  kecelakaan: {
    total_kejadian: number;
    kejadian_tahun_berjalan: number;
    kecelakaan_nihil: boolean;
    kecelakaan_nihil_tahun: number | null;
  };
  kecelakaan_items: PublicKecelakaanRow[];
  pelatihan: PublicPelatihanRow[];
  badan_usaha: PublicBadanUsahaRow[];
  tkk: PublicTkkRow[];
  paket: PublicPaketRow[];
  berita: PublicBeritaRow[];
  peraturan: PublicPeraturanRow[];
}

export const SITE_NAME = "SIBIJAK Kabupaten Pamekasan";
export const AGENCY_NAME =
  "Dinas Perumahan Rakyat dan Kawasan Permukiman Kabupaten Pamekasan";
export const DEFAULT_SITE_URL = "https://sibijakdprkppamekasan.com";

export function getSiteUrl(): string {
  const raw = process.env.APP_BASE_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(raw);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    ) {
      return DEFAULT_SITE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export function serializeDates<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const PUBLIC_DATA_PENDUKUNG_KEYS = [
  "hero_judul",
  "hero_subjudul",
  "tentang_bidang",
  "catatan",
  "renstra_teks",
  "tupoksi_teks",
  "struktur_teks",
  "sekilas_teks",
  "faq_teks",
  "smap_etik_teks",
  "smap_integritas_teks",
  "smap_antisuap_teks",
  "data_jakon_teks",
  "pelatihan_teks",
  "pengawasan_teks",
  "registrasi_subjudul",
  "registrasi_panduan",
  "video_1_judul",
  "video_1_subjudul",
  "video_1_url",
  "video_2_judul",
  "video_2_subjudul",
  "video_2_url",
  "video_3_judul",
  "video_3_subjudul",
  "video_3_url",
] as const;

function pickPublicDataPendukung(
  raw: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Record<string, unknown> = {};
  for (const key of PUBLIC_DATA_PENDUKUNG_KEYS) {
    if (typeof raw[key] === "string" && raw[key].trim()) {
      out[key] = raw[key];
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function pickPublicPengawasan(
  raw: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.catatan === "string" && raw.catatan.trim()) {
    return { catatan: raw.catatan };
  }
  return null;
}

function maskPersonName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Tenaga Terverifikasi";
  return parts
    .map((p) => {
      const clean = p.replace(/[^A-Za-z0-9]/g, "");
      if (clean.length <= 1) return `${p[0] ?? ""}*`;
      return `${p[0]}${"*".repeat(Math.min(4, clean.length - 1))}`;
    })
    .join(" ");
}

export async function fetchPublicSipjakiData(
  tahunFilter: number | null = null
): Promise<PublikSipjakiData> {
  const data = await withTx({ role: "SYSTEM", userId: null }, async (client) => {
    const opdAllRes = await client.query<
      PublicOpdRow & {
        data_pendukung: Record<string, unknown> | null;
        pelaksanaan_pengawasan: Record<string, unknown> | null;
      }
    >(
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
    let bannerFile: PublicFileRef | null = null;
    let dokumenFile: PublicFileRef | null = null;
    let renstraFile: PublicFileRef | null = null;
    let tupoksiFile: PublicFileRef | null = null;
    let strukturFile: PublicFileRef | null = null;
    let sekilasFile: PublicFileRef | null = null;
    let faqFile: PublicFileRef | null = null;
    let smapEtikFile: PublicFileRef | null = null;
    let smapIntegritasFile: PublicFileRef | null = null;
    let smapAntisuapFile: PublicFileRef | null = null;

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
        const filesRes = await client.query<PublicFileRef>(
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

    const statsRes = await client.query<PublikSipjakiData["statistik"]>(
      `SELECT
         (SELECT COUNT(*)::int FROM paket_pekerjaan WHERE deleted_at IS NULL AND status_verifikasi = 'TERVERIFIKASI' AND ($1::int IS NULL OR tahun = $1 OR ($1 BETWEEN tahun_mulai AND tahun_selesai))) AS total_paket_terverifikasi,
         (SELECT COALESCE(SUM(pk.nilai_kontrak), 0)::text FROM paket_pekerjaan pk JOIN master_sumber_dana sd ON sd.id = pk.sumber_dana_id WHERE pk.deleted_at IS NULL AND pk.status_verifikasi = 'TERVERIFIKASI' AND sd.kode <> 'NON_APBN_APBD' AND ($1::int IS NULL OR pk.tahun = $1 OR ($1 BETWEEN pk.tahun_mulai AND pk.tahun_selesai))) AS total_nilai_kontrak,
         (SELECT COUNT(*)::int FROM pemohon WHERE deleted_at IS NULL AND status_registrasi = 'TERDAFTAR' AND status_verifikasi = 'TERVERIFIKASI' AND jenis_pemohon IN ('BUJK', 'RANTAI_PASOK') AND (sub_jenis IS NULL OR sub_jenis <> 'PERORANGAN')) AS total_rekanan_terverifikasi,
         (SELECT COUNT(*)::int FROM pemohon_sdm ps JOIN pemohon p ON p.id = ps.pemohon_id AND p.deleted_at IS NULL WHERE ps.deleted_at IS NULL AND ps.status_verifikasi = 'TERVERIFIKASI') AS total_sdm_terverifikasi,
         (SELECT COUNT(*)::int FROM pemohon_sdm_sertifikat pss JOIN pemohon_sdm ps ON ps.id = pss.sdm_id AND ps.deleted_at IS NULL JOIN pemohon p ON p.id = ps.pemohon_id AND p.deleted_at IS NULL WHERE pss.deleted_at IS NULL AND pss.status_verifikasi = 'TERVERIFIKASI') AS total_sertifikat_terverifikasi,
         (SELECT COUNT(*)::int FROM berita WHERE deleted_at IS NULL AND status = 'PUBLISHED') AS total_berita_published,
         (SELECT COUNT(*)::int FROM peraturan WHERE deleted_at IS NULL AND status = 'PUBLISHED') AS total_peraturan_published`,
      [tahunFilter]
    );

    const k3Res = await client.query<PublikSipjakiData["kecelakaan"]>(
      `SELECT
         (SELECT COUNT(*)::int FROM kecelakaan WHERE deleted_at IS NULL) AS total_kejadian,
         (SELECT COUNT(*)::int FROM kecelakaan WHERE deleted_at IS NULL AND EXTRACT(YEAR FROM waktu AT TIME ZONE 'Asia/Jakarta')::int = COALESCE($1::int, EXTRACT(YEAR FROM NOW() AT TIME ZONE 'Asia/Jakarta')::int)) AS kejadian_tahun_berjalan,
         COALESCE((SELECT kecelakaan_nihil FROM konfigurasi_tahun WHERE ($1::int IS NULL AND aktif = TRUE) OR tahun = $1 ORDER BY tahun DESC LIMIT 1), FALSE) AS kecelakaan_nihil,
         (SELECT tahun FROM konfigurasi_tahun WHERE ($1::int IS NULL AND aktif = TRUE) OR tahun = $1 ORDER BY tahun DESC LIMIT 1) AS kecelakaan_nihil_tahun`,
      [tahunFilter]
    );

    const paketRes = await client.query<PublicPaketRow>(
      `SELECT pk.id, pk.nama, pk.tahun,
              CASE WHEN sd.kode = 'NON_APBN_APBD' THEN NULL ELSE pk.nilai_kontrak END AS nilai_kontrak,
              pk.progres_fisik, pk.status,
              pem.nama AS penyedia_nama,
              sd.nama AS sumber_dana_nama,
              jk.nama AS jenis_kontrak_nama
       FROM paket_pekerjaan pk
       JOIN pemohon pem ON pem.id = pk.penyedia_pemohon_id AND pem.deleted_at IS NULL
       JOIN master_sumber_dana sd ON sd.id = pk.sumber_dana_id
       JOIN master_jenis_kontrak jk ON jk.id = pk.jenis_kontrak_id
       WHERE pk.deleted_at IS NULL
         AND pk.status_verifikasi = 'TERVERIFIKASI'
         AND ($1::int IS NULL OR pk.tahun = $1 OR ($1 BETWEEN pk.tahun_mulai AND pk.tahun_selesai))
       ORDER BY pk.tahun DESC, pk.created_at DESC
       LIMIT 50`,
      [tahunFilter]
    );

    const beritaRes = await client.query<PublicBeritaRow>(
      `SELECT b.id, b.judul, b.slug, b.isi, b.dilihat, b.tgl_publish, b.created_at,
              b.file_id, f.nama_asli AS file_nama, f.mime AS file_mime
       FROM berita b
       LEFT JOIN file f ON f.id = b.file_id AND f.deleted_at IS NULL
       WHERE b.deleted_at IS NULL AND b.status = 'PUBLISHED'
       ORDER BY COALESCE(b.tgl_publish, b.created_at) DESC
       LIMIT 12`
    );

    const peraturanRes = await client.query<PublicPeraturanRow>(
      `SELECT p.id, p.kategori, p.judul, p.nomor, p.tahun,
              p.tautan_eksternal, p.file_id, p.created_at
       FROM peraturan p
       WHERE p.deleted_at IS NULL AND p.status = 'PUBLISHED'
       ORDER BY p.tahun DESC, p.created_at DESC
       LIMIT 20`
    );

    const pelatihanRes = await client.query<PublicPelatihanRow>(
      `SELECT p.id, p.tahun, p.nama, p.metode, p.kategori_peserta, p.lokasi, p.tanggal_mulai, p.tanggal_selesai,
              COUNT(pes.id) FILTER (WHERE pes.deleted_at IS NULL)::int AS jumlah_peserta
       FROM pelatihan p
       JOIN laporan_pelatihan lp ON lp.pelatihan_id = p.id AND lp.deleted_at IS NULL AND lp.status_verifikasi = 'TERVERIFIKASI'
       LEFT JOIN pelatihan_peserta pes ON pes.pelatihan_id = p.id
       WHERE p.deleted_at IS NULL
         AND ($1::int IS NULL OR p.tahun = $1)
       GROUP BY p.id
       ORDER BY p.tanggal_mulai DESC
       LIMIT 40`,
      [tahunFilter]
    );

    const kecelakaanRes = await client.query<PublicKecelakaanRow>(
      `SELECT k.id, k.lokasi, k.waktu, k.deskripsi,
              k.korban_meninggal, k.korban_luka,
              pk.nama AS paket_nama
       FROM kecelakaan k
       JOIN paket_pekerjaan pk ON pk.id = k.paket_id AND pk.deleted_at IS NULL
       WHERE k.deleted_at IS NULL
       ORDER BY k.waktu DESC
       LIMIT 40`
    );

    const rekananRes = await client.query<PublicBadanUsahaRow>(
      `SELECT id, nama, jenis_pemohon, kualifikasi_usaha, klasifikasi_usaha, asosiasi
       FROM pemohon
       WHERE deleted_at IS NULL
         AND status_verifikasi = 'TERVERIFIKASI'
         AND status_registrasi = 'TERDAFTAR'
         AND jenis_pemohon IN ('BUJK', 'RANTAI_PASOK')
         AND (sub_jenis IS NULL OR sub_jenis <> 'PERORANGAN')
       ORDER BY nama ASC
       LIMIT 60`
    );

    const tkkRes = await client.query<PublicTkkRow>(
      `SELECT s.id, s.nama, s.jabatan_kerja AS jabatan,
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
       GROUP BY s.id
       ORDER BY s.nama ASC
       LIMIT 80`
    );

    return {
      profil: profilRow
        ? {
            ...profilRow,
            data_pendukung: pickPublicDataPendukung(profilRow.data_pendukung),
            pelaksanaan_pengawasan: pickPublicPengawasan(profilRow.pelaksanaan_pengawasan),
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
      tkk: tkkRes.rows.map((t) => ({
        ...t,
        nama: maskPersonName(t.nama),
      })),
      paket: paketRes.rows,
      berita: beritaRes.rows,
      peraturan: peraturanRes.rows,
    };
  });

  return serializeDates(data);
}

export async function safePublicSipjakiData(): Promise<PublikSipjakiData | null> {
  try {
    return await fetchPublicSipjakiData(null);
  } catch {
    return null;
  }
}

export async function safePublishedBeritaList(): Promise<PublicBeritaRow[]> {
  try {
    const rows = await withTx({ role: "ANONIM", userId: null }, async (client) => {
      const res = await client.query<PublicBeritaRow>(
        `SELECT b.id, b.judul, b.slug, b.isi, b.dilihat, b.tgl_publish, b.created_at,
                b.file_id, f.nama_asli AS file_nama, f.mime AS file_mime
         FROM berita b
         LEFT JOIN file f ON f.id = b.file_id AND f.deleted_at IS NULL
         WHERE b.deleted_at IS NULL
         ORDER BY COALESCE(b.tgl_publish, b.created_at) DESC`
      );
      return res.rows;
    });
    return serializeDates(rows);
  } catch {
    return [];
  }
}

export async function safePublishedBeritaById(
  id: string
): Promise<PublicBeritaRow | null> {
  const uuidRe =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRe.test(id)) return null;
  try {
    const row = await withTx({ role: "ANONIM", userId: null }, async (client) => {
      const res = await client.query<PublicBeritaRow>(
        `SELECT b.id, b.judul, b.slug, b.isi, b.dilihat, b.tgl_publish, b.created_at,
                b.file_id, f.nama_asli AS file_nama, f.mime AS file_mime
         FROM berita b
         LEFT JOIN file f ON f.id = b.file_id AND f.deleted_at IS NULL
         WHERE b.id = $1 AND b.deleted_at IS NULL`,
        [id]
      );
      return res.rows[0] ?? null;
    });
    return row ? serializeDates(row) : null;
  } catch {
    return null;
  }
}

export async function safePublishedPeraturanData(): Promise<{
  items: PublicPeraturanRow[];
  kategori: Array<{ kode: string; nama: string }>;
}> {
  try {
    const data = await withTx({ role: "ANONIM", userId: null }, async (client) => {
      const itemsRes = await client.query<PublicPeraturanRow>(
        `SELECT p.id, p.kategori, p.judul, p.nomor, p.tahun,
                p.tautan_eksternal, p.file_id, p.created_at
         FROM peraturan p
         WHERE p.deleted_at IS NULL
         ORDER BY p.tahun DESC, p.created_at DESC`
      );
      const katRes = await client.query<{ kode: string; nama: string }>(
        `SELECT kode, nama FROM master_kategori_peraturan ORDER BY kode ASC`
      );
      return { items: itemsRes.rows, kategori: katRes.rows };
    });
    return serializeDates(data);
  } catch {
    return { items: [], kategori: [] };
  }
}

export function buildBreadcrumbSchema(
  items: Array<{ name: string; path: string }>
): Record<string, unknown> {
  const baseUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.path === "/" ? baseUrl : `${baseUrl}${item.path}`,
    })),
  };
}
