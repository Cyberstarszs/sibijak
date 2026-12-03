"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MapPin, X } from "lucide-react";
import { StatusBadge } from "@/components/ui";
import type { PublikSipjakiData } from "@/lib/public-data";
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
        <Link href="/paket" className="pub-section-more">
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
        <div
          className="pub-map-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-kecamatan-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="pub-map-modal-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
              <div>
                <h3
                  id="modal-kecamatan-title"
                  style={{ margin: 0, fontSize: "18px", fontWeight: 600, color: "var(--ink)" }}
                >
                  Kecamatan {selected.kecamatan}
                </h3>
                <p className="tabular" style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--ink-secondary)" }}>
                  {selected.desaCount} desa/kelurahan · Kode wilayah {selected.kode}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-label="Tutup rincian kecamatan"
                onClick={() => setSelected(null)}
              >
                <X size={16} strokeWidth={1.75} />
                <span>Tutup</span>
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" }}>
              <div className="pub-staff-tile">
                <div className="pub-staff-label">Paket Tercatat</div>
                <div className="tabular pub-staff-value">{selected.paketMatches.length}</div>
              </div>
              <div className="pub-staff-tile">
                <div className="pub-staff-label">Pelatihan</div>
                <div className="tabular pub-staff-value">{selected.pelatihanMatches.length}</div>
              </div>
              <div className="pub-staff-tile">
                <div className="pub-staff-label">Catatan K3</div>
                <div className="tabular pub-staff-value">{selected.kecelakaanMatches.length}</div>
              </div>
            </div>

            {selected.paketMatches.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 600, color: "var(--ink)" }}>
                  Paket Pekerjaan Teridentifikasi
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {selected.paketMatches.slice(0, 6).map((p) => (
                    <div
                      key={p.id}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "8px",
                        border: "1px solid var(--border)",
                        background: "var(--surface-subtle)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: "13.5px", fontWeight: 500, color: "var(--ink)" }}>
                          {p.nama}
                        </div>
                        <div className="tabular" style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "2px" }}>
                          Tahun {p.tahun ?? "-"} · {p.sumber_dana_nama ?? "APBD/Umum"}
                        </div>
                      </div>
                      <StatusBadge status={p.status} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selected.pelatihanMatches.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 600, color: "var(--ink)" }}>
                  Kegiatan Pelatihan Wilayah
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {selected.pelatihanMatches.slice(0, 4).map((pel) => (
                    <div
                      key={pel.id}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "8px",
                        border: "1px solid var(--border)",
                        background: "var(--surface-subtle)",
                      }}
                    >
                      <div style={{ fontSize: "13.5px", fontWeight: 500, color: "var(--ink)" }}>
                        {pel.nama}
                      </div>
                      <div className="tabular" style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "2px" }}>
                        {pel.lokasi || "Kabupaten Pamekasan"} · Tahun {pel.tahun ?? "-"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selected.paketMatches.length === 0 && selected.pelatihanMatches.length === 0 && (
              <p style={{ margin: 0, fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.55 }}>
                Belum ada paket pekerjaan atau pelatihan yang mencantumkan nama Kecamatan {selected.kecamatan} pada judul atau lokasi kegiatan. Seluruh data kabupaten tetap tersedia pada halaman daftar paket dan pelatihan.
              </p>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
              <Link href="/paket" className="btn btn-primary btn-sm">
                Buka Daftar Paket Pekerjaan
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
