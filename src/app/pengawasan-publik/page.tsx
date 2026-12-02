"use client";

import React, { useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { CompactCell } from "@/components/TableDetail";
import { AlertBanner, EmptyState, StatCard } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";

interface KecelakaanPublikRow {
  id: string;
  lokasi: string;
  waktu: string;
  deskripsi: string;
  masalah: string | null;
  korban_meninggal: number;
  korban_luka: number;
  kerugian_rupiah: string;
  paket_nama: string;
}

interface PengawasanPublikResponse {
  profil?: { data_pendukung?: Record<string, unknown> | null } | null;
  kecelakaan: {
    total_kejadian: number;
    kejadian_tahun_berjalan: number;
    kecelakaan_nihil: boolean;
    kecelakaan_nihil_tahun: number | null;
  };
  kecelakaan_items: KecelakaanPublikRow[];
}

function formatRupiah(nilai: string | number) {
  return `Rp ${Number(nilai || 0).toLocaleString("id-ID")}`;
}

export default function PengawasanPublikPage() {
  const [data, setData] = useState<PengawasanPublikResponse | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    apiFetch<PengawasanPublikResponse>("/api/publik/sipjaki")
      .then((res) => setData(res))
      .catch(() => undefined);
  }, []);

  const k3 = data?.kecelakaan;
  const items = data?.kecelakaan_items ?? [];
  const dp = (data?.profil?.data_pendukung ?? {}) as Record<string, unknown>;
  const introTeks =
    typeof dp.pengawasan_teks === "string" ? dp.pengawasan_teks.trim() : "";
  const q = search.trim().toLowerCase();
  const filtered = items.filter(
    (item) =>
      !q ||
      item.paket_nama.toLowerCase().includes(q) ||
      item.lokasi.toLowerCase().includes(q) ||
      item.deskripsi.toLowerCase().includes(q)
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Pengawasan & Data Kecelakaan K3"
        subtitle="Pemantauan keselamatan kerja konstruksi dan rekapitulasi laporan kecelakaan kerja pada paket pekerjaan daerah."
      />

      <main
        id="main-content"
        className="container-page"
        style={{
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          flex: 1,
        }}
      >
        {introTeks && (
          <section className="card card-pad" style={{ fontSize: "14px", lineHeight: 1.6, color: "var(--ink-secondary)" }}>
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{introTeks}</p>
          </section>
        )}

        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          <StatCard label="Total Laporan Kecelakaan" value={k3?.total_kejadian ?? 0} />
          <StatCard label="Kejadian Tahun Berjalan" value={k3?.kejadian_tahun_berjalan ?? 0} />
          <StatCard
            label="Status Keselamatan Konstruksi"
            value={k3?.kecelakaan_nihil ? "Nihil Kecelakaan" : "Dalam Pemantauan"}
            meta={
              k3?.kecelakaan_nihil && k3.kecelakaan_nihil_tahun
                ? `Ditetapkan tahun ${k3.kecelakaan_nihil_tahun}`
                : "Laporan keselamatan konstruksi"
            }
          />
        </div>

        {k3?.kecelakaan_nihil && (
          <AlertBanner
            tone="info"
            message="Rekapitulasi Kecelakaan Nihil aktif: tidak terdapat insiden kecelakaan konstruksi pada tahun berjalan sesuai data pengawasan OPD."
          />
        )}

        <div className="filter-toolbar">
          <div className="filter-toolbar-controls">
            <input
              type="text"
              className="input"
              aria-label="Cari data kecelakaan konstruksi"
              style={{ maxWidth: "340px" }}
              placeholder="Cari paket, lokasi, atau uraian kejadian..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Paket Pekerjaan &amp; Lokasi</th>
                <th>Uraian Kejadian</th>
                <th>Korban</th>
                <th>Estimasi Kerugian</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState text="Tidak ada laporan insiden kecelakaan konstruksi yang tercatat." />
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id}>
                    <td className="mono">
                      {new Date(item.waktu).toLocaleDateString("id-ID")}
                    </td>
                    <td>
                      <CompactCell text={item.paket_nama} bold />
                      <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{item.lokasi}</div>
                    </td>
                    <td>
                      <CompactCell text={item.deskripsi} />
                      {item.masalah && (
                        <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{item.masalah}</div>
                      )}
                    </td>
                    <td className="mono">
                      {item.korban_meninggal} meninggal · {item.korban_luka} luka
                    </td>
                    <td className="mono">{formatRupiah(item.kerugian_rupiah)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
