import type { PublikSipjakiData } from "@/lib/public-data";

export interface KecamatanProperties {
  kode: string;
  kecamatan: string;
  desa_count: number;
}

export interface DesaProperties {
  kode_desa: string;
  desa: string;
  kode_kec: string;
  kecamatan: string;
}

export interface KecamatanActivitySummary {
  kode: string;
  kecamatan: string;
  desaCount: number;
  paketMatches: PublikSipjakiData["paket"];
  pelatihanMatches: PublikSipjakiData["pelatihan"];
  kecelakaanMatches: PublikSipjakiData["kecelakaan_items"];
  totalAktivitas: number;
}

export interface DesaActivityRow {
  kode_desa: string;
  desa: string;
  paketCount: number;
  pelatihanCount: number;
  k3Count: number;
  hasActivity: boolean;
}

export interface ProgresBucket {
  label: string;
  count: number;
}

export interface SumberDanaBucket {
  label: string;
  selesai: number;
  berjalan: number;
  total: number;
}

export interface KecamatanModalAnalytics {
  isDistrictScoped: boolean;
  desaRows: DesaActivityRow[];
  desaTercatatCount: number;
  desaBelumCount: number;
  kecSelesaiCount: number;
  kecBerjalanCount: number;
  avgProgresPct: number;
  progresBuckets: ProgresBucket[];
  sumberDanaBuckets: SumberDanaBucket[];
  bujkKecilCount: number;
  bujkMenengahCount: number;
  bujkBesarCount: number;
  bujkLainnyaCount: number;
}

/** Builds a case-insensitive matcher for a Kabupaten Pamekasan subdistrict name. */
export function buildKecamatanMatcher(name: string): RegExp {
  const normalized = name.trim().toLowerCase();
  if (normalized === "pamekasan") {
    return /\b(?:kec(?:\.|amatan)?\s+pamekasan|kota\s+pamekasan)\b/i;
  }
  if (normalized === "batu marmar") {
    return /\bbatu\s*marmar\b/i;
  }
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i");
}

/** Builds a safe case-insensitive matcher for a village or kelurahan name. */
export function buildDesaMatcher(desaName: string): RegExp {
  const normalized = desaName.trim().toLowerCase();
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (normalized.length <= 4) {
    return new RegExp(`\\b(?:desa|kel(?:\\.|urahan)?)\\s+${escaped}\\b`, "i");
  }
  return new RegExp(`\\b${escaped}\\b`, "i");
}

/** Matches public construction packages, training sessions, and K3 notes to a kecamatan. */
export function summarizeKecamatanActivity(
  props: KecamatanProperties,
  data: PublikSipjakiData | null
): KecamatanActivitySummary {
  const rx = buildKecamatanMatcher(props.kecamatan);
  const paketMatches = (data?.paket ?? []).filter((p) => rx.test(p.nama || ""));
  const pelatihanMatches = (data?.pelatihan ?? []).filter((p) =>
    rx.test(`${p.lokasi ?? ""} ${p.nama ?? ""}`)
  );
  const kecelakaanMatches = (data?.kecelakaan_items ?? []).filter((k) =>
    rx.test(`${k.lokasi ?? ""} ${k.paket_nama ?? ""}`)
  );

  return {
    kode: props.kode,
    kecamatan: props.kecamatan,
    desaCount: props.desa_count ?? 0,
    paketMatches,
    pelatihanMatches,
    kecelakaanMatches,
    totalAktivitas: paketMatches.length + pelatihanMatches.length,
  };
}

/** Computes aggregate map widget metrics from GeoJSON districts and verified public data. */
export function computeMapOverview(
  features: KecamatanProperties[],
  data: PublikSipjakiData | null
) {
  const summaries = features.map((f) => summarizeKecamatanActivity(f, data));
  const totalKecamatan = features.length;
  const totalDesa = features.reduce((acc, f) => acc + (f.desa_count || 0), 0);
  const matchedKecamatanCount = summaries.filter((s) => s.totalAktivitas > 0).length;

  const paketList = data?.paket ?? [];
  const avgProgresFisik =
    paketList.length > 0
      ? Math.round(
          paketList.reduce((acc, item) => acc + Number(item.progres_fisik ?? 0), 0) /
            paketList.length
        )
      : null;

  return {
    totalKecamatan,
    totalDesa,
    matchedKecamatanCount,
    avgProgresFisik,
  };
}

function shortSumberDanaLabel(raw: string): string {
  const low = raw.toLowerCase();
  if (low.includes("apbd kabupaten")) return "APBD Kab";
  if (low.includes("dau")) return "DAU";
  if (low.includes("dak")) return "DAK";
  if (low.includes("apbn")) return "APBN";
  if (low.includes("non-apbn") || low.includes("swasta")) return "Swasta";
  return raw.length > 10 ? `${raw.slice(0, 9)}…` : raw;
}

/** Computes real domain analytics for the 3-column kecamatan detail modal. */
export function computeKecamatanAnalytics(
  summary: KecamatanActivitySummary,
  desaList: DesaProperties[],
  data: PublikSipjakiData | null
): KecamatanModalAnalytics {
  const allPaket = data?.paket ?? [];
  const allPelatihan = data?.pelatihan ?? [];
  const allK3 = data?.kecelakaan_items ?? [];

  const desaRows: DesaActivityRow[] = desaList.map((d) => {
    const rx = buildDesaMatcher(d.desa);
    const paketCount = allPaket.filter((p) => rx.test(p.nama || "")).length;
    const pelatihanCount = allPelatihan.filter((pel) =>
      rx.test(`${pel.lokasi ?? ""} ${pel.nama ?? ""}`)
    ).length;
    const k3Count = allK3.filter((k) =>
      rx.test(`${k.lokasi ?? ""} ${k.paket_nama ?? ""}`)
    ).length;
    return {
      kode_desa: d.kode_desa,
      desa: d.desa,
      paketCount,
      pelatihanCount,
      k3Count,
      hasActivity: paketCount + pelatihanCount + k3Count > 0,
    };
  });

  const desaTercatatCount = desaRows.filter((r) => r.hasActivity).length;
  const desaBelumCount = Math.max(0, desaList.length - desaTercatatCount);

  const kecSelesaiCount = summary.paketMatches.filter(
    (p) => p.status === "SELESAI"
  ).length;
  const kecBerjalanCount = Math.max(0, summary.paketMatches.length - kecSelesaiCount);

  const isDistrictScoped = summary.paketMatches.length > 0;
  const scopedPaket = isDistrictScoped ? summary.paketMatches : allPaket;

  const avgProgresPct =
    scopedPaket.length > 0
      ? Math.round(
          scopedPaket.reduce((acc, p) => acc + Number(p.progres_fisik ?? 0), 0) /
            scopedPaket.length
        )
      : 0;

  const progresBuckets: ProgresBucket[] = [
    { label: "0%", count: 0 },
    { label: "1–50%", count: 0 },
    { label: "51–99%", count: 0 },
    { label: "100%", count: 0 },
  ];
  for (const p of scopedPaket) {
    const pct = Number(p.progres_fisik ?? 0);
    if (pct <= 0) progresBuckets[0].count += 1;
    else if (pct <= 50) progresBuckets[1].count += 1;
    else if (pct < 100) progresBuckets[2].count += 1;
    else progresBuckets[3].count += 1;
  }

  const sdMap = new Map<string, SumberDanaBucket>();
  for (const p of scopedPaket) {
    const label = shortSumberDanaLabel(p.sumber_dana_nama || "Lainnya");
    const entry = sdMap.get(label) ?? { label, selesai: 0, berjalan: 0, total: 0 };
    if (p.status === "SELESAI") entry.selesai += 1;
    else entry.berjalan += 1;
    entry.total += 1;
    sdMap.set(label, entry);
  }
  const sumberDanaBuckets = Array.from(sdMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  let bujkKecilCount = 0;
  let bujkMenengahCount = 0;
  let bujkBesarCount = 0;
  let bujkLainnyaCount = 0;
  for (const b of data?.badan_usaha ?? []) {
    const q = (b.kualifikasi_usaha ?? "").toLowerCase();
    if (q.includes("kecil")) bujkKecilCount += 1;
    else if (q.includes("menengah")) bujkMenengahCount += 1;
    else if (q.includes("besar")) bujkBesarCount += 1;
    else bujkLainnyaCount += 1;
  }

  return {
    isDistrictScoped,
    desaRows,
    desaTercatatCount,
    desaBelumCount,
    kecSelesaiCount,
    kecBerjalanCount,
    avgProgresPct,
    progresBuckets,
    sumberDanaBuckets,
    bujkKecilCount,
    bujkMenengahCount,
    bujkBesarCount,
    bujkLainnyaCount,
  };
}
