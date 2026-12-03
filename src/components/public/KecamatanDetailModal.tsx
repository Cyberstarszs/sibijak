"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Building2, CheckCircle2, ListFilter, MapPin, Minus, X } from "lucide-react";
import type { PublikSipjakiData } from "@/lib/public-data";
import type { DesaFeatureCollection } from "./KecamatanMiniMap";
import {
  computeKecamatanAnalytics,
  type KecamatanActivitySummary,
} from "./pamekasan-map-utils";

const KecamatanMiniMap = dynamic(() => import("./KecamatanMiniMap"), {
  ssr: false,
  loading: () => (
    <div className="pub-kmap-minimap-loading">Memuat peta batas desa/kelurahan…</div>
  ),
});

function SemiCircleGauge({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = 64;
  const cx = 84;
  const cy = 78;
  const halfCircumference = Math.PI * r;
  const filled = (clamped / 100) * halfCircumference;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
      <svg
        viewBox="0 0 168 92"
        width="168"
        height="92"
        role="img"
        aria-label={`${label}: ${clamped}%`}
      >
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="16"
          strokeLinecap="butt"
        />
        {clamped > 0 && (
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="#b91c1c"
            strokeWidth="16"
            strokeLinecap="butt"
            strokeDasharray={`${filled} ${halfCircumference}`}
          />
        )}
        <text
          x={cx}
          y={cy - 22}
          textAnchor="middle"
          fontSize="11"
          fill="#64748b"
          fontWeight="500"
        >
          Progres Fisik
        </text>
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          fontSize="21"
          fontWeight="700"
          fill="#15202e"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {clamped}%
        </text>
      </svg>
    </div>
  );
}

export function KecamatanDetailModal({
  summary,
  data,
  onClose,
}: {
  summary: KecamatanActivitySummary;
  data: PublikSipjakiData | null;
  onClose: () => void;
}) {
  const [desaGeo, setDesaGeo] = useState<DesaFeatureCollection | null>(null);
  const [geoFailed, setGeoFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setDesaGeo(null);
    setGeoFailed(false);

    fetch(`/geo/desa/${encodeURIComponent(summary.kode)}.json`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("Gagal memuat desa");
        return res.json() as Promise<DesaFeatureCollection>;
      })
      .then((json) => setDesaGeo(json))
      .catch((err) => {
        if ((err as Error).name !== "AbortError") setGeoFailed(true);
      });

    return () => controller.abort();
  }, [summary.kode]);

  const desaProps = useMemo(
    () => (desaGeo?.features ?? []).map((f) => f.properties),
    [desaGeo]
  );

  const analytics = useMemo(
    () => computeKecamatanAnalytics(summary, desaProps, data),
    [summary, desaProps, data]
  );

  const stats = data?.statistik;
  const tahun = data?.profil?.tahun ?? 2026;
  const maxProgresCount = Math.max(
    1,
    ...analytics.progresBuckets.map((b) => b.count)
  );
  const maxSumberTotal = Math.max(
    1,
    ...analytics.sumberDanaBuckets.map((b) => b.total)
  );

  const hasDistrictRecords =
    summary.paketMatches.length > 0 || summary.pelatihanMatches.length > 0;
  const listItems = hasDistrictRecords
    ? summary.paketMatches
    : (data?.paket ?? []).slice(0, 10);

  return (
    <div
      className="pub-kmap-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kmap-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pub-kmap-dialog">
        {/* Top Navy Header */}
        <header className="pub-kmap-header">
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span className="pub-kmap-header-icon" aria-hidden="true">
                <MapPin size={15} strokeWidth={2} />
              </span>
              <h3 id="kmap-modal-title" className="pub-kmap-header-title">
                Kecamatan {summary.kecamatan}
              </h3>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span className="pub-kmap-year-pill tabular">{tahun}</span>
              <span className="tabular" style={{ fontSize: "12.5px", color: "rgba(255,255,255,0.78)" }}>
                Kabupaten Pamekasan · {summary.desaCount} Desa/Kelurahan · Kode {summary.kode}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="pub-kmap-close-btn"
            aria-label="Tutup rincian kecamatan"
            onClick={onClose}
          >
            <X size={18} strokeWidth={2} />
          </button>
        </header>

        {/* 3-Column Analytics Body */}
        <div className="pub-kmap-body">
          {/* Column 1: Ringkasan, Sebaran Unsur, Gauge, Sumber Dana */}
          <section className="pub-kmap-col" aria-label="Ringkasan pembinaan kecamatan">
            <h4 className="pub-kmap-col-title">Ringkasan Pembinaan</h4>

            <div className="pub-kmap-stack-bars">
              <div className="pub-kmap-bar pub-kmap-bar-red tabular">
                {analytics.desaBelumCount} Desa/Kel. Belum Tercatat Paket
              </div>
              <div className="pub-kmap-bar pub-kmap-bar-navy tabular">
                {analytics.desaTercatatCount} Desa/Kel. Tercatat Kegiatan
              </div>
            </div>

            <div className="pub-kmap-sublabel">Sebaran Unsur Konstruksi</div>
            <div className="pub-kmap-tile-stack">
              <div
                className="pub-kmap-scale-tile"
                style={{ background: "#ea8c74", color: "#15202e", width: "100%" }}
              >
                <span className="tabular pub-kmap-scale-num">{summary.desaCount}</span>
                <span className="pub-kmap-scale-lbl">Desa / Kelurahan</span>
              </div>
              <div
                className="pub-kmap-scale-tile"
                style={{
                  background: "#eab308",
                  color: "#15202e",
                  width: summary.paketMatches.length > 0 ? "68%" : "52%",
                }}
              >
                <span className="tabular pub-kmap-scale-num">{summary.paketMatches.length}</span>
                <span className="pub-kmap-scale-lbl">Paket Teridentifikasi</span>
              </div>
              <div
                className="pub-kmap-scale-tile"
                style={{
                  background: "#b91c1c",
                  color: "#ffffff",
                  width: summary.pelatihanMatches.length > 0 ? "52%" : "42%",
                }}
              >
                <span className="tabular pub-kmap-scale-num">{summary.pelatihanMatches.length}</span>
                <span className="pub-kmap-scale-lbl">Pelatihan Wilayah</span>
              </div>
            </div>

            <h4 className="pub-kmap-col-title" style={{ marginTop: "6px" }}>
              {analytics.isDistrictScoped
                ? "Rata-rata Progres Kecamatan"
                : "Rata-rata Progres Kab. Pamekasan"}
            </h4>
            <SemiCircleGauge
              value={analytics.avgProgresPct}
              label={
                analytics.isDistrictScoped
                  ? "Rata-rata progres paket kecamatan"
                  : "Rata-rata progres paket kabupaten"
              }
            />

            <h4 className="pub-kmap-col-title" style={{ marginTop: "4px" }}>
              {analytics.isDistrictScoped
                ? "Sumber Dana Paket Kecamatan"
                : "Sumber Dana Paket (Kabupaten)"}
            </h4>
            {analytics.sumberDanaBuckets.length === 0 ? (
              <p style={{ margin: 0, fontSize: "12.5px", color: "var(--ink-muted)", textAlign: "center" }}>
                Belum ada data sumber dana terverifikasi.
              </p>
            ) : (
              <div className="pub-kmap-mini-stacked">
                <div className="pub-kmap-mini-stacked-cols">
                  {analytics.sumberDanaBuckets.map((item) => {
                    const totalH = Math.max(12, Math.round((item.total / maxSumberTotal) * 84));
                    const selH =
                      item.total > 0 ? Math.round((item.selesai / item.total) * totalH) : 0;
                    const berH = totalH - selH;
                    return (
                      <div key={item.label} className="pub-kmap-mini-col">
                        <span className="tabular pub-kmap-mini-count">{item.total}</span>
                        <div className="pub-kmap-mini-stack" style={{ height: `${totalH}px` }}>
                          {berH > 0 && (
                            <div
                              style={{ height: `${berH}px`, background: "#eab308", width: "100%" }}
                              title={`Berjalan: ${item.berjalan}`}
                            />
                          )}
                          {selH > 0 && (
                            <div
                              style={{ height: `${selH}px`, background: "#b91c1c", width: "100%" }}
                              title={`Selesai: ${item.selesai}`}
                            />
                          )}
                        </div>
                        <span className="pub-kmap-mini-xlabel">{item.label}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="pub-kmap-chart-legend">
                  <span>
                    <i style={{ background: "#b91c1c" }} /> Selesai
                  </span>
                  <span>
                    <i style={{ background: "#eab308" }} /> Berjalan
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Column 2: Peta Desa + Tabel Desa + Kelembagaan/Klasifikasi */}
          <section className="pub-kmap-col pub-kmap-col-center" aria-label="Peta dan daftar desa kecamatan">
            <div className="pub-kmap-center-head">
              <span style={{ fontSize: "14px", fontWeight: 600, color: "var(--ink)" }}>
                Sebaran Desa Kecamatan {summary.kecamatan}
              </span>
              <span className="pub-kmap-badge-card tabular">
                <ListFilter size={14} strokeWidth={1.75} aria-hidden="true" />
                {summary.desaCount} Desa / Kelurahan
              </span>
            </div>

            <div className="pub-kmap-minimap-wrap">
              {geoFailed ? (
                <div className="pub-kmap-minimap-loading">
                  Peta batas desa sedang tidak dapat dimuat.
                </div>
              ) : desaGeo ? (
                <KecamatanMiniMap desaGeo={desaGeo} desaRows={analytics.desaRows} />
              ) : (
                <div className="pub-kmap-minimap-loading">
                  Memuat peta desa Kecamatan {summary.kecamatan}…
                </div>
              )}
            </div>

            <div className="pub-kmap-table-wrap">
              <table className="pub-kmap-table">
                <thead>
                  <tr>
                    <th style={{ width: "44px" }}>No</th>
                    <th>Desa / Kelurahan</th>
                    <th style={{ width: "152px", textAlign: "right" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.desaRows.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ textAlign: "center", color: "var(--ink-muted)", padding: "14px" }}>
                        Memuat daftar desa/kelurahan…
                      </td>
                    </tr>
                  ) : (
                    analytics.desaRows.map((d, idx) => (
                      <tr key={d.kode_desa}>
                        <td className="tabular">{idx + 1}</td>
                        <td>{d.desa}</td>
                        <td style={{ textAlign: "right" }}>
                          {d.hasActivity ? (
                            <span className="pub-kmap-status-ok">
                              <CheckCircle2 size={12} strokeWidth={2} aria-hidden="true" />
                              Tercatat ({d.paketCount + d.pelatihanCount})
                            </span>
                          ) : (
                            <span className="pub-kmap-status-idle">
                              <Minus size={12} strokeWidth={2} aria-hidden="true" />
                              Wilayah Binaan
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "4px" }}>
              <h4 className="pub-kmap-col-title" style={{ margin: 0 }}>
                Status Paket &amp; Skala Penyedia Daerah
              </h4>
              <div className="pub-kmap-pairs-grid">
                <div className="pub-kmap-pair">
                  <span className="pub-kmap-pair-navy">Paket Selesai (Kec.)</span>
                  <span className="pub-kmap-pair-red tabular">{analytics.kecSelesaiCount} Paket</span>
                </div>
                <div className="pub-kmap-pair">
                  <span className="pub-kmap-pair-red tabular">{analytics.kecBerjalanCount} Paket</span>
                  <span className="pub-kmap-pair-navy">Paket Berjalan (Kec.)</span>
                </div>
                <div className="pub-kmap-pair">
                  <span className="pub-kmap-pair-navy">BUJK Kecil (Kab.)</span>
                  <span className="pub-kmap-pair-red tabular">{analytics.bujkKecilCount} Usaha</span>
                </div>
                <div className="pub-kmap-pair">
                  <span className="pub-kmap-pair-red tabular">
                    {analytics.bujkMenengahCount + analytics.bujkBesarCount} Usaha
                  </span>
                  <span className="pub-kmap-pair-navy">Menengah &amp; Besar</span>
                </div>
              </div>
              <div className="pub-kmap-footer-bar">
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Building2 size={14} strokeWidth={1.75} aria-hidden="true" />
                  {data?.profil?.bidang || "Bidang Jasa Konstruksi DPRKP"}
                </span>
                <span className="pub-kmap-footer-count tabular">
                  {stats?.total_rekanan_terverifikasi ?? 0} BUJK Terdaftar
                </span>
              </div>
            </div>
          </section>

          {/* Column 3: Bar Chart Progres & Blue Header Activity List */}
          <section className="pub-kmap-col" aria-label="Sebaran progres dan daftar kegiatan">
            <h4 className="pub-kmap-col-title">
              {analytics.isDistrictScoped
                ? "Distribusi Progres Paket Kecamatan"
                : "Distribusi Progres Paket Kabupaten"}
            </h4>

            <div className="pub-kmap-vchart">
              {analytics.progresBuckets.map((b) => {
                const barHeight =
                  b.count > 0 ? Math.max(22, Math.round((b.count / maxProgresCount) * 145)) : 4;
                return (
                  <div key={b.label} className="pub-kmap-vchart-col">
                    <div className="pub-kmap-vchart-track">
                      <div
                        className="pub-kmap-vchart-bar"
                        style={{
                          height: `${barHeight}px`,
                          background: b.count > 0 ? "#b91c1c" : "#e2e8f0",
                        }}
                      >
                        {b.count > 0 && (
                          <span className="pub-kmap-vchart-val tabular">{b.count}</span>
                        )}
                      </div>
                    </div>
                    <span className="pub-kmap-vchart-lbl tabular">{b.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="pub-kmap-blue-card">
              <div className="pub-kmap-blue-head">
                <ListFilter size={15} strokeWidth={2} aria-hidden="true" />
                <span>
                  {hasDistrictRecords
                    ? `Paket Tercatat (${summary.kecamatan})`
                    : "Paket Terverifikasi (Kab. Pamekasan)"}
                </span>
              </div>
              <div className="pub-kmap-blue-list">
                {listItems.length === 0 && summary.pelatihanMatches.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "12.5px", color: "var(--ink-muted)", padding: "12px" }}>
                    Belum ada paket pekerjaan terverifikasi yang ditayangkan.
                  </p>
                ) : (
                  <>
                    {listItems.map((pk) => (
                      <div key={pk.id} className="pub-kmap-blue-row">
                        <span
                          className="pub-kmap-dot"
                          style={{
                            background: pk.status === "SELESAI" ? "#1b3061" : "#b91c1c",
                          }}
                          aria-hidden="true"
                        />
                        <div style={{ minWidth: 0 }}>
                          <div className="pub-kmap-row-title">{pk.nama}</div>
                          <div className="pub-kmap-row-meta tabular">
                            {pk.tahun} · {pk.sumber_dana_nama} · Progres {Number(pk.progres_fisik ?? 0)}%
                          </div>
                        </div>
                      </div>
                    ))}
                    {summary.pelatihanMatches.map((pel) => (
                      <div key={pel.id} className="pub-kmap-blue-row">
                        <span
                          className="pub-kmap-dot"
                          style={{ background: "#0f766e" }}
                          aria-hidden="true"
                        />
                        <div style={{ minWidth: 0 }}>
                          <div className="pub-kmap-row-title">{pel.nama}</div>
                          <div className="pub-kmap-row-meta tabular">
                            Pelatihan {pel.tahun} · {pel.lokasi || summary.kecamatan}
                          </div>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
              <div className="pub-kmap-blue-foot">
                <Link href="/data-jakon?tab=paket" className="pub-section-more" onClick={onClose}>
                  Buka semua paket pekerjaan
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
