import type { PublikSipjakiData } from "@/lib/public-data";

export interface KecamatanProperties {
  kode: string;
  kecamatan: string;
  desa_count: number;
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
