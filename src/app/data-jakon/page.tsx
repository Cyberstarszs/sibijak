"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { CompactCell } from "@/components/TableDetail";
import { EmptyState, StatCard, StatusBadge } from "@/components/ui";
import { apiFetch, safeExternalHref, useTabQueryState } from "@/lib/api-client";

interface OpdRow {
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

interface PaketRow {
  id: string;
  nama: string;
  nomor_kontrak: string;
  tahun: number;
  nilai_kontrak: string;
  progres_fisik: string | number;
  progres_keuangan: string | number;
  status: string;
  penyedia_nama: string;
  sumber_dana_nama: string;
  jenis_kontrak_nama: string;
}

interface BadanUsahaRow {
  id: string;
  nama: string;
  jenis_pemohon: string;
  kualifikasi_usaha: string | null;
  klasifikasi_usaha: string | null;
  asosiasi: string | null;
}

interface TkkRow {
  id: string;
  nama: string;
  jabatan: string | null;
  perusahaan_nama: string;
  sertifikat: string;
}

interface DataJakonResponse {
  profil: { data_pendukung?: Record<string, unknown> | null } | null;
  opd_list: OpdRow[];
  paket: PaketRow[];
  badan_usaha: BadanUsahaRow[];
  tkk: TkkRow[];
  statistik: {
    total_paket_terverifikasi: number;
    total_nilai_kontrak: string;
    total_rekanan_terverifikasi: number;
    total_sdm_terverifikasi: number;
    total_sertifikat_terverifikasi: number;
  };
}

function formatRupiah(nilai: string | number) {
  return `Rp ${Number(nilai || 0).toLocaleString("id-ID")}`;
}

export default function DataJakonPage() {
  const [tab, setTab] = useTabQueryState(
    "paket",
    ["opd", "paket", "badan-usaha"] as const,
    "tab"
  );
  const [data, setData] = useState<DataJakonResponse | null>(null);
  const [search, setSearch] = useState("");
  const [jenisFilter, setJenisFilter] = useState<"" | "BADAN_USAHA" | "PERORANGAN" | "TKK">("");

  useEffect(() => {
    apiFetch<DataJakonResponse>("/api/publik/sipjaki")
      .then((res) => setData(res))
      .catch(() => undefined);
  }, []);

  const opdList = data?.opd_list ?? [];
  const paketList = data?.paket ?? [];
  const buList = data?.badan_usaha ?? [];
  const tkkList = data?.tkk ?? [];
  const stats = data?.statistik;
  const dp = (data?.profil?.data_pendukung ?? {}) as Record<string, unknown>;
  const dataJakonTeks =
    typeof dp.data_jakon_teks === "string" ? dp.data_jakon_teks.trim() : "";

  const q = search.trim().toLowerCase();
  const filteredOpd = opdList.filter(
    (o) =>
      !q ||
      o.bidang.toLowerCase().includes(q) ||
      o.seksi.toLowerCase().includes(q) ||
      o.kategori.toLowerCase().includes(q)
  );
  const filteredPaket = paketList.filter(
    (p) =>
      !q ||
      p.nama.toLowerCase().includes(q) ||
      p.nomor_kontrak.toLowerCase().includes(q) ||
      p.penyedia_nama.toLowerCase().includes(q)
  );
  const filteredBu = buList.filter((b) => {
    if (jenisFilter === "TKK") return false;
    if (jenisFilter && b.jenis_pemohon !== jenisFilter) return false;
    if (!q) return true;
    return (
      b.nama.toLowerCase().includes(q) ||
      (b.kualifikasi_usaha ?? "").toLowerCase().includes(q) ||
      (b.klasifikasi_usaha ?? "").toLowerCase().includes(q) ||
      (b.asosiasi ?? "").toLowerCase().includes(q)
    );
  });
  const filteredTkk = tkkList.filter((t) => {
    if (jenisFilter === "BADAN_USAHA" || jenisFilter === "PERORANGAN") return false;
    if (!q) return true;
    return (
      t.nama.toLowerCase().includes(q) ||
      t.perusahaan_nama.toLowerCase().includes(q) ||
      (t.jabatan ?? "").toLowerCase().includes(q) ||
      t.sertifikat.toLowerCase().includes(q)
    );
  });

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Data Jasa Konstruksi"
        subtitle="Daftar perangkat daerah pembina, paket pekerjaan terverifikasi, badan usaha, serta tenaga kerja konstruksi bersertifikat."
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
        {dataJakonTeks && (
          <section className="card card-pad" style={{ fontSize: "14px", lineHeight: 1.6, color: "var(--ink-secondary)" }}>
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{dataJakonTeks}</p>
          </section>
        )}

        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
          <StatCard label="Paket Terverifikasi" value={stats?.total_paket_terverifikasi ?? 0} />
          <StatCard label="Badan Usaha & Rekanan" value={stats?.total_rekanan_terverifikasi ?? 0} />
          <StatCard label="SDM Konstruksi" value={stats?.total_sdm_terverifikasi ?? 0} />
          <StatCard label="Sertifikat Terverifikasi" value={stats?.total_sertifikat_terverifikasi ?? 0} />
        </div>

        <div className="tabs" role="tablist" aria-label="Data Jasa Konstruksi">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "opd"}
            className={`tab-btn ${tab === "opd" ? "active" : ""}`}
            onClick={() => setTab("opd")}
          >
            Daftar OPD ({opdList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "paket"}
            className={`tab-btn ${tab === "paket" ? "active" : ""}`}
            onClick={() => setTab("paket")}
          >
            Paket Pekerjaan ({paketList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "badan-usaha"}
            className={`tab-btn ${tab === "badan-usaha" ? "active" : ""}`}
            onClick={() => setTab("badan-usaha")}
          >
            Badan Usaha &amp; TKK ({buList.length + tkkList.length})
          </button>
        </div>

        <div className="filter-toolbar">
          <div className="filter-toolbar-controls">
            <input
              type="text"
              className="input"
              aria-label="Cari data jasa konstruksi"
              style={{ maxWidth: "320px" }}
              placeholder={
                tab === "opd"
                  ? "Cari bidang atau seksi OPD..."
                  : tab === "paket"
                    ? "Cari paket, nomor kontrak, atau penyedia..."
                    : "Cari nama badan usaha, klasifikasi, atau asosiasi..."
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {tab === "badan-usaha" && (
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {([
                  ["", "Semua"],
                  ["BADAN_USAHA", "Badan Usaha"],
                  ["PERORANGAN", "Perorangan"],
                  ["TKK", "Tenaga Kerja (TKK)"],
                ] as const).map(([val, lbl]) => (
                  <button
                    key={val || "all"}
                    type="button"
                    className={`btn btn-sm ${jenisFilter === val ? "btn-primary" : "btn-secondary"}`}
                    onClick={() => setJenisFilter(val)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {tab === "opd" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tahun</th>
                  <th>Perangkat Daerah</th>
                  <th>Bidang &amp; Seksi</th>
                  <th>Aparatur</th>
                  <th>Kontak</th>
                </tr>
              </thead>
              <tbody>
                {filteredOpd.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState text="Data profil OPD belum tersedia." />
                    </td>
                  </tr>
                ) : (
                  filteredOpd.map((o, idx) => {
                    const siteHref = safeExternalHref(o.website);
                    return (
                      <tr key={`${o.tahun}-${idx}`}>
                        <td className="mono">{o.tahun}</td>
                        <td>
                          <CompactCell text={`${o.tipe_opd} · ${o.kategori}`} bold />
                          <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{o.level_suburusan}</div>
                        </td>
                        <td>
                          <CompactCell text={o.bidang} bold />
                          <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{o.seksi}</div>
                        </td>
                        <td className="mono">
                          {o.jumlah_pns} PNS · {o.pejabat_fungsional} JF
                        </td>
                        <td>
                          <CompactCell text={o.email} />
                          <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                            {siteHref ? `${o.telepon} · ${siteHref}` : o.telepon}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "paket" && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Paket Pekerjaan</th>
                  <th>Penyedia</th>
                  <th>Tahun</th>
                  <th>Nilai Kontrak</th>
                  <th>Progres</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredPaket.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState text="Tidak ada paket pekerjaan yang cocok dengan filter." />
                    </td>
                  </tr>
                ) : (
                  filteredPaket.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <CompactCell text={p.nama} bold />
                        <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                          {p.nomor_kontrak} · {p.sumber_dana_nama}
                        </div>
                      </td>
                      <td>
                        <CompactCell text={p.penyedia_nama} />
                        <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{p.jenis_kontrak_nama}</div>
                      </td>
                      <td className="mono">{p.tahun}</td>
                      <td className="mono">{formatRupiah(p.nilai_kontrak)}</td>
                      <td className="mono">
                        {p.progres_fisik}% fisik / {p.progres_keuangan}% keu
                      </td>
                      <td>
                        <StatusBadge status={p.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "badan-usaha" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {jenisFilter !== "TKK" && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Nama Badan Usaha / Perorangan</th>
                      <th>Kategori</th>
                      <th>Kualifikasi</th>
                      <th>Klasifikasi</th>
                      <th>Asosiasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBu.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <EmptyState text="Tidak ada data badan usaha terverifikasi." />
                        </td>
                      </tr>
                    ) : (
                      filteredBu.map((b) => (
                        <tr key={b.id}>
                          <td style={{ fontWeight: 500 }}>{b.nama}</td>
                          <td>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                              <ShieldCheck size={14} strokeWidth={1.75} style={{ color: "var(--accent)" }} aria-hidden="true" />
                              {b.jenis_pemohon === "BADAN_USAHA" ? "Badan Usaha" : "Tenaga Perorangan"}
                            </span>
                          </td>
                          <td>{b.kualifikasi_usaha ?? "—"}</td>
                          <td>{b.klasifikasi_usaha ?? "—"}</td>
                          <td>{b.asosiasi ?? "—"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {(jenisFilter === "" || jenisFilter === "TKK") && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Nama Tenaga Kerja Konstruksi (TKK)</th>
                      <th>Jabatan / Keahlian</th>
                      <th>Badan Usaha Pengampu</th>
                      <th>Sertifikat Terverifikasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTkk.length === 0 ? (
                      <tr>
                        <td colSpan={4}>
                          <EmptyState text="Belum ada tenaga kerja konstruksi (TKK) terverifikasi." />
                        </td>
                      </tr>
                    ) : (
                      filteredTkk.map((t) => (
                        <tr key={t.id}>
                          <td style={{ fontWeight: 500 }}>{t.nama}</td>
                          <td>{t.jabatan ?? "—"}</td>
                          <td>{t.perusahaan_nama}</td>
                          <td>{t.sertifikat || "—"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
