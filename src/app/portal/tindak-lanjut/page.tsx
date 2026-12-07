"use client";

import React, { useEffect, useState } from "react";
import { ListChecks } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { HeroModal } from "@/components/HeroModal";
import { CompactCell, DetailIconButton } from "@/components/TableDetail";
import { EmptyState, FileUploadInput, StatCard, StatusBadge } from "@/components/ui";
import { apiFetch, uploadFile } from "@/lib/api-client";
import { swalError, swalSuccess } from "@/lib/swal";

interface TindakLanjutRow {
  id: string;
  versi: number;
  uraian: string;
  file_id: string | null;
  file_nama: string | null;
  status_verifikasi: string;
  alasan_tolak: string | null;
  created_at: string;
}

interface RekomendasiItem {
  id: string;
  objek_id: string;
  objek_nama: string;
  kode_simak: string;
  jenis_tertib: string;
  uraian: string;
  tindakan: string;
  tenggat: string;
  status: string;
  tindak_lanjut: TindakLanjutRow[];
}

interface RekomendasiResponse {
  kartu: {
    total: number;
    menunggu: number;
    selesai: number;
    lewat_tenggat: number;
    pending_bukti: number;
  };
  items: RekomendasiItem[];
}

const TERTIB_LABELS: Record<string, string> = {
  USAHA: "Tertib Usaha",
  PENYELENGGARAAN: "Tertib Penyelenggaraan",
  PEMANFAATAN: "Tertib Pemanfaatan",
};

export default function PortalTindakLanjutPage() {
  const [data, setData] = useState<RekomendasiResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tlUraian, setTlUraian] = useState("");
  const [tlFile, setTlFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      const res = await apiFetch<RekomendasiResponse>(
        `/api/rekomendasi${qs.toString() ? `?${qs.toString()}` : ""}`,
        { includePetugas: false }
      );
      setData(res);
    } catch (err) {
      await swalError((err as Error).message);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const selected = selectedId
    ? data?.items.find((r) => r.id === selectedId) ?? null
    : null;

  async function submitTindakLanjut(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await apiFetch(`/api/rekomendasi/${selected.id}/tindak-lanjut`, {
        method: "POST",
        includePetugas: false,
        body: {
          uraian: tlUraian,
          file_id: tlFile?.id ?? null,
        },
      });
      setTlUraian("");
      setTlFile(null);
      await load();
      await swalSuccess("Bukti tindak lanjut terkirim dan menunggu verifikasi.");
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {data && (
        <div className="grid-cards">
          <StatCard label="Total Rekomendasi" value={data.kartu.total} />
          <StatCard label="Perlu Tindak Lanjut" value={data.kartu.menunggu} />
          <StatCard label="Menunggu Verifikasi" value={data.kartu.pending_bukti} />
          <StatCard label="Selesai" value={data.kartu.selesai} />
        </div>
      )}

      <div className="filter-toolbar">
        <div className="filter-toolbar-controls">
          <AppSelect
            compact
            style={{ width: "210px" }}
            aria-label="Filter status rekomendasi"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Semua status</option>
            <option value="MENUNGGU_TINDAK_LANJUT">Perlu Tindak Lanjut</option>
            <option value="LEWAT_TENGGAT">Lewat Tenggat</option>
            <option value="SELESAI">Selesai</option>
          </AppSelect>
        </div>
        <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
          {data?.items.length ?? 0} rekomendasi
        </span>
      </div>

      <div className="table-wrap">
        {!data || data.items.length === 0 ? (
          <EmptyState
            text={
              statusFilter
                ? "Tidak ada rekomendasi pada status ini."
                : "Belum ada rekomendasi tindak lanjut dari Dinas."
            }
          />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Tertib / Simak</th>
                <th>Objek</th>
                <th>Tindakan</th>
                <th>Tenggat</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id}>
                  <td className="mono">
                    {TERTIB_LABELS[r.jenis_tertib] ?? r.jenis_tertib} · {r.kode_simak}
                  </td>
                  <td><CompactCell text={r.objek_nama} bold maxWidth="190px" title="Objek" /></td>
                  <td>
                    <CompactCell
                      text={r.tindakan}
                      maxWidth="240px"
                      title="Detail Rekomendasi"
                      details={[
                        { label: "Temuan", value: r.uraian },
                        { label: "Tindakan", value: r.tindakan },
                      ]}
                    />
                  </td>
                  <td className="mono">{r.tenggat.slice(0, 10)}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setSelectedId(r.id);
                          setTlUraian("");
                          setTlFile(null);
                        }}
                      >
                        {["MENUNGGU_TINDAK_LANJUT", "LEWAT_TENGGAT"].includes(r.status) ? "Tindak Lanjuti" : "Lihat"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <HeroModal
        isOpen={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={selected ? selected.objek_nama : "Tindak Lanjut"}
        subtitle={
          selected
            ? `${TERTIB_LABELS[selected.jenis_tertib] ?? selected.jenis_tertib} · ${selected.kode_simak} · Tenggat ${selected.tenggat.slice(0, 10)}`
            : undefined
        }
        icon={<ListChecks size={18} strokeWidth={1.75} />}
        size="lg"
        maxWidth="760px"
      >
        {selected && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <StatusBadge status={selected.status} />
            </div>

            <div className="grid-2" style={{ gap: "12px" }}>
              <div style={{ padding: "12px", borderRadius: "var(--radius-control)", background: "var(--surface-subtle)" }}>
                <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink-muted)" }}>Temuan Dinas</div>
                <div style={{ fontSize: "13px", marginTop: "4px", whiteSpace: "pre-wrap" }}>{selected.uraian}</div>
              </div>
              <div style={{ padding: "12px", borderRadius: "var(--radius-control)", background: "var(--surface-subtle)" }}>
                <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink-muted)" }}>Tindakan Perbaikan</div>
                <div style={{ fontSize: "13px", marginTop: "4px", whiteSpace: "pre-wrap" }}>{selected.tindakan}</div>
              </div>
            </div>

            {["MENUNGGU_TINDAK_LANJUT", "LEWAT_TENGGAT"].includes(selected.status) &&
              (selected.tindak_lanjut.some((tl) => tl.status_verifikasi === "MENUNGGU_VERIFIKASI") ? (
                <div className="alert alert-info" style={{ fontSize: "13px" }}>
                  Bukti tindak lanjut Anda sedang menunggu verifikasi dari Admin Dinas.
                </div>
              ) : (
                <form onSubmit={submitTindakLanjut} style={{ display: "flex", flexDirection: "column", gap: "10px", paddingTop: "12px", borderTop: "1px solid var(--border)" }}>
                  <label className="label" htmlFor="portal-tl-uraian" style={{ marginBottom: 0 }}>
                    Uraian Perbaikan *
                  </label>
                  <textarea
                    id="portal-tl-uraian"
                    className="textarea"
                    placeholder="Uraian"
                    required
                    minLength={10}
                    value={tlUraian}
                    onChange={(e) => setTlUraian(e.target.value)}
                  />
                  <FileUploadInput
                    label="Berkas Bukti (PDF, JPG, atau PNG)"
                    uploadedFile={tlFile}
                    onUploaded={setTlFile}
                    onUploadFn={uploadFile}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                      {busy ? "Mengirim..." : "Kirim Bukti"}
                    </button>
                  </div>
                </form>
              ))}

            <div>
              <div style={{ fontSize: "13px", fontWeight: 600, marginBottom: "8px" }}>
                Riwayat Bukti ({selected.tindak_lanjut.length})
              </div>
              {selected.tindak_lanjut.length === 0 ? (
                <EmptyState text="Belum ada bukti dikirim." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Versi</th>
                        <th>Uraian</th>
                        <th>Berkas</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.tindak_lanjut.map((tl) => (
                        <tr key={tl.id}>
                          <td className="mono">v{tl.versi}</td>
                          <td>
                            <CompactCell
                              text={tl.uraian}
                              title={`Bukti v${tl.versi}`}
                              details={[
                                { label: "Uraian", value: tl.uraian },
                                { label: "Tanggal", value: tl.created_at.slice(0, 10), mono: true },
                              ]}
                            />
                          </td>
                          <td>
                            {tl.file_id ? (
                              <a href={`/api/files/${tl.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                                Berkas
                              </a>
                            ) : (
                              <span style={{ color: "var(--ink-faint)", fontSize: "12px" }}>-</span>
                            )}
                          </td>
                          <td>
                            <div className="table-cell-row">
                              <StatusBadge status={tl.status_verifikasi} />
                              {tl.alasan_tolak && (
                                <DetailIconButton title="Alasan Penolakan" items={[{ label: "Alasan", value: tl.alasan_tolak }]} />
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </HeroModal>
    </div>
  );
}
