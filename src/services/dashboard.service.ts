import { DbContext, withTx } from "@/db/pool";

export interface SubItemCheck {
  label: string;
  ok: boolean;
  meta?: string;
  href: string;
}

export interface TahapIndikator {
  label: string;
  persen: number | null;
  meta: string;
  items: SubItemCheck[];
}

export interface TertibRincian {
  kode: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN";
  slug: string;
  judul: string;
  persen: number | null;
  tampilan: string;
  tahap: TahapIndikator[];
}

export interface IndikatorResult {
  kode: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN" | "SIPJAKI" | "PELATIHAN";
  label: string;
  persen: number | null;
  tampilan: string;
  pembilang: number;
  penyebut: number;
  detail: unknown;
}

export async function getDashboardWilayah(ctx: DbContext, tahun: number) {
  return withTx(ctx, async (client) => {
    const wilayahRes = await client.query<{ provinsi: string; kabupaten: string }>(
      "SELECT provinsi, kabupaten FROM konfigurasi_wilayah WHERE id = 1"
    );
    const wilayah = wilayahRes.rows[0] ?? {
      provinsi: "Jawa Timur",
      kabupaten: "Kabupaten Pamekasan",
    };

    const tertibRes = await client.query<{
      jenis_tertib: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN";
      penyebut: number;
      pembilang: number;
      persen: string | null;
    }>(
      `SELECT jenis_tertib, penyebut, pembilang, persen::text
       FROM v_dashboard_tertib
       WHERE tahun = $1`,
      [tahun]
    );

    const tertibMap = new Map(tertibRes.rows.map((r) => [r.jenis_tertib, r]));

    const buildTertibIndikator = async (
      kode: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN",
      label: string
    ): Promise<IndikatorResult> => {
      const row = tertibMap.get(kode);
      const penyebut = row?.penyebut ?? 0;
      const pembilang = row?.pembilang ?? 0;
      const persen =
        row && row.persen !== null && penyebut > 0
          ? Math.min(100, Number(row.persen))
          : null;

      const objekList = await client.query<{
        id: string;
        nama: string;
        tipe: string;
        terawasi_lengkap: boolean;
      }>(
        `SELECT DISTINCT o.id, o.nama, o.tipe,
           (
             EXISTS (
               SELECT 1 FROM permintaan_simak ps
               JOIN rencana r2 ON r2.id = ps.rencana_id AND r2.deleted_at IS NULL
               LEFT JOIN pemohon pem ON pem.id = o.pemohon_id AND pem.deleted_at IS NULL
               LEFT JOIN simak_definisi_sasaran sds
                 ON sds.simak_definisi_id = ps.simak_definisi_id
                AND sds.jenis_pemohon = pem.jenis_pemohon
               WHERE r2.tahun = $1
                 AND r2.jenis_tertib = $2
                 AND r2.status IN ('AKTIF_DISAHKAN', 'SELESAI')
                 AND ps.objek_id = o.id
                 AND ps.deleted_at IS NULL
                 AND COALESCE(sds.wajib, TRUE) = TRUE
             )
             AND NOT EXISTS (
               SELECT 1 FROM permintaan_simak ps
               JOIN rencana r2 ON r2.id = ps.rencana_id AND r2.deleted_at IS NULL
               LEFT JOIN pemohon pem ON pem.id = o.pemohon_id AND pem.deleted_at IS NULL
               LEFT JOIN simak_definisi_sasaran sds
                 ON sds.simak_definisi_id = ps.simak_definisi_id
                AND sds.jenis_pemohon = pem.jenis_pemohon
               WHERE r2.tahun = $1
                 AND r2.jenis_tertib = $2
                 AND r2.status IN ('AKTIF_DISAHKAN', 'SELESAI')
                 AND ps.objek_id = o.id
                 AND ps.deleted_at IS NULL
                 AND COALESCE(sds.wajib, TRUE) = TRUE
                 AND NOT EXISTS (
                   SELECT 1 FROM simak_isian si
                   WHERE si.permintaan_id = ps.id
                     AND si.deleted_at IS NULL
                     AND si.is_versi_aktif = TRUE
                     AND si.status_verifikasi = 'TERVERIFIKASI'
                 )
             )
           ) AS terawasi_lengkap
         FROM rencana r
         JOIN rencana_objek ro ON ro.rencana_id = r.id AND ro.deleted_at IS NULL
         JOIN objek o ON o.id = ro.objek_id AND o.deleted_at IS NULL
         WHERE r.deleted_at IS NULL
           AND r.tahun = $1
           AND r.jenis_tertib = $2
           AND r.status IN ('AKTIF_DISAHKAN', 'SELESAI')
           AND o.dalam_kewenangan = TRUE`,
        [tahun, kode]
      );

      return {
        kode,
        label,
        persen,
        tampilan: `${persen ?? 0}%`,
        pembilang,
        penyebut,
        detail: objekList.rows,
      };
    };

    const indUsaha = await buildTertibIndikator("USAHA", "Usaha");
    const indPenyelenggaraan = await buildTertibIndikator(
      "PENYELENGGARAAN",
      "Penyelenggaraan"
    );
    const indPemanfaatan = await buildTertibIndikator("PEMANFAATAN", "Pemanfaatan");

    // Indikator 4: SIPJAKI (6 komponen biner 0 atau 100)
    const opdRes = await client.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM profil_opd WHERE tahun = $1 AND deleted_at IS NULL",
      [tahun]
    );
    const paketRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM paket_pekerjaan
       WHERE deleted_at IS NULL
         AND status_verifikasi = 'TERVERIFIKASI'
         AND (tahun = $1 OR ($1 BETWEEN tahun_mulai AND tahun_selesai))`,
      [tahun]
    );
    const kecRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM kecelakaan
       WHERE deleted_at IS NULL AND EXTRACT(YEAR FROM waktu AT TIME ZONE 'Asia/Jakarta')::int = $1`,
      [tahun]
    );
    const tahunCfgRes = await client.query<{ kecelakaan_nihil: boolean }>(
      "SELECT kecelakaan_nihil FROM konfigurasi_tahun WHERE tahun = $1",
      [tahun]
    );
    const beritaRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM berita
       WHERE deleted_at IS NULL AND status = 'PUBLISHED'
         AND EXTRACT(YEAR FROM COALESCE(tgl_publish, created_at) AT TIME ZONE 'Asia/Jakarta')::int = $1`,
      [tahun]
    );
    const peraturanRes = await client.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM peraturan WHERE deleted_at IS NULL AND status = 'PUBLISHED'"
    );
    const pelRes = await client.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM pelatihan WHERE deleted_at IS NULL AND tahun = $1",
      [tahun]
    );

    const komponenSipjaki = [
      {
        komponen: "Profil OPD Lengkap",
        terpenuhi: Number(opdRes.rows[0]?.cnt ?? 0) > 0,
      },
      {
        komponen: "Paket Pekerjaan (>=1)",
        terpenuhi: Number(paketRes.rows[0]?.cnt ?? 0) > 0,
      },
      {
        komponen: "Data Kecelakaan / Deklarasi Nihil",
        terpenuhi:
          Number(kecRes.rows[0]?.cnt ?? 0) > 0 ||
          Boolean(tahunCfgRes.rows[0]?.kecelakaan_nihil),
      },
      {
        komponen: "Berita Published (>=1)",
        terpenuhi: Number(beritaRes.rows[0]?.cnt ?? 0) > 0,
      },
      {
        komponen: "Peraturan Published (>=1)",
        terpenuhi: Number(peraturanRes.rows[0]?.cnt ?? 0) > 0,
      },
      {
        komponen: "Kegiatan Pelatihan (>=1)",
        terpenuhi: Number(pelRes.rows[0]?.cnt ?? 0) > 0,
      },
    ];

    const sipjakiTerpenuhi = komponenSipjaki.filter((k) => k.terpenuhi).length;
    const sipjakiPersen = Number(((sipjakiTerpenuhi / 6) * 100).toFixed(2));
    const indSipjaki: IndikatorResult = {
      kode: "SIPJAKI",
      label: "SIBIJAK",
      persen: sipjakiPersen,
      tampilan: `${sipjakiPersen}%`,
      pembilang: sipjakiTerpenuhi,
      penyebut: 6,
      detail: komponenSipjaki,
    };

    // Indikator 5: Pelatihan
    const pelRekapRes = await client.query<{
      target: number | null;
      total_tkk: number;
      terpenuhi: number;
      capaian_persen: string | null;
    }>(
      "SELECT target, total_tkk, terpenuhi, capaian_persen::text FROM v_rekap_pelatihan WHERE tahun = $1",
      [tahun]
    );
    const pelRekap = pelRekapRes.rows[0];
    const pelTarget = pelRekap?.target ?? 0;
    const pelTerpenuhi = pelRekap?.terpenuhi ?? 0;
    const pelPersen =
      pelRekap && pelRekap.capaian_persen !== null
        ? Math.min(100, Number(pelRekap.capaian_persen))
        : null;

    const indPelatihan: IndikatorResult = {
      kode: "PELATIHAN",
      label: "Pelatihan",
      persen: pelPersen,
      tampilan: `${pelPersen ?? 0}%`,
      pembilang: pelTerpenuhi,
      penyebut: pelTarget,
      detail: {
        target: pelRekap?.target ?? null,
        total_tkk: pelRekap?.total_tkk ?? 0,
        terpenuhi: pelTerpenuhi,
        capaian_rekap_asli:
          pelRekap?.capaian_persen !== null && pelRekap?.capaian_persen !== undefined
            ? Number(pelRekap.capaian_persen)
            : null,
      },
    };

    const indikator = [
      indUsaha,
      indPenyelenggaraan,
      indPemanfaatan,
      indSipjaki,
      indPelatihan,
    ];

    // Rincian Indikator nyata lintas tahap untuk setiap Tertib (Perencanaan, Simak, Rekomendasi, Pelaporan)
    const rekapRes = await client.query<{ modul: string; cnt: number }>(
      `SELECT modul, COUNT(*)::int AS cnt
       FROM perencanaan_rekap_tahunan
       WHERE tahun = $1 AND deleted_at IS NULL AND status_verifikasi = 'TERVERIFIKASI'
       GROUP BY modul`,
      [tahun]
    );
    const rekapMap = new Map(rekapRes.rows.map((r) => [r.modul, r.cnt]));

    const buildTertibRincian = async (
      ind: IndikatorResult,
      slug: string,
      judul: string
    ): Promise<TertibRincian> => {
      const planRes = await client.query<{
        total_rencana: number;
        disahkan: number;
        total_pagu: string;
        total_objek: number;
        total_jadwal: number;
        total_penugasan: number;
      }>(
        `SELECT
           COUNT(DISTINCT r.id)::int AS total_rencana,
           COUNT(DISTINCT r.id) FILTER (WHERE r.status IN ('AKTIF_DISAHKAN', 'SELESAI'))::int AS disahkan,
           COALESCE((
             SELECT SUM(r2.anggaran_pagu)
             FROM rencana r2
             WHERE r2.deleted_at IS NULL AND r2.tahun = $1 AND r2.jenis_tertib = $2
           ), 0)::text AS total_pagu,
           COUNT(DISTINCT ro.id)::int AS total_objek,
           COUNT(DISTINCT ro.id) FILTER (WHERE ro.jadwal_mulai IS NOT NULL AND ro.jadwal_selesai IS NOT NULL)::int AS total_jadwal,
           COUNT(DISTINCT pn.id)::int AS total_penugasan
         FROM rencana r
         LEFT JOIN rencana_objek ro ON ro.rencana_id = r.id AND ro.deleted_at IS NULL
         LEFT JOIN penugasan pn ON pn.rencana_id = r.id AND pn.deleted_at IS NULL
         WHERE r.deleted_at IS NULL AND r.tahun = $1 AND r.jenis_tertib = $2`,
        [tahun, ind.kode]
      );
      const pr = planRes.rows[0];

      const sdmsOk = (pr?.total_penugasan ?? 0) > 0 || (rekapMap.get("SDM") ?? 0) > 0;
      const timelineOk = (pr?.total_jadwal ?? 0) > 0 || (rekapMap.get("TIMELINE") ?? 0) > 0;
      const anggaranOk = Number(pr?.total_pagu ?? 0) > 0 || (rekapMap.get("ANGGARAN") ?? 0) > 0;
      const pemetaanOk = (pr?.total_objek ?? 0) > 0 || (rekapMap.get("PEMETAAN") ?? 0) > 0;
      const targetOk = (pr?.disahkan ?? 0) > 0 || (rekapMap.get("TARGET") ?? 0) > 0;

      const planChecks: SubItemCheck[] = [
        { label: "SDM", ok: sdmsOk, href: `/admin/pengawasan/${slug}?tab=perencanaan` },
        { label: "Jadwal", ok: timelineOk, href: `/admin/pengawasan/${slug}?tab=perencanaan` },
        { label: "Anggaran", ok: anggaranOk, href: `/admin/pengawasan/${slug}?tab=perencanaan` },
        { label: "Pemetaan", ok: pemetaanOk, href: `/admin/pengawasan/${slug}?tab=perencanaan` },
        { label: "Target", ok: targetOk, href: `/admin/pengawasan/${slug}?tab=perencanaan` },
      ];
      const planOkCount = planChecks.filter((c) => c.ok).length;
      const planPct = Math.round((planOkCount / planChecks.length) * 100);

      const simakRes = await client.query<{
        kode: string;
        total_permintaan: number;
        terverifikasi: number;
      }>(
        `SELECT sd.kode,
                COUNT(ps.id)::int AS total_permintaan,
                COUNT(ps.id) FILTER (
                  WHERE EXISTS (
                    SELECT 1 FROM simak_isian si
                    WHERE si.permintaan_id = ps.id
                      AND si.deleted_at IS NULL
                      AND si.is_versi_aktif = TRUE
                      AND si.status_verifikasi = 'TERVERIFIKASI'
                  )
                )::int AS terverifikasi
         FROM simak_definisi sd
         LEFT JOIN permintaan_simak ps
           ON ps.simak_definisi_id = sd.id
          AND ps.deleted_at IS NULL
          AND (
            EXISTS (
              SELECT 1 FROM rencana r
              WHERE r.id = ps.rencana_id
                AND r.tahun = $1
                AND r.jenis_tertib = $2
                AND r.deleted_at IS NULL
            )
            OR (ps.rencana_id IS NULL AND EXTRACT(YEAR FROM ps.created_at AT TIME ZONE 'Asia/Jakarta')::int = $1)
          )
         WHERE sd.jenis_tertib = $2
         GROUP BY sd.kode
         ORDER BY sd.kode ASC`,
        [tahun, ind.kode]
      );
      const totalSimak = simakRes.rows.reduce((s, x) => s + x.total_permintaan, 0);
      const verSimak = simakRes.rows.reduce((s, x) => s + x.terverifikasi, 0);
      const simakPct = totalSimak > 0 ? Math.round((verSimak / totalSimak) * 100) : 0;

      const rekRes = await client.query<{ total: number; selesai: number }>(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE r.status = 'SELESAI')::int AS selesai
         FROM rekomendasi r
         JOIN simak_isian si ON si.id = r.simak_isian_id AND si.deleted_at IS NULL
         JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
         JOIN objek o ON o.id = r.objek_id AND o.deleted_at IS NULL
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         WHERE r.deleted_at IS NULL
           AND sd.jenis_tertib = $2
           AND EXTRACT(YEAR FROM COALESCE(si.tanggal_pengawasan::timestamptz, r.created_at) AT TIME ZONE 'Asia/Jakarta')::int = $1`,
        [tahun, ind.kode]
      );
      const totalRek = rekRes.rows[0]?.total ?? 0;
      const selesaiRek = rekRes.rows[0]?.selesai ?? 0;
      const rekPct = totalRek > 0 ? Math.round((selesaiRek / totalRek) * 100) : null;

      const lapRes = await client.query<{ total: number; verified: number }>(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status = 'TERVERIFIKASI')::int AS verified
         FROM laporan_pengawasan
         WHERE deleted_at IS NULL
           AND tahun = $1
           AND (jenis_tertib IS NULL OR jenis_tertib = $2)`,
        [tahun, ind.kode]
      );
      const totalLap = lapRes.rows[0]?.total ?? 0;
      const verLap = lapRes.rows[0]?.verified ?? 0;
      const lapPct = totalLap > 0 ? Math.round((verLap / totalLap) * 100) : 0;

      return {
        kode: ind.kode as TertibRincian["kode"],
        slug,
        judul,
        persen: ind.persen,
        tampilan: ind.tampilan,
        tahap: [
          {
            label: "1. Perencanaan",
            persen: planPct,
            meta: `${planOkCount}/5 modul`,
            items: planChecks,
          },
          {
            label: "2. Daftar Simak",
            persen: simakPct,
            meta: totalSimak > 0 ? `${verSimak}/${totalSimak} simak` : "0 permintaan",
            items: simakRes.rows.map((s) => ({
              label: `Simak ${s.kode}`,
              ok: s.total_permintaan > 0 && s.terverifikasi === s.total_permintaan,
              meta: s.total_permintaan > 0 ? `${s.terverifikasi}/${s.total_permintaan}` : "0",
              href: `/admin/pengawasan/${slug}?tab=simak`,
            })),
          },
          {
            label: "3. Rekomendasi",
            persen: rekPct,
            meta: totalRek > 0 ? `${selesaiRek}/${totalRek} selesai` : "0 temuan",
            items: [
              {
                label: "Rekomendasi",
                ok: totalRek > 0 && selesaiRek === totalRek,
                meta: `${selesaiRek}/${totalRek}`,
                href: `/admin/pengawasan/${slug}?tab=rekomendasi`,
              },
            ],
          },
          {
            label: "4. Pelaporan",
            persen: lapPct,
            meta: totalLap > 0 ? `${verLap}/${totalLap} terverifikasi` : "0 laporan",
            items: [
              {
                label: "Pelaporan",
                ok: verLap > 0,
                meta: `${verLap}/${totalLap}`,
                href: `/admin/pengawasan/${slug}?tab=pelaporan`,
              },
            ],
          },
        ],
      };
    };

    const rincian_tertib = [
      await buildTertibRincian(indUsaha, "usaha", "Pengawasan Tertib Usaha"),
      await buildTertibRincian(indPenyelenggaraan, "penyelenggaraan", "Pengawasan Tertib Penyelenggaraan"),
      await buildTertibRincian(indPemanfaatan, "pemanfaatan", "Pengawasan Tertib Pemanfaatan"),
    ];

    return {
      tahun,
      wilayah,
      indikator,
      rincian_tertib,
      radar: indikator.map((i) => ({
        label: i.label,
        nilai: i.persen ?? 0,
        isNa: i.persen === null,
      })),
    };
  });
}
