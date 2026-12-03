"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { CompactCell } from "@/components/TableDetail";
import { EmptyState, StatCard, StatusBadge } from "@/components/ui";
import { apiFetch, safeExternalHref, useTabQueryState } from "@/lib/api-client";
import type { PublikSipjakiData } from "@/lib/public-data";

function formatRupiah(nilai: string | number) {
  return `Rp ${Number(nilai || 0).toLocaleString("id-ID")}`;
}

export function DataJakonClient({
  initialData,
}: {
  initialData: PublikSipjakiData | null;
}) {
  const [tab, setTab] = useTabQueryState(
    "paket",
    ["opd", "paket", "badan-usaha"] as const,
    "tab"
  );
  const [data, setData] = useState<PublikSipjakiData | null>(initialData);
  const [search, setSearch] = useState("");
  const [jenisFilter, setJenisFilter] = useState<"" | "BADAN_USAHA" | "PERORANGAN" | "TKK">("");

  useEffect(() => {
    if (initialData) return;
    apiFetch<PublikSipjakiData>("/api/publik/sipjaki")
      .then((res) => setData(res))
      .catch(() => undefined);
  }, [initialData]);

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
        subtitle="Daftar perangkat daerah pembina, paket pekerjaan terverifikasi, penyedia jasa, serta tenaga kerja konstruksi bersertifikat."
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Data Konstruksi" },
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
        {dataJakonTeks && (
          <section className="card card-pad" style={{ fontSize: "14px", lineHeight: 1.6, color: "var(--ink-secondary)" }}>
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{dataJakonTeks}</p>
          </section>
        )}

        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
          <StatCard label="Paket Terverifikasi" value={stats?.total_paket_terverifikasi ?? 0} />
          <StatCard label="Penyedia Jasa" value={stats?.total_rekanan_terverifikasi ?? 0} />
          <StatCard label="Tenaga Kerja" value={stats?.total_sdm_terverifikasi ?? 0} />
          <StatCard label="Sertifikat Terverifikasi" value={stats?.total_sertifikat_terverifikasi ?? 0} />
        </div>

        <div className="tabs" role="tablist" aria-label="Kategori data konstruksi">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "opd"}
            className={`tab-btn ${tab === "opd" ? "active" : ""}`}
            onClick={() => setTab("opd")}
          >
            Perangkat Daerah ({opdList.length})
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
            Penyedia &amp; Tenaga Kerja ({buList.length + tkkList.length})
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
                  ? "Cari nama bidang atau seksi..."
                  : tab === "paket"
                    ? "Cari nama paket, nomor kontrak, atau penyedia..."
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
                  ["TKK", "Tenaga Kerja"],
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
                      <EmptyState text="Belum ada data perangkat daerah yang ditampilkan." />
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
                          {o.jumlah_pns} PNS · {o.pejabat_fungsional} Fungsional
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
                  <th>Penyedia Jasa</th>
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
                      <EmptyState text="Belum ada paket pekerjaan yang sesuai dengan pencarian." />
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
                        Fisik {p.progres_fisik}% · Keu {p.progres_keuangan}%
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
                          <EmptyState text="Belum ada badan usaha terverifikasi yang cocok." />
                        </td>
                      </tr>
                    ) : (
                      filteredBu.map((b) => (
                        <tr key={b.id}>
                          <td style={{ fontWeight: 500 }}>{b.nama}</td>
                          <td>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                              <ShieldCheck size={14} strokeWidth={1.75} style={{ color: "var(--accent)" }} aria-hidden="true" />
                              {b.jenis_pemohon === "BADAN_USAHA" ? "Badan Usaha" : "Perorangan"}
                            </span>
                          </td>
                          <td>{b.kualifikasi_usaha ?? "-"}</td>
                          <td>{b.klasifikasi_usaha ?? "-"}</td>
                          <td>{b.asosiasi ?? "-"}</td>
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
                      <th>Nama Tenaga Kerja</th>
                      <th>Jabatan / Keahlian</th>
                      <th>Perusahaan</th>
                      <th>Sertifikat Terverifikasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTkk.length === 0 ? (
                      <tr>
                        <td colSpan={4}>
                          <EmptyState text="Belum ada tenaga kerja konstruksi bersertifikat yang tercatat." />
                        </td>
                      </tr>
                    ) : (
                      filteredTkk.map((t) => (
                        <tr key={t.id}>
                          <td style={{ fontWeight: 500 }}>{t.nama}</td>
                          <td>{t.jabatan ?? "-"}</td>
                          <td>{t.perusahaan_nama}</td>
                          <td>{t.sertifikat || "-"}</td>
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
      <PublicFooter profil={data?.profil} />
    </div>
  );
}
