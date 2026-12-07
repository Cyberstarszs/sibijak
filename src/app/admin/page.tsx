"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, MapPin, RefreshCw } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { RadarChart } from "@/components/RadarChart";
import { apiFetch } from "@/lib/api-client";
import { swalError } from "@/lib/swal";

interface IndikatorItem {
  kode: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN" | "SIPJAKI" | "PELATIHAN";
  label: string;
  persen: number | null;
  tampilan: string;
  pembilang: number;
  penyebut: number;
  detail: unknown;
}

interface SubItemCheck {
  label: string;
  ok: boolean;
  meta?: string;
  href: string;
}

interface TahapIndikator {
  label: string;
  persen: number | null;
  meta: string;
  items: SubItemCheck[];
}

interface TertibRincian {
  kode: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN";
  slug: string;
  judul: string;
  persen: number | null;
  tampilan: string;
  tahap: TahapIndikator[];
}

interface DashboardResponse {
  tahun: number;
  wilayah: { provinsi: string; kabupaten: string };
  indikator: IndikatorItem[];
  rincian_tertib?: TertibRincian[];
  radar: Array<{ label: string; nilai: number; isNa?: boolean }>;
}

const INDIKATOR_LINKS: Record<
  IndikatorItem["kode"],
  { href: string; actionLabel: string }
> = {
  USAHA: {
    href: "/admin/pengawasan/usaha?tab=perencanaan",
    actionLabel: "Buka Usaha",
  },
  PENYELENGGARAAN: {
    href: "/admin/pengawasan/penyelenggaraan?tab=perencanaan",
    actionLabel: "Buka Penyelenggaraan",
  },
  PEMANFAATAN: {
    href: "/admin/pengawasan/pemanfaatan?tab=perencanaan",
    actionLabel: "Buka Pemanfaatan",
  },
  SIPJAKI: {
    href: "/admin/sijaki?tab=paket",
    actionLabel: "Buka SIBIJAK",
  },
  PELATIHAN: {
    href: "/admin/pelatihan?tab=perencanaan",
    actionLabel: "Buka Pelatihan",
  },
};

function formatIndikatorMeta(ind: IndikatorItem): string {
  if (ind.kode === "SIPJAKI") {
    return `${ind.pembilang}/${ind.penyebut} komponen`;
  }
  if (ind.kode === "PELATIHAN") {
    return ind.penyebut > 0
      ? `${ind.pembilang}/${ind.penyebut} peserta`
      : `${ind.pembilang} peserta`;
  }
  return ind.penyebut > 0
    ? `${ind.pembilang}/${ind.penyebut} selesai`
    : "Belum ada rencana";
}

function progressFillColor(persen: number | null): string {
  if (persen === null || persen <= 0) return "transparent";
  if (persen >= 100) return "var(--ok-fg)";
  return "var(--accent)";
}

export default function AdminDashboardPage() {
  const [tahunList, setTahunList] = useState<number[]>([2026, 2025, 2024, 2023, 2022, 2021, 2020]);
  const [tahun, setTahun] = useState(2026);
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [selectedInd, setSelectedInd] = useState<IndikatorItem | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);

  const loadDashboard = useCallback(async (yr: number) => {
    setLoading(true);
    try {
      const res = await apiFetch<DashboardResponse>(`/api/dashboard?tahun=${yr}`);
      setData(res);
      setSelectedInd((prev) => {
        if (!prev) return res.indikator[0] ?? null;
        return res.indikator.find((x) => x.kode === prev.kode) ?? res.indikator[0] ?? null;
      });
    } catch (e) {
      await swalError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiFetch<{ tahun: Array<{ tahun: number; aktif: boolean }> }>("/api/admin/master")
      .then((m) => {
        const yrs = m.tahun.filter((t) => t.aktif).map((t) => t.tahun);
        if (yrs.length > 0) {
          setTahunList(yrs);
          setTahun(yrs[0]);
          loadDashboard(yrs[0]);
        } else {
          loadDashboard(2026);
        }
      })
      .catch(() => {
        loadDashboard(2026);
      });
  }, [loadDashboard]);

  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "var(--ink)" }}>
            Dashboard
          </h2>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "13px",
              color: "var(--ink-secondary)",
            }}
          >
            <MapPin size={14} strokeWidth={1.5} style={{ color: "var(--ink-muted)" }} />
            <span>Ringkasan Pengawasan Jasa Konstruksi {data?.wilayah.kabupaten ?? "Kabupaten Pamekasan"}</span>
            <span style={{ color: "var(--ink-muted)" }}>·</span>
            <span style={{ color: "var(--ink-muted)" }}>
              {data?.wilayah.provinsi ?? "Jawa Timur"}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <AppSelect
            compact
            aria-label="Tahun Anggaran"
            style={{ width: "104px" }}
            value={tahun}
            onChange={(e) => {
              const next = Number(e.target.value);
              setTahun(next);
              loadDashboard(next);
            }}
          >
            {tahunList.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </AppSelect>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadDashboard(tahun)}
            disabled={loading}
          >
            <RefreshCw size={14} strokeWidth={1.5} />
            <span>{loading ? "Memuat..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {!loading && !data && (
        <div className="card card-pad" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
          <span style={{ fontSize: "13.5px", color: "var(--ink-secondary)" }}>
            Data dashboard belum dapat dimuat. Silakan coba muat ulang.
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadDashboard(tahun)}>
            Muat Ulang
          </button>
        </div>
      )}

      {data && (
        <>
          <div className="grid-cards">
            {data.indikator.map((ind) => {
              const active = selectedInd?.kode === ind.kode;
              return (
                <button
                  key={ind.kode}
                  type="button"
                  onClick={() => setSelectedInd(ind)}
                  aria-pressed={active}
                  className={`ind-card ${active ? "active" : ""}`}
                >
                  <div
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "13px",
                        fontWeight: 500,
                        color: active ? "var(--ink)" : "var(--ink-secondary)",
                      }}
                    >
                      {ind.label}
                    </span>
                    {active && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: "6px",
                          height: "6px",
                          borderRadius: "50%",
                          background: "var(--accent)",
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </div>
                  <span
                    className="tabular"
                    style={{
                      fontSize: "28px",
                      fontWeight: 600,
                      lineHeight: 1.1,
                      color: active ? "var(--accent)" : "var(--ink)",
                    }}
                  >
                    {ind.tampilan}
                  </span>
                  <span className="mono tabular" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                    {formatIndikatorMeta(ind)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid-2">
            <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
                <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "var(--ink)" }}>
                  Radar Kinerja
                </h2>
                <span className="mono tabular" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                  {data.tahun}
                </span>
              </div>
              <RadarChart data={data.radar} />
            </div>

            <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {selectedInd && (
                <>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "var(--ink)" }}>
                        {selectedInd.label}
                      </h2>
                      <div className="mono tabular" style={{ marginTop: "4px", fontSize: "12px", color: "var(--ink-muted)" }}>
                        {selectedInd.tampilan} · {formatIndikatorMeta(selectedInd)}
                      </div>
                    </div>
                    <Link href={INDIKATOR_LINKS[selectedInd.kode].href} className="btn btn-secondary btn-sm">
                      {INDIKATOR_LINKS[selectedInd.kode].actionLabel}
                    </Link>
                  </div>

                  {(selectedInd.kode === "USAHA" ||
                    selectedInd.kode === "PENYELENGGARAAN" ||
                    selectedInd.kode === "PEMANFAATAN") &&
                    data.rincian_tertib && (() => {
                      const rt = data.rincian_tertib.find((x) => x.kode === selectedInd.kode);
                      if (!rt) return null;
                      return (
                        <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid var(--border)" }}>
                          {rt.tahap.map((th) => (
                            <div
                              key={th.label}
                              style={{
                                padding: "12px 0",
                                borderBottom: "1px solid var(--border)",
                                display: "flex",
                                flexDirection: "column",
                                gap: "8px",
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
                                <span style={{ fontSize: "13px", fontWeight: 500, color: "var(--ink)" }}>
                                  {th.label}
                                </span>
                                <span className="mono tabular" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                                  {th.persen === null ? th.meta : `${th.persen}% · ${th.meta}`}
                                </span>
                              </div>
                              <div style={{ height: "3px", borderRadius: "2px", background: "var(--surface-subtle)", overflow: "hidden" }}>
                                <div
                                  style={{
                                    width: `${th.persen ?? 0}%`,
                                    height: "100%",
                                    background: progressFillColor(th.persen),
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                  {selectedInd.kode === "SIPJAKI" && Array.isArray(selectedInd.detail) && (
                    <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid var(--border)" }}>
                      {(selectedInd.detail as Array<{ komponen: string; terpenuhi: boolean }>).map((k) => (
                        <div
                          key={k.komponen}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "10px 0",
                            borderBottom: "1px solid var(--border)",
                            fontSize: "13px",
                          }}
                        >
                          <span style={{ color: "var(--ink)" }}>{k.komponen}</span>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              fontSize: "12px",
                              fontWeight: 500,
                              color: k.terpenuhi ? "var(--ok-fg)" : "var(--ink-muted)",
                            }}
                          >
                            <span
                              style={{
                                width: "6px",
                                height: "6px",
                                borderRadius: "50%",
                                background: k.terpenuhi ? "var(--ok-fg)" : "var(--border-strong)",
                              }}
                            />
                            {k.terpenuhi ? "Terpenuhi" : "Belum"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedInd.kode === "PELATIHAN" &&
                    selectedInd.detail &&
                    typeof selectedInd.detail === "object" &&
                    (() => {
                      const d = selectedInd.detail as {
                        target: number | null;
                        total_tkk: number;
                        terpenuhi: number;
                        capaian_rekap_asli: number | null;
                      };
                      const rows = [
                        { label: "Target Peserta", val: d.target !== null ? `${d.target} orang` : "Belum ditetapkan" },
                        { label: "Peserta TKK", val: `${d.total_tkk} orang` },
                        { label: "Terverifikasi", val: `${d.terpenuhi} orang` },
                        { label: "Capaian", val: d.capaian_rekap_asli !== null ? `${d.capaian_rekap_asli}%` : "Belum tersedia" },
                      ];
                      return (
                        <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid var(--border)" }}>
                          {rows.map((r) => (
                            <div
                              key={r.label}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                padding: "12px 0",
                                borderBottom: "1px solid var(--border)",
                                fontSize: "13px",
                              }}
                            >
                              <span style={{ color: "var(--ink-secondary)" }}>{r.label}</span>
                              <span className="mono tabular" style={{ fontSize: "13px", fontWeight: 500, color: "var(--ink)" }}>
                                {r.val}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                </>
              )}
            </div>
          </div>

          {data.rincian_tertib && data.rincian_tertib.length > 0 && (
            <section className="card" style={{ overflow: "hidden" }}>
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "var(--ink)" }}>
                  Rincian Pengawasan
                </h2>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const allOpen = (data.rincian_tertib ?? []).every((rt) => Boolean(openGroups[rt.kode]));
                      if (allOpen) {
                        setOpenGroups({});
                      } else {
                        const next: Record<string, boolean> = {};
                        for (const rt of data.rincian_tertib ?? []) next[rt.kode] = true;
                        setOpenGroups(next);
                      }
                    }}
                  >
                    {(data.rincian_tertib ?? []).every((rt) => Boolean(openGroups[rt.kode])) ? "Tutup Semua" : "Buka Semua"}
                  </button>
                  <span className="mono tabular" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                    {data.tahun}
                  </span>
                </div>
              </div>

              {data.rincian_tertib.map((rt, idx) => {
                const isOpen = Boolean(openGroups[rt.kode]);
                const isLast = idx === (data.rincian_tertib?.length ?? 1) - 1;
                return (
                  <div
                    key={rt.kode}
                    style={{
                      borderBottom: isLast ? "none" : "1px solid var(--border)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOpenGroups((prev) => ({ ...prev, [rt.kode]: !prev[rt.kode] }))
                      }
                      aria-expanded={isOpen}
                      className={`ind-accordion-btn ${isOpen ? "open" : ""}`}
                    >
                      <div style={{ display: "flex", alignItems: "baseline", gap: "12px" }}>
                        <span className="mono tabular" style={{ fontSize: "12px", color: "var(--ink-muted)", fontWeight: 500 }}>
                          0{idx + 1}
                        </span>
                        <span style={{ fontSize: "14px", fontWeight: 600, color: "var(--ink)" }}>
                          {rt.judul}
                        </span>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <span
                          className="mono tabular"
                          style={{
                            fontSize: "13px",
                            fontWeight: 600,
                            color: rt.persen !== null && rt.persen >= 100 ? "var(--ok-fg)" : "var(--ink-secondary)",
                          }}
                        >
                          {rt.tampilan}
                        </span>
                        {isOpen ? (
                          <ChevronUp size={16} strokeWidth={1.5} style={{ color: "var(--ink-muted)" }} />
                        ) : (
                          <ChevronDown size={16} strokeWidth={1.5} style={{ color: "var(--ink-muted)" }} />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="rincian-stages-wrap">
                        <div className="rincian-stages-grid">
                          {rt.tahap.map((th) => (
                            <div key={th.label} className="rincian-stage-card">
                              <div className="rincian-stage-head">
                                <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)" }}>
                                  {th.label}
                                </span>
                                <span className="mono tabular" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                                  {th.persen === null ? th.meta : `${th.persen}% · ${th.meta}`}
                                </span>
                              </div>

                              <div style={{ height: "4px", borderRadius: "999px", background: "var(--surface-subtle)", overflow: "hidden" }}>
                                <div
                                  style={{
                                    width: `${th.persen ?? 0}%`,
                                    height: "100%",
                                    background: progressFillColor(th.persen),
                                  }}
                                />
                              </div>

                              <div className={th.items.length > 2 ? "rincian-items-grid" : "rincian-items-list"}>
                                {th.items.map((sub) => (
                                  <Link
                                    key={sub.label}
                                    href={sub.href}
                                    className={`rincian-item-pill ${sub.ok ? "ok" : ""}`}
                                  >
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", minWidth: 0 }}>
                                      <span
                                        style={{
                                          width: "6px",
                                          height: "6px",
                                          borderRadius: "50%",
                                          background: sub.ok ? "var(--accent)" : "var(--border-strong)",
                                          flexShrink: 0,
                                        }}
                                      />
                                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                        {sub.label}
                                      </span>
                                    </span>
                                    {sub.meta && (
                                      <span className="rincian-item-meta mono tabular">
                                        {sub.meta}
                                      </span>
                                    )}
                                  </Link>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}
    </>
  );
}
