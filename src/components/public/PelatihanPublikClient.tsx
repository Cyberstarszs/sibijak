"use client";

import React, { useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { EmptyState, StatCard } from "@/components/ui";
import { apiFetch, useTabQueryState } from "@/lib/api-client";
import type { PublicPelatihanRow, PublicProfilOpd } from "@/lib/public-data";

const AHLI_RE = /\b(ahli|ska|muda|madya|utama|manajer|pengawas|konsultan)\b/i;
const TERAMPIL_RE = /\b(terampil|skt|tukang|operator|pelaksana|juru|mandor)\b/i;

export function PelatihanPublikClient({
  initialItems,
  initialProfil,
}: {
  initialItems: PublicPelatihanRow[];
  initialProfil: PublicProfilOpd | null;
}) {
  const [kategori, setKategori] = useTabQueryState(
    "semua",
    ["semua", "ahli", "terampil"] as const,
    "kategori"
  );
  const [items, setItems] = useState<PublicPelatihanRow[]>(initialItems);
  const [profil, setProfil] = useState<PublicProfilOpd | null>(initialProfil);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (initialProfil || initialItems.length > 0) return;
    apiFetch<{
      pelatihan: PublicPelatihanRow[];
      profil?: PublicProfilOpd | null;
    }>("/api/publik/sipjaki")
      .then((res) => {
        setItems(res.pelatihan ?? []);
        if (res.profil) setProfil(res.profil);
      })
      .catch(() => undefined);
  }, [initialItems.length, initialProfil]);

  const dp = (profil?.data_pendukung ?? {}) as Record<string, unknown>;
  const introTeks =
    typeof dp.pelatihan_teks === "string" && dp.pelatihan_teks.trim()
      ? dp.pelatihan_teks.trim()
      : "";

  const filtered = items.filter((item) => {
    const kat = item.kategori_peserta ?? "UMUM";
    if (kategori === "ahli") {
      const isAhli = kat === "TENAGA_AHLI" || (kat === "UMUM" && AHLI_RE.test(item.nama));
      if (!isAhli) return false;
    }
    if (kategori === "terampil") {
      const isTerampil = kat === "TENAGA_TERAMPIL" || (kat === "UMUM" && TERAMPIL_RE.test(item.nama));
      if (!isTerampil) return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (
        !item.nama.toLowerCase().includes(q) &&
        !(item.lokasi ?? "").toLowerCase().includes(q) &&
        !item.metode.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const totalPeserta = filtered.reduce((acc, cur) => acc + (cur.jumlah_peserta || 0), 0);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Pelatihan Tenaga Konstruksi"
        subtitle="Jadwal dan informasi pembinaan kompetensi bagi tenaga ahli maupun tenaga terampil konstruksi Kabupaten Pamekasan."
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Pelatihan" },
        ]}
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

        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
          <StatCard label="Program Ditampilkan" value={filtered.length} />
          <StatCard label="Jumlah Peserta" value={totalPeserta} />
        </div>

        <div className="tabs" role="tablist" aria-label="Kategori peserta pelatihan">
          <button
            type="button"
            role="tab"
            aria-selected={kategori === "semua"}
            className={`tab-btn ${kategori === "semua" ? "active" : ""}`}
            onClick={() => setKategori("semua")}
          >
            Semua Program ({items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kategori === "ahli"}
            className={`tab-btn ${kategori === "ahli" ? "active" : ""}`}
            onClick={() => setKategori("ahli")}
          >
            Tenaga Ahli
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kategori === "terampil"}
            className={`tab-btn ${kategori === "terampil" ? "active" : ""}`}
            onClick={() => setKategori("terampil")}
          >
            Tenaga Terampil
          </button>
        </div>

        <div className="filter-toolbar">
          <div className="filter-toolbar-controls">
            <input
              type="search"
              autoComplete="off"
              spellCheck={false}
              className="input"
              aria-label="Cari program pelatihan"
              style={{ maxWidth: "320px" }}
              placeholder="Cari pelatihan atau lokasi…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {kategori !== "semua" && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setKategori("semua")}
              >
                Tampilkan Semua
              </button>
            )}
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Tahun</th>
                <th>Nama Pelatihan</th>
                <th>Metode</th>
                <th>Lokasi</th>
                <th>Jadwal</th>
                <th>Peserta</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      text={
                        kategori === "semua"
                          ? "Belum ada jadwal pelatihan yang dipublikasikan."
                          : "Belum ada pelatihan pada kategori ini. Pilih Semua Program untuk melihat seluruh jadwal."
                      }
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id}>
                    <td className="tabular">{item.tahun}</td>
                    <td style={{ fontWeight: 500 }}>{item.nama}</td>
                    <td>{item.metode}</td>
                    <td>{item.lokasi ?? "Kabupaten Pamekasan"}</td>
                    <td className="tabular">
                      {new Date(item.tanggal_mulai).toLocaleDateString("id-ID")} s.d.{" "}
                      {new Date(item.tanggal_selesai).toLocaleDateString("id-ID")}
                    </td>
                    <td className="tabular">{item.jumlah_peserta} orang</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
      <PublicFooter profil={profil} />
    </div>
  );
}
