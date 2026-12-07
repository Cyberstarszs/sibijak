"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarRange, Eye, FileCheck2, MapPin, Plus, Target, Users, Wallet } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { HeroModal } from "@/components/HeroModal";
import { CompactCell } from "@/components/TableDetail";
import {
  EmptyState,
  FileUploadInput,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { apiFetch, uploadFile } from "@/lib/api-client";
import { swalConfirm, swalError, swalSuccess } from "@/lib/swal";

export type PerencanaanModul = "SDM" | "TIMELINE" | "ANGGARAN" | "PEMETAAN" | "TARGET";

interface RekapItem {
  id: string;
  tahun: number;
  modul: PerencanaanModul;
  jumlah_sdm: number | null;
  jumlah_anggaran: string | number | null;
  target_usaha: number;
  target_penyelenggaraan: number;
  target_pemanfaatan: number;
  file_id: string | null;
  file_nama: string | null;
  catatan: string | null;
  status_verifikasi: "DRAFT" | "TERVERIFIKASI";
}

interface RekapResponse {
  wilayah: { provinsi: string; kabupaten: string };
  items: RekapItem[];
  anggaran_5_tahun: Array<{ tahun: number; nilai: number }>;
}

const MODUL_META: Record<
  PerencanaanModul,
  {
    title: string;
    subtitle: string;
    addLabel: string;
    modalTitleAdd: string;
    modalTitleEdit: string;
    statusTitle: string;
    Icon: typeof Users;
  }
> = {
  SDM: {
    title: "Rekap SDM",
    subtitle: "Jumlah petugas dan SK",
    addLabel: "Tambah SDM",
    modalTitleAdd: "Tambah SDM",
    modalTitleEdit: "Ubah SDM",
    statusTitle: "SDM",
    Icon: Users,
  },
  TIMELINE: {
    title: "Dokumen Jadwal",
    subtitle: "Arsip jadwal tahunan",
    addLabel: "Tambah Jadwal",
    modalTitleAdd: "Tambah Jadwal",
    modalTitleEdit: "Ubah Jadwal",
    statusTitle: "JADWAL",
    Icon: CalendarRange,
  },
  ANGGARAN: {
    title: "Rekap Anggaran",
    subtitle: "Anggaran 5 tahun terakhir",
    addLabel: "Tambah Anggaran",
    modalTitleAdd: "Tambah Anggaran",
    modalTitleEdit: "Ubah Anggaran",
    statusTitle: "ANGGARAN",
    Icon: Wallet,
  },
  PEMETAAN: {
    title: "Dokumen Pemetaan",
    subtitle: "Dokumen pemetaan objek",
    addLabel: "Tambah Pemetaan",
    modalTitleAdd: "Tambah Pemetaan",
    modalTitleEdit: "Ubah Pemetaan",
    statusTitle: "PEMETAAN",
    Icon: MapPin,
  },
  TARGET: {
    title: "Target Tahunan",
    subtitle: "Target lintas 3 tertib",
    addLabel: "Tambah Target",
    modalTitleAdd: "Tambah Target",
    modalTitleEdit: "Ubah Target",
    statusTitle: "TARGET",
    Icon: Target,
  },
};

function Budget5YearChart({ data }: { data: Array<{ tahun: number; nilai: number }> }) {
  if (data.length === 0) return null;
  const maxVal = Math.max(1, ...data.map((d) => d.nilai));
  const w = 640;
  const h = 180;
  const padL = 86;
  const padR = 24;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const pts = data.map((d, i) => {
    const x = padL + (data.length > 1 ? (i / (data.length - 1)) * plotW : plotW / 2);
    const y = padT + plotH - (d.nilai / maxVal) * plotH;
    return { ...d, x, y };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  return (
    <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ fontSize: "13.5px" }}>Grafik Anggaran 5 Tahun</strong>
        <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
          {data[0].tahun} – {data[data.length - 1].tahun}
        </span>
      </div>
      <div style={{ width: "100%", overflowX: "auto" }}>
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", minWidth: "420px", maxHeight: "200px" }}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH - t * plotH;
            const val = Math.round(maxVal * t);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="var(--border)" strokeDasharray="3 3" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--ink-muted)">
                  Rp {val.toLocaleString("id-ID")}
                </text>
              </g>
            );
          })}
          <path d={areaPath} fill="var(--accent)" opacity={0.14} />
          <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth={2.2} />
          {pts.map((p) => (
            <g key={p.tahun}>
              <circle cx={p.x} cy={p.y} r={4} fill="var(--surface)" stroke="var(--accent)" strokeWidth={2}>
                <title>{`${p.tahun}: Rp ${p.nilai.toLocaleString("id-ID")}`}</title>
              </circle>
              <text x={p.x} y={h - 6} textAnchor="middle" fontSize="11" fill="var(--ink-secondary)">
                {p.tahun}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export function PerencanaanRekapPanel({
  modul,
  defaultYear = 2026,
  suggestedSdmCount,
  suggestedAnggaran,
}: {
  modul: PerencanaanModul;
  defaultYear?: number;
  suggestedSdmCount?: number;
  suggestedAnggaran?: number;
}) {
  const meta = MODUL_META[modul];
  const [data, setData] = useState<RekapResponse | null>(null);
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const [tahun, setTahun] = useState(defaultYear);
  const [jumlahSdm, setJumlahSdm] = useState(suggestedSdmCount ? String(suggestedSdmCount) : "");
  const [jumlahAnggaran, setJumlahAnggaran] = useState(suggestedAnggaran ? String(suggestedAnggaran) : "");
  const [targetUsaha, setTargetUsaha] = useState("0");
  const [targetPenyelenggaraan, setTargetPenyelenggaraan] = useState("0");
  const [targetPemanfaatan, setTargetPemanfaatan] = useState("0");
  const [catatan, setCatatan] = useState("");
  const [file, setFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [verifikasiLangsung, setVerifikasiLangsung] = useState(false);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ modul });
      if (filterStatus) qs.set("status", filterStatus);
      const res = await apiFetch<RekapResponse>(`/api/rencana/rekap?${qs.toString()}`);
      setData(res);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }, [modul, filterStatus]);

  useEffect(() => {
    load();
  }, [load]);

  const items = (data?.items ?? []).filter((it) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      String(it.tahun).includes(q) ||
      (it.catatan ?? "").toLowerCase().includes(q) ||
      (data?.wilayah.kabupaten ?? "").toLowerCase().includes(q)
    );
  });

  const currentYear = new Date().getUTCFullYear();
  const activeYearRow =
    data?.items.find((r) => r.tahun === defaultYear) ??
    data?.items.find((r) => r.tahun === currentYear) ??
    data?.items[0] ??
    null;

  const autoTargetTotal =
    (Number(targetUsaha) || 0) +
    (Number(targetPenyelenggaraan) || 0) +
    (Number(targetPemanfaatan) || 0);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/rencana/rekap", {
        method: "POST",
        body: {
          tahun,
          modul,
          ...(modul === "SDM" ? { jumlah_sdm: Number(jumlahSdm || 0) } : {}),
          ...(modul === "ANGGARAN" ? { jumlah_anggaran: Number(jumlahAnggaran || 0) } : {}),
          ...(modul === "TARGET"
            ? {
                target_usaha: Number(targetUsaha || 0),
                target_penyelenggaraan: Number(targetPenyelenggaraan || 0),
                target_pemanfaatan: Number(targetPemanfaatan || 0),
              }
            : {}),
          file_id: file ? file.id : null,
          catatan: catatan.trim() || null,
          verifikasi_langsung: verifikasiLangsung,
        },
      });
      setShowForm(false);
      setIsEditing(false);
      setFile(null);
      setCatatan("");
      await load();
      await swalSuccess(`Data ${modul} tahun ${tahun} tersimpan.`);
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  const ModulIcon = meta.Icon;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px", borderTop: "1px solid var(--border)", paddingTop: "16px", marginTop: "4px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
          padding: "14px 16px",
          borderRadius: "12px",
          background: "#f8fafc",
          border: "1px solid #e2e8f0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "10px",
              background: "#133b70",
              color: "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <FileCheck2 size={18} strokeWidth={1.75} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <h3 style={{ margin: 0, fontSize: "14.5px", fontWeight: 600, color: "var(--ink)" }}>{meta.title}</h3>
              {activeYearRow ? (
                <StatusBadge status={activeYearRow.status_verifikasi} />
              ) : (
                <span style={{ fontSize: "12px", padding: "2px 8px", borderRadius: "6px", background: "var(--neutral-bg)", color: "var(--neutral-fg)" }}>
                  Belum diisi
                </span>
              )}
            </div>
            <div style={{ fontSize: "12.5px", color: "var(--ink-muted)", marginTop: "2px" }}>
              {meta.statusTitle} · {meta.subtitle}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            setIsEditing(false);
            setTahun(defaultYear);
            if (modul === "SDM") {
              setJumlahSdm(suggestedSdmCount !== undefined ? String(suggestedSdmCount) : "");
            }
            if (modul === "ANGGARAN") {
              setJumlahAnggaran(suggestedAnggaran !== undefined ? String(suggestedAnggaran) : "");
            }
            if (modul === "TARGET") {
              setTargetUsaha("0");
              setTargetPenyelenggaraan("0");
              setTargetPemanfaatan("0");
            }
            setCatatan("");
            setFile(null);
            setVerifikasiLangsung(false);
            setShowForm(true);
          }}
        >
          <Plus size={15} strokeWidth={1.75} />
          <span>{meta.addLabel}</span>
        </button>
      </div>

      {modul === "TARGET" && (
        <div className="grid-cards">
          <StatCard label="Tertib Usaha" value={activeYearRow?.target_usaha ?? 0} meta="Tahun Berjalan" />
          <StatCard label="Tertib Penyelenggaraan" value={activeYearRow?.target_penyelenggaraan ?? 0} meta="Tahun Berjalan" />
          <StatCard label="Tertib Pemanfaatan" value={activeYearRow?.target_pemanfaatan ?? 0} meta="Tahun Berjalan" />
          <StatCard
            label="Total Target"
            value={
              activeYearRow
                ? activeYearRow.target_usaha + activeYearRow.target_penyelenggaraan + activeYearRow.target_pemanfaatan
                : 0
            }
            meta="Objek/Subjek"
          />
        </div>
      )}

      {modul === "ANGGARAN" && data?.anggaran_5_tahun && (
        <Budget5YearChart data={data.anggaran_5_tahun} />
      )}

      <HeroModal
        isOpen={showForm}
        onOpenChange={setShowForm}
        title={isEditing ? meta.modalTitleEdit : meta.modalTitleAdd}
        icon={<ModulIcon size={18} strokeWidth={1.75} />}
        size="lg"
        maxWidth="620px"
      >
        <form id={`form-rekap-${modul}`} onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="grid-2">
            {modul === "SDM" && (
              <div>
                <label className="label" htmlFor="rk-sdm">Jumlah SDM *</label>
                <input
                  id="rk-sdm"
                  type="number"
                  min={0}
                  className="input mono"
                  placeholder="Jumlah"
                  required
                  value={jumlahSdm}
                  onChange={(e) => setJumlahSdm(e.target.value)}
                />
              </div>
            )}

            {modul === "ANGGARAN" && (
              <div>
                <label className="label" htmlFor="rk-ang">Anggaran (Rp) *</label>
                <input
                  id="rk-ang"
                  type="number"
                  min={0}
                  className="input mono"
                  placeholder="Nominal"
                  required
                  value={jumlahAnggaran}
                  onChange={(e) => setJumlahAnggaran(e.target.value)}
                />
              </div>
            )}

            <div>
              <label className="label" htmlFor={`rk-thn-${modul}`}>Tahun *</label>
              <input
                id={`rk-thn-${modul}`}
                type="number"
                min={2000}
                max={2100}
                className="input mono"
                required
                disabled={isEditing}
                value={tahun}
                onChange={(e) => setTahun(Number(e.target.value))}
              />
            </div>

            {modul === "TARGET" && (
              <div>
                <span className="label">Total Target (Otomatis)</span>
                <div
                  className="tabular"
                  aria-live="polite"
                  style={{
                    minHeight: "40px",
                    padding: "8px 12px",
                    borderRadius: "var(--radius-control)",
                    border: "1px dashed #cbd5e1",
                    background: "#f8fafc",
                    color: "var(--ink)",
                    fontSize: "14px",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    userSelect: "none",
                  }}
                >
                  <span>{autoTargetTotal} Objek/Subjek</span>
                  <span style={{ fontSize: "11.5px", fontWeight: 400, color: "var(--ink-muted)" }}>
                    Jumlah 3 tertib
                  </span>
                </div>
              </div>
            )}
          </div>

          {modul === "TARGET" && (
            <div className="grid-cards" style={{ gap: "10px" }}>
              <div>
                <label className="label" htmlFor="rk-t-u">Tertib Usaha *</label>
                <input
                  id="rk-t-u"
                  type="number"
                  min={0}
                  className="input tabular"
                  required
                  value={targetUsaha}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setTargetUsaha(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="rk-t-py">Tertib Penyelenggaraan *</label>
                <input
                  id="rk-t-py"
                  type="number"
                  min={0}
                  className="input tabular"
                  required
                  value={targetPenyelenggaraan}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setTargetPenyelenggaraan(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="rk-t-pm">Tertib Pemanfaatan *</label>
                <input
                  id="rk-t-pm"
                  type="number"
                  min={0}
                  className="input tabular"
                  required
                  value={targetPemanfaatan}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setTargetPemanfaatan(e.target.value)}
                />
              </div>
            </div>
          )}

          <div>
            <label className="label" htmlFor={`rk-cat-${modul}`}>Catatan</label>
            <input
              id={`rk-cat-${modul}`}
              className="input"
              placeholder="Catatan"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
            />
          </div>

          <FileUploadInput
            label="Dokumen Pendukung"
            uploadedFile={file}
            onUploaded={setFile}
            onUploadFn={uploadFile}
          />

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "13px",
              color: "var(--ink-secondary)",
              padding: "10px 12px",
              borderRadius: "8px",
              background: "#f8fafc",
              border: "1px solid var(--border)",
              cursor: "pointer",
            }}
          >
            <input type="checkbox" checked={verifikasiLangsung} onChange={(e) => setVerifikasiLangsung(e.target.checked)} />
            <span>Langsung verifikasi</span>
          </label>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setShowForm(false);
                setIsEditing(false);
              }}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary">
              Simpan
            </button>
          </div>
        </form>
      </HeroModal>

      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <AppSelect style={{ minWidth: "160px" }} aria-label="Filter status rekap" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="">Semua Status</option>
          <option value="TERVERIFIKASI">Terverifikasi</option>
          <option value="DRAFT">Draf</option>
        </AppSelect>
        <input
          className="input"
          style={{ maxWidth: "220px" }}
          placeholder="Cari"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="table-wrap">
        {items.length === 0 ? (
          <EmptyState text="Belum ada data." />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>No</th>
                <th>Wilayah</th>
                {modul === "SDM" && <th>Jumlah SDM</th>}
                {modul === "ANGGARAN" && <th>Jumlah Anggaran</th>}
                {modul === "TARGET" && <th>Target (Usaha / Peny. / Pem. / Total)</th>}
                <th>Tahun</th>
                <th>Dokumen</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row, idx) => (
                <tr key={row.id}>
                  <td className="mono">{idx + 1}</td>
                  <td>
                    <CompactCell
                      text={data?.wilayah.kabupaten ?? "Kabupaten Pamekasan"}
                      bold
                      title="Detail Rekap"
                      details={[
                        { label: "Provinsi", value: data?.wilayah.provinsi ?? "Jawa Timur" },
                        { label: "Kabupaten", value: data?.wilayah.kabupaten ?? "Kabupaten Pamekasan" },
                        { label: "Tahun", value: String(row.tahun), mono: true },
                        { label: "Catatan", value: row.catatan },
                      ]}
                    />
                  </td>
                  {modul === "SDM" && <td className="mono">{row.jumlah_sdm ?? 0} Orang</td>}
                  {modul === "ANGGARAN" && (
                    <td className="mono">Rp {Number(row.jumlah_anggaran ?? 0).toLocaleString("id-ID")}</td>
                  )}
                  {modul === "TARGET" && (
                    <td className="mono">
                      {row.target_usaha} / {row.target_penyelenggaraan} / {row.target_pemanfaatan} ={" "}
                      <strong>{row.target_usaha + row.target_penyelenggaraan + row.target_pemanfaatan}</strong> Objek
                    </td>
                  )}
                  <td className="mono">{row.tahun}</td>
                  <td>
                    {row.file_id ? (
                      <a href={`/api/files/${row.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                        <Eye size={13} strokeWidth={1.6} />
                        <span>Lihat</span>
                      </a>
                    ) : (
                      <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>-</span>
                    )}
                  </td>
                  <td><StatusBadge status={row.status_verifikasi} /></td>
                  <td>
                    <div className="table-actions">
                    {row.status_verifikasi !== "TERVERIFIKASI" && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setTahun(row.tahun);
                        setJumlahSdm(row.jumlah_sdm !== null ? String(row.jumlah_sdm) : "");
                        setJumlahAnggaran(row.jumlah_anggaran !== null ? String(Number(row.jumlah_anggaran)) : "");
                        setTargetUsaha(String(row.target_usaha));
                        setTargetPenyelenggaraan(String(row.target_penyelenggaraan));
                        setTargetPemanfaatan(String(row.target_pemanfaatan));
                        setCatatan(row.catatan ?? "");
                        setFile(row.file_id ? { id: row.file_id, nama_asli: row.file_nama ?? "Dokumen" } : null);
                        setVerifikasiLangsung(row.status_verifikasi === "TERVERIFIKASI");
                        setIsEditing(true);
                        setShowForm(true);
                      }}
                    >
                      Ubah
                    </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        const next = row.status_verifikasi === "TERVERIFIKASI" ? "DRAFT" : "TERVERIFIKASI";
                        const ok = await swalConfirm(
                          next === "TERVERIFIKASI"
                            ? `Verifikasi rekap tahun ${row.tahun}?`
                            : `Buka kembali rekap tahun ${row.tahun} ke status DRAFT?`,
                          {
                            title: next === "TERVERIFIKASI" ? "Verifikasi Rekap" : "Buka Draf",
                            confirmText: next === "TERVERIFIKASI" ? "Ya, Verifikasi" : "Ya, Buka Draf",
                          }
                        );
                        if (!ok) return;
                        try {
                          await apiFetch("/api/rencana/rekap", {
                            method: "PATCH",
                            body: { id: row.id, status_verifikasi: next },
                          });
                          await load();
                          await swalSuccess(next === "TERVERIFIKASI" ? "Data diverifikasi." : "Data dikembalikan ke draf.");
                        } catch (e2) {
                          await swalError((e2 as Error).message);
                        }
                      }}
                    >
                      {row.status_verifikasi === "TERVERIFIKASI" ? "Buka Draf" : "Verifikasi"}
                    </button>
                    {row.status_verifikasi !== "TERVERIFIKASI" && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={async () => {
                          const ok = await swalConfirm(`Hapus data ${modul} tahun ${row.tahun}?`, {
                            danger: true,
                            confirmText: "Hapus",
                          });
                          if (!ok) return;
                          try {
                            await apiFetch(`/api/rencana/rekap?id=${row.id}`, { method: "DELETE" });
                            await load();
                            await swalSuccess("Data rekap dihapus.");
                          } catch (e2) {
                            await swalError((e2 as Error).message);
                          }
                        }}
                      >
                        Hapus
                      </button>
                    )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
