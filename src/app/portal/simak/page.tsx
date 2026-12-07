"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, Search } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { HeroModal } from "@/components/HeroModal";
import { SimakDynamicFields, SimakFieldDef, validateRequiredSimakFields } from "@/components/SimakDynamicFields";
import { CompactCell, DetailIconButton } from "@/components/TableDetail";
import {
  AlertBanner,
  EmptyState,
  FileUploadInput,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { apiFetch, uploadFile } from "@/lib/api-client";
import { swalError, swalSuccess } from "@/lib/swal";

interface SimakPermintaanItem {
  id: string;
  jenis_pengawasan: string;
  kode_simak: string;
  judul_simak: string;
  jenis_tertib: string;
  sasaran_peran: string;
  tenggat: string | null;
  status_permintaan: string;
  objek_id: string;
  objek_nama: string;
  isian_id: string | null;
  versi: number | null;
  status_verifikasi: string | null;
  alasan_tolak: string | null;
  skor_total?: string | number | null;
  kesimpulan?: string | null;
}

interface SimakDef {
  id: string;
  kode: string;
  judul: string;
  fields: SimakFieldDef[];
}

interface SimakIsianDetail {
  id: string;
  versi: number;
  tanggal_pengawasan: string | null;
  jawaban: Record<string, unknown> | null;
  status_verifikasi: string;
  alasan_tolak: string | null;
  skor_total: string | number | null;
  kesimpulan: string | null;
  lampiran: Array<{ id: string; file_id: string; jenis: string; nama_asli: string }>;
}

const TERTIB_LABELS: Record<string, string> = {
  USAHA: "Tertib Usaha",
  PENYELENGGARAAN: "Tertib Penyelenggaraan",
  PEMANFAATAN: "Tertib Pemanfaatan",
};

export default function PortalSimakPage() {
  const [items, setItems] = useState<SimakPermintaanItem[]>([]);
  const [defs, setDefs] = useState<SimakDef[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);

  const [activeItem, setActiveItem] = useState<SimakPermintaanItem | null>(null);
  const [isianDetail, setIsianDetail] = useState<SimakIsianDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [tglPengawasan, setTglPengawasan] = useState(() => new Date().toISOString().slice(0, 10));
  const [jawaban, setJawaban] = useState<Record<string, unknown>>({});
  const [suratFile, setSuratFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [buktiFile, setBuktiFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [permRes, defRes] = await Promise.all([
        apiFetch<{ items: SimakPermintaanItem[] }>("/api/simak/permintaan?page=1&pageSize=100", {
          includePetugas: false,
        }),
        apiFetch<{ items: SimakDef[] }>("/api/simak/definisi", { includePetugas: false }),
      ]);
      setItems(permRes.items);
      setDefs(defRes.items);
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const effectiveStatus = (it: SimakPermintaanItem) =>
    it.status_permintaan === "TIDAK_MENYAMPAIKAN" ||
    it.status_permintaan === "LEWAT_TENGGAT_PERBAIKAN"
      ? it.status_permintaan
      : it.status_verifikasi ?? it.status_permintaan;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const st = effectiveStatus(item);
      if (statusFilter === "PERLU_DIISI" && !["DIMINTA", "DRAFT", "DITOLAK"].includes(st)) {
        return false;
      }
      if (statusFilter && statusFilter !== "PERLU_DIISI" && st !== statusFilter) {
        return false;
      }
      if (q) {
        return (
          item.objek_nama.toLowerCase().includes(q) ||
          item.kode_simak.toLowerCase().includes(q) ||
          item.judul_simak.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, search, statusFilter]);

  const stats = useMemo(() => {
    let perluDiisi = 0;
    let menunggu = 0;
    let terverifikasi = 0;
    for (const it of items) {
      const st = effectiveStatus(it);
      if (st === "TERVERIFIKASI") terverifikasi += 1;
      else if (st === "MENUNGGU_VERIFIKASI") menunggu += 1;
      else if (["DIMINTA", "DRAFT", "DITOLAK"].includes(st)) perluDiisi += 1;
    }
    return { total: items.length, perluDiisi, menunggu, terverifikasi };
  }, [items]);

  async function openSimak(item: SimakPermintaanItem) {
    setActiveItem(item);
    setIsianDetail(null);
    setSuratFile(null);
    setBuktiFile(null);
    setJawaban({});
    setTglPengawasan(new Date().toISOString().slice(0, 10));
    setLoadingDetail(true);
    try {
      const res = await apiFetch<{ items: SimakIsianDetail[] }>(
        `/api/simak/isian?permintaan_id=${item.id}`,
        { includePetugas: false }
      );
      const latest = res.items[0] ?? null;
      setIsianDetail(latest);
      if (latest) {
        if (latest.tanggal_pengawasan) {
          setTglPengawasan(latest.tanggal_pengawasan.slice(0, 10));
        }
        setJawaban((latest.jawaban as Record<string, unknown>) ?? {});
        const surat = latest.lampiran?.find((l) => l.jenis === "SURAT_PERNYATAAN");
        const bukti = latest.lampiran?.find((l) => l.jenis === "BUKTI");
        if (surat) setSuratFile({ id: surat.file_id, nama_asli: surat.nama_asli });
        if (bukti) setBuktiFile({ id: bukti.file_id, nama_asli: bukti.nama_asli });
      }
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function submitIsian(submit: boolean) {
    if (!activeItem) return;
    if (submit && activeDef?.fields?.length) {
      const errMsg = validateRequiredSimakFields(activeDef.fields, jawaban);
      if (errMsg) {
        await swalError(errMsg, "Isian Belum Lengkap");
        return;
      }
    }
    setSaving(true);
    try {
      const lampiran: Array<{ file_id: string; jenis: "SURAT_PERNYATAAN" | "BUKTI" }> = [];
      if (suratFile) lampiran.push({ file_id: suratFile.id, jenis: "SURAT_PERNYATAAN" });
      if (buktiFile) lampiran.push({ file_id: buktiFile.id, jenis: "BUKTI" });
      await apiFetch("/api/simak/isian", {
        method: "POST",
        includePetugas: false,
        body: {
          permintaan_id: activeItem.id,
          tanggal_pengawasan: tglPengawasan,
          jawaban,
          submit,
          lampiran,
        },
      });
      setActiveItem(null);
      await load();
      await swalSuccess(
        submit ? "Daftar Simak dikirim untuk verifikasi." : "Draf tersimpan."
      );
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const activeDef = activeItem ? defs.find((d) => d.kode === activeItem.kode_simak) ?? null : null;
  const activeStatus = activeItem ? effectiveStatus(activeItem) : "";
  const isEditable =
    !activeStatus || ["DIMINTA", "DRAFT", "DITOLAK"].includes(activeStatus);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="grid-cards">
        <StatCard label="Total Permintaan" value={stats.total} />
        <StatCard label="Perlu Diisi" value={stats.perluDiisi} />
        <StatCard label="Menunggu Verifikasi" value={stats.menunggu} />
        <StatCard label="Terverifikasi" value={stats.terverifikasi} />
      </div>

      <div className="filter-toolbar">
        <div className="filter-toolbar-controls">
          <div className="filter-search-wrap">
            <Search size={14} strokeWidth={1.75} className="filter-search-icon" />
            <input
              type="search"
              className="input"
              aria-label="Cari objek atau kode simak"
              placeholder="Cari"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <AppSelect
            compact
            style={{ width: "200px" }}
            aria-label="Filter status daftar simak"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Semua status</option>
            <option value="PERLU_DIISI">Perlu Diisi / Draf</option>
            <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
            <option value="TERVERIFIKASI">Terverifikasi</option>
            <option value="DITOLAK">Ditolak</option>
          </AppSelect>
        </div>
        <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
          {loading ? "Memuat..." : `${filteredItems.length} permintaan`}
        </span>
      </div>

      <div className="table-wrap">
        {filteredItems.length === 0 ? (
          <EmptyState
            text={
              search.trim() || statusFilter
                ? "Tidak ada Daftar Simak yang cocok."
                : "Belum ada permintaan Daftar Simak dari Dinas."
            }
          />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Objek</th>
                <th>Tertib</th>
                <th>Tenggat</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((it) => {
                const st = effectiveStatus(it);
                const editable = ["DIMINTA", "DRAFT", "DITOLAK"].includes(st);
                return (
                  <tr key={it.id}>
                    <td className="mono">{it.kode_simak}</td>
                    <td>
                      <CompactCell
                        text={it.objek_nama}
                        bold
                        title="Detail Permintaan Simak"
                        details={[
                          { label: "Kode", value: it.kode_simak, mono: true },
                          { label: "Judul Simak", value: it.judul_simak },
                          { label: "Objek", value: it.objek_nama },
                          { label: "Sasaran", value: it.sasaran_peran },
                        ]}
                      />
                    </td>
                    <td>{TERTIB_LABELS[it.jenis_tertib] ?? it.jenis_tertib}</td>
                    <td className="mono">{it.tenggat ? it.tenggat.slice(0, 10) : "-"}</td>
                    <td>
                      <div className="table-cell-row">
                        <StatusBadge status={st} />
                        {it.alasan_tolak && (
                          <DetailIconButton
                            title="Catatan Penolakan"
                            items={[{ label: "Alasan", value: it.alasan_tolak }]}
                            ariaLabel="Lihat alasan tolak"
                          />
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className={editable ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"}
                          onClick={() => openSimak(it)}
                        >
                          {st === "DITOLAK" ? "Perbaiki" : editable ? "Isi Simak" : "Lihat"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <HeroModal
        isOpen={Boolean(activeItem)}
        onOpenChange={(open) => {
          if (!open) setActiveItem(null);
        }}
        title={activeItem ? `[${activeItem.kode_simak}] ${activeItem.objek_nama}` : "Daftar Simak"}
        subtitle={activeItem?.judul_simak}
        icon={<ClipboardList size={18} strokeWidth={1.75} />}
        size="lg"
        maxWidth="920px"
        footer={
          isEditable ? (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveItem(null)}
                disabled={saving}
              >
                Tutup
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => submitIsian(false)}
                disabled={saving || loadingDetail}
              >
                Simpan Draf
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => submitIsian(true)}
                disabled={saving || loadingDetail}
              >
                {saving ? "Mengirim..." : "Kirim"}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveItem(null)}>
              Tutup
            </button>
          )
        }
      >
        {loadingDetail ? (
          <div style={{ padding: "16px 0", fontSize: "13px", color: "var(--ink-muted)" }}>
            Memuat formulir...
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px", minWidth: 0, width: "100%" }}>
            {activeItem?.alasan_tolak && (
              <AlertBanner tone="error" message={`Ditolak: ${activeItem.alasan_tolak}`} />
            )}

            {!isEditable && isianDetail && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                  flexWrap: "wrap",
                  paddingBottom: "12px",
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <StatusBadge status={isianDetail.status_verifikasi} />
                  <span className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                    v{isianDetail.versi}
                  </span>
                </div>
                {isianDetail.skor_total !== null && (
                  <span className="mono" style={{ fontSize: "13px", fontWeight: 600 }}>
                    Skor {isianDetail.skor_total} · {isianDetail.kesimpulan ?? "-"}
                  </span>
                )}
              </div>
            )}

            <div>
              <label className="label" htmlFor="portal-simak-tgl">Tanggal Pengawasan</label>
              <input
                id="portal-simak-tgl"
                type="date"
                className="input mono"
                style={{ maxWidth: "220px" }}
                disabled={!isEditable}
                value={tglPengawasan}
                onChange={(e) => setTglPengawasan(e.target.value)}
              />
            </div>

            <fieldset disabled={!isEditable} style={{ border: "none", padding: 0, margin: 0, minWidth: 0, width: "100%" }}>
              <SimakDynamicFields
                fields={activeDef?.fields ?? []}
                value={jawaban}
                onChange={setJawaban}
                idPrefix="portal-sf"
              />
            </fieldset>

            {isianDetail && isianDetail.lampiran.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span className="label" style={{ marginBottom: 0 }}>Lampiran Terunggah</span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {isianDetail.lampiran.map((l) => (
                    <a
                      key={l.id}
                      href={`/api/files/${l.file_id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                    >
                      {l.jenis === "SURAT_PERNYATAAN" ? "Surat Pernyataan" : "Bukti"}: {l.nama_asli}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {isEditable && (
              <div className="grid-2">
                <FileUploadInput
                  label="Surat Pernyataan"
                  uploadedFile={suratFile}
                  onUploaded={setSuratFile}
                  onUploadFn={uploadFile}
                />
                <FileUploadInput
                  label="Bukti Dukung"
                  uploadedFile={buktiFile}
                  onUploaded={setBuktiFile}
                  onUploadFn={uploadFile}
                />
              </div>
            )}
          </div>
        )}
      </HeroModal>
    </div>
  );
}
