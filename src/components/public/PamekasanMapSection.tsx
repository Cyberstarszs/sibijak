"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MapPin } from "lucide-react";
import type { PublikSipjakiData } from "@/lib/public-data";
import { KecamatanDetailModal } from "./KecamatanDetailModal";
import type { PamekasanFeatureCollection } from "./PamekasanLeafletCanvas";
import {
  computeMapOverview,
  type KecamatanActivitySummary,
} from "./pamekasan-map-utils";

const PamekasanLeafletCanvas = dynamic(() => import("./PamekasanLeafletCanvas"), {
  ssr: false,
  loading: () => (
    <div className="pub-map-loading">Memuat peta Kabupaten Pamekasan…</div>
  ),
});

export function PamekasanMapSection({
  data,
}: {
  data: PublikSipjakiData | null;
}) {
  const [geoData, setGeoData] = useState<PamekasanFeatureCollection | null>(null);
  const [geoError, setGeoError] = useState(false);
  const [selected, setSelected] = useState<KecamatanActivitySummary | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/geo/pamekasan-kecamatan.json", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Gagal memuat batas kecamatan");
        return res.json() as Promise<PamekasanFeatureCollection>;
      })
      .then((json) => setGeoData(json))
      .catch((err) => {
        if ((err as Error).name !== "AbortError") {
          setGeoError(true);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  const featureProps = useMemo(
    () => (geoData?.features ?? []).map((f) => f.properties),
    [geoData]
  );

  const overview = useMemo(
    () => computeMapOverview(featureProps, data),
    [featureProps, data]
  );

  const stats = data?.statistik;
  const totalKec = overview.totalKecamatan || 13;
  const totalDesa = overview.totalDesa || 189;

  let progressLabel = `Wilayah terpetakan: ${totalKec} dari ${totalKec} kecamatan`;
  let progressPct = 100;
  if (overview.matchedKecamatanCount > 0) {
    progressPct = Math.round((overview.matchedKecamatanCount / totalKec) * 100);
    progressLabel = `Lokasi tercatat pada nama paket: ${overview.matchedKecamatanCount} dari ${totalKec} kecamatan`;
  } else if (overview.avgProgresFisik !== null) {
    progressPct = Math.min(100, Math.max(0, overview.avgProgresFisik));
    progressLabel = `Rata-rata progres fisik paket: ${progressPct}%`;
  }

  return (
    <section
      className="pub-map-section"
      aria-labelledby="heading-peta-pamekasan"
    >
      <div className="pub-map-head">
        <div>
          <h2
            id="heading-peta-pamekasan"
            style={{ margin: 0, fontSize: "20px", fontWeight: 600, color: "var(--ink)" }}
          >
            Pemantauan Pembinaan Jasa Konstruksi Kabupaten Pamekasan
          </h2>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "14px",
              color: "var(--ink-secondary)",
              maxWidth: "70ch",
              lineHeight: 1.55,
            }}
          >
            Pemantauan pembinaan jasa konstruksi pada seluruh kecamatan di Kabupaten Pamekasan
            untuk mendukung kepatuhan aturan serta transparansi pembangunan daerah.
          </p>
        </div>
        <Link href="/data-jakon?tab=paket" className="pub-section-more">
          Lihat semua paket
        </Link>
      </div>

      <div className="pub-map-shell">
        {geoError ? (
          <div className="pub-map-loading">
            Peta batas wilayah sedang tidak tersedia. Data wilayah tetap dapat diakses melalui daftar paket dan penyedia.
          </div>
        ) : geoData ? (
          <PamekasanLeafletCanvas
            geoData={geoData}
            data={data}
            selectedKode={selected?.kode ?? null}
            onSelectKecamatan={(summary) => setSelected(summary)}
          />
        ) : (
          <div className="pub-map-loading">Menyiapkan peta Kabupaten Pamekasan…</div>
        )}

        <aside
          className="pub-map-widget-topright"
          aria-label="Ringkasan wilayah Kabupaten Pamekasan"
        >
          <div className="pub-map-widget-icon">
            <MapPin size={18} strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div>
            <div
              className="tabular"
              style={{ fontSize: "20px", fontWeight: 700, color: "var(--ink)", lineHeight: 1.2 }}
            >
              {totalKec} Kecamatan
            </div>
            <div
              className="tabular"
              style={{ fontSize: "12.5px", color: "var(--ink-secondary)", marginTop: "3px" }}
            >
              Kabupaten Pamekasan ({totalDesa} desa/kelurahan)
            </div>
          </div>
        </aside>

        <aside
          className="pub-map-widget-bottomleft"
          aria-label="Ringkasan cakupan data konstruksi daerah"
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)" }}>
              Sebaran Data Daerah
            </span>
            <span className="pub-map-pill tabular">{totalKec} Kecamatan</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <div
                className="tabular"
                style={{ fontSize: "22px", fontWeight: 700, color: "#1b3061", lineHeight: 1.15 }}
              >
                {stats?.total_paket_terverifikasi ?? 0}
              </div>
              <div style={{ fontSize: "12px", color: "var(--ink-secondary)", marginTop: "3px" }}>
                Paket Terverifikasi
              </div>
            </div>
            <div>
              <div
                className="tabular"
                style={{ fontSize: "22px", fontWeight: 700, color: "#9c6a43", lineHeight: 1.15 }}
              >
                {stats?.total_rekanan_terverifikasi ?? 0}
              </div>
              <div style={{ fontSize: "12px", color: "var(--ink-secondary)", marginTop: "3px" }}>
                Penyedia Jasa
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px", paddingTop: "6px", borderTop: "1px solid var(--border)" }}>
            <span className="tabular" style={{ fontSize: "12px", color: "var(--ink-secondary)" }}>
              {progressLabel}
            </span>
            <div
              className="pub-map-progress-track"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={progressLabel}
            >
              <div className="pub-map-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        </aside>
      </div>

      <div className="pub-map-legend">
        <span className="pub-map-legend-item">
          <span className="pub-map-legend-swatch" style={{ background: "#1b3061" }} />
          <span>Kecamatan dengan catatan paket/kegiatan</span>
        </span>
        <span className="pub-map-legend-item">
          <span className="pub-map-legend-swatch" style={{ background: "#9c6a43" }} />
          <span>Wilayah pembinaan Kabupaten Pamekasan</span>
        </span>
        <span style={{ marginLeft: "auto", fontSize: "12px", color: "var(--ink-muted)" }}>
          Klik wilayah kecamatan pada peta untuk melihat rincian.
        </span>
      </div>

      {selected && (
        <KecamatanDetailModal
          summary={selected}
          data={data}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
