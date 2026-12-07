"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Printer, Search } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { HeroModal } from "@/components/HeroModal";
import { YearSelect } from "@/components/YearSelect";
import { CompactCell, DetailIconButton } from "@/components/TableDetail";
import {
  EmptyState,
  FileUploadInput,
  StatusBadge,
} from "@/components/ui";
import {
  apiFetch,
  getActivePetugasId,
  getCookieValue,
  safeExternalHref,
  uploadFile,
  useTabQueryState,
} from "@/lib/api-client";
import { swalConfirm, swalError, swalPrompt, swalSuccess } from "@/lib/swal";

export default function AdminPelatihanPage() {
  const [tab, setTab] = useTabQueryState(
    "perencanaan",
    ["perencanaan", "kegiatan", "rekap"] as const
  );
  const [tahunFilter, setTahunFilter] = useState("");
  const [kegSearch, setKegSearch] = useState("");
  const [kegiatan, setKegiatan] = useState<
    Array<{
      id: string;
      tahun: number;
      nama: string;
      metode: string;
      kategori_peserta?: string;
      lokasi: string;
      tanggal_mulai: string;
      tanggal_selesai: string;
      laporan_pelatihan_id: string | null;
      status_verifikasi: string | null;
      alasan_tolak?: string | null;
      laporan_catatan?: string | null;
      laporan_file_id?: string | null;
      laporan_file_nama?: string | null;
      jumlah_peserta: number;
      peserta_l: number;
      peserta_p: number;
    }>
  >([]);
  const [metodeList, setMetodeList] = useState<Array<{ kode: string; nama: string; aktif: boolean }>>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailPel, setDetailPel] = useState<{
    pelatihan: { id: string; nama: string; status_verifikasi: string | null };
    peserta: Array<{ id: string; nama: string; jenis_kelamin: string; nik_masked: string }>;
  } | null>(null);

  const [perencanaan, setPerencanaan] = useState<
    Array<{
      id: string;
      tahun: number;
      target: number;
      tautan_dokumen?: string | null;
      file_id?: string | null;
      file_nama?: string | null;
      status_verifikasi: string;
      alasan_tolak?: string | null;
    }>
  >([]);
  const [tahunOptions, setTahunOptions] = useState<string[]>(["2026", "2025", "2024"]);
  const [planSearch, setPlanSearch] = useState("");
  const [planStatusFilter, setPlanStatusFilter] = useState("");
  const [metodeFilter, setMetodeFilter] = useState("");
  const [rekap, setRekap] = useState<
    Array<{ tahun: number; target: number | null; total_tkk: number; terpenuhi: number; capaian_persen: number | null }>
  >([]);

  // Modal Tambah Pelatihan & Edit Pelatihan + Laporan
  const [showAddPel, setShowAddPel] = useState(false);
  const [pelTahun, setPelTahun] = useState(() => new Date().getFullYear());
  const [pelNama, setPelNama] = useState("");
  const [pelMetode, setPelMetode] = useState("REGULER");
  const [pelKategori, setPelKategori] = useState<"UMUM" | "TENAGA_AHLI" | "TENAGA_TERAMPIL">("UMUM");
  const [pelLokasi, setPelLokasi] = useState("Pamekasan");
  const [pelMulai, setPelMulai] = useState(() => new Date().toISOString().slice(0, 10));
  const [pelSelesai, setPelSelesai] = useState(() => new Date().toISOString().slice(0, 10));

  const [editPelId, setEditPelId] = useState<string | null>(null);
  const [editPelNama, setEditPelNama] = useState("");
  const [editPelMetode, setEditPelMetode] = useState("REGULER");
  const [editPelKategori, setEditPelKategori] = useState<"UMUM" | "TENAGA_AHLI" | "TENAGA_TERAMPIL">("UMUM");
  const [editPelLokasi, setEditPelLokasi] = useState("");
  const [editPelMulai, setEditPelMulai] = useState("");
  const [editPelSelesai, setEditPelSelesai] = useState("");
  const [editLapCatatan, setEditLapCatatan] = useState("");
  const [editLapFile, setEditLapFile] = useState<{ id: string; nama_asli: string } | null>(null);

  // Form Peserta
  const [pesNama, setPesNama] = useState("");
  const [pesJk, setPesJk] = useState<"L" | "P">("L");
  const [pesNik, setPesNik] = useState("");
  const [editPesId, setEditPesId] = useState<string | null>(null);
  const [editPesNama, setEditPesNama] = useState("");
  const [editPesJk, setEditPesJk] = useState<"L" | "P">("L");
  const [editPesNik, setEditPesNik] = useState("");

  // Form Perencanaan
  const [showAddPlan, setShowAddPlan] = useState(false);
  const [editPlanId, setEditPlanId] = useState<string | null>(null);
  const [planTahun, setPlanTahun] = useState(() => new Date().getFullYear());
  const [planTarget, setPlanTarget] = useState(100);
  const [planTautan, setPlanTautan] = useState("");
  const [planFile, setPlanFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [planDirect, setPlanDirect] = useState(false);

  const load = useCallback(async () => {
    try {
      const qs = tahunFilter ? `?tahun=${encodeURIComponent(tahunFilter)}` : "";
      const [keg, per, rek, master] = await Promise.all([
        apiFetch<{ items: typeof kegiatan }>(`/api/pelatihan${qs}`),
        apiFetch<{ items: typeof perencanaan }>("/api/perencanaan-pelatihan"),
        apiFetch<{ items: typeof rekap }>(`/api/rekap-pelatihan${qs}`),
        apiFetch<{
          tahun?: Array<{ tahun: number }>;
          metode_pelatihan?: Array<{ kode: string; nama: string; aktif: boolean }>;
        }>("/api/admin/master").catch(
          () => ({
            tahun: [] as Array<{ tahun: number }>,
            metode_pelatihan: [] as Array<{ kode: string; nama: string; aktif: boolean }>,
          })
        ),
      ]);
      setKegiatan(keg.items);
      setPerencanaan(per.items);
      setRekap(rek.items);
      if (master.tahun && master.tahun.length > 0) {
        setTahunOptions(master.tahun.map((t) => String(t.tahun)));
      }
      if (master.metode_pelatihan) {
        setMetodeList(master.metode_pelatihan.filter((m) => m.aktif !== false));
      }
    } catch (e) {
      await swalError((e as Error).message);
    }
  }, [tahunFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function openDetail(id: string) {
    try {
      const res = await apiFetch<typeof detailPel>(`/api/pelatihan/${id}`);
      setEditPesId(null);
      setDetailPel(res);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function handleImportPelatihan(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const pid = getActivePetugasId();
    if (pid) fd.append("petugas_id", pid);
    const headers: Record<string, string> = {};
    const csrf = getCookieValue("sipjaki_csrf");
    if (csrf) headers["X-CSRF-Token"] = csrf;
    try {
      const r = await fetch("/api/pelatihan/import", { method: "POST", headers, body: fd });
      const j = await r.json().catch(() => null);
      if (!r.ok) {
        await swalError(j?.error?.message ?? "Impor gagal");
        return;
      }
      const errs = Array.isArray(j?.data?.errors) ? (j.data.errors as Array<{ row: number; reason: string }>) : [];
      await load();
      if (errs.length > 0) {
        const detail = errs.slice(0, 3).map((x) => `Baris ${x.row}: ${x.reason}`).join("; ");
        await swalError(`${j?.data?.importedCount ?? 0} masuk, ${errs.length} gagal. ${detail}`, "Sebagian Gagal Impor");
      } else {
        await swalSuccess(`Impor pelatihan: ${j?.data?.importedCount ?? 0} kegiatan berhasil masuk.`);
      }
    } finally {
      e.target.value = "";
    }
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) return;
    const ok = await swalConfirm(`Hapus ${selectedIds.length} kegiatan pelatihan terpilih?`, {
      danger: true,
      confirmText: "Hapus",
    });
    if (!ok) return;
    try {
      const res = await apiFetch<{ deletedCount: number }>("/api/pelatihan/bulk-delete", {
        method: "POST",
        body: { pelatihan_ids: selectedIds },
      });
      setSelectedIds([]);
      await load();
      await swalSuccess(`${res.deletedCount} kegiatan dihapus.`);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function handleSingleDelete(id: string, nama: string) {
    const ok = await swalConfirm(`Hapus kegiatan dan laporan "${nama}"?`, {
      title: "Hapus Kegiatan",
      danger: true,
      confirmText: "Ya, Hapus",
    });
    if (!ok) return;
    try {
      await apiFetch<{ deletedCount: number }>("/api/pelatihan/bulk-delete", {
        method: "POST",
        body: { pelatihan_ids: [id] },
      });
      setSelectedIds((prev) => prev.filter((item) => item !== id));
      await load();
      await swalSuccess("Kegiatan dan laporan pelatihan dihapus.");
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function verifyLaporan(id: string, keputusan: "TERVERIFIKASI" | "DITOLAK" | "BATAL_VERIFIKASI") {
    let alasan: string | undefined;
    if (keputusan === "TERVERIFIKASI") {
      const ok = await swalConfirm("Sahkan laporan kegiatan pelatihan ini?", {
        title: "Sahkan Laporan",
        confirmText: "Ya, Sahkan",
      });
      if (!ok) return;
    } else {
      const promptVal = await swalPrompt({
        title: keputusan === "DITOLAK" ? "Tolak Laporan" : "Batal Verifikasi",
        inputLabel: "Alasan",
        input: "textarea",
        minLength: 10,
        required: true,
        confirmText: "Kirim",
      });
      if (!promptVal) return;
      alasan = promptVal;
    }
    try {
      await apiFetch(`/api/laporan-pelatihan/${id}/verify`, {
        method: "POST",
        body: { keputusan, ...(alasan ? { alasan } : {}) },
      });
      await load();
      await swalSuccess(`Laporan fasilitasi (${keputusan}).`);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function verifyPerencanaan(id: string, keputusan: "TERVERIFIKASI" | "DITOLAK" | "BATAL_VERIFIKASI") {
    let alasan: string | undefined;
    if (keputusan === "TERVERIFIKASI") {
      const ok = await swalConfirm("Verifikasi target perencanaan pelatihan ini?", {
        title: "Verifikasi Target",
        confirmText: "Ya, Verifikasi",
      });
      if (!ok) return;
    } else if (keputusan === "BATAL_VERIFIKASI") {
      const ok = await swalConfirm("Batalkan verifikasi target perencanaan ini?", {
        title: "Batal Verifikasi Target",
        confirmText: "Ya, Batalkan",
        danger: true,
      });
      if (!ok) return;
    }
    if (keputusan === "DITOLAK") {
      const promptVal = await swalPrompt({
        title: "Tolak Target",
        inputLabel: "Alasan",
        input: "textarea",
        minLength: 10,
        required: true,
        confirmText: "Tolak",
      });
      if (!promptVal) return;
      alasan = promptVal;
    }
    try {
      await apiFetch("/api/perencanaan-pelatihan", {
        method: "PATCH",
        body: { id, keputusan, ...(alasan ? { alasan } : {}) },
      });
      await load();
      await swalSuccess(`Target perencanaan (${keputusan}).`);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  const filteredKegiatan = kegiatan.filter((k) => {
    if (metodeFilter && k.metode !== metodeFilter) return false;
    if (!kegSearch.trim()) return true;
    const q = kegSearch.trim().toLowerCase();
    return k.nama.toLowerCase().includes(q) || k.lokasi.toLowerCase().includes(q) || k.metode.toLowerCase().includes(q);
  });

  const selectableKegiatan = filteredKegiatan.filter((k) => k.status_verifikasi !== "TERVERIFIKASI");
  const allSelected =
    selectableKegiatan.length > 0 && selectableKegiatan.every((k) => selectedIds.includes(k.id));

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Bagian Pelatihan TKK">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "perencanaan"}
          className={`tab-btn ${tab === "perencanaan" ? "active" : ""}`}
          onClick={() => setTab("perencanaan")}
        >
          Perencanaan Pelatihan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "kegiatan"}
          className={`tab-btn ${tab === "kegiatan" ? "active" : ""}`}
          onClick={() => setTab("kegiatan")}
        >
          Dashboard Pelatihan ({kegiatan.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "rekap"}
          className={`tab-btn ${tab === "rekap" ? "active" : ""}`}
          onClick={() => setTab("rekap")}
        >
          Rekapitulasi TKK Pelatihan
        </button>
      </div>

      {tab === "kegiatan" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari kegiatan atau lokasi"
                  aria-label="Cari kegiatan pelatihan"
                  value={kegSearch}
                  onChange={(e) => setKegSearch(e.target.value)}
                />
              </div>
              <AppSelect
                compact
                style={{ width: "145px" }}
                aria-label="Filter tahun pelatihan"
                value={tahunFilter}
                onChange={(e) => setTahunFilter(e.target.value)}
              >
                <option value="">Semua Tahun</option>
                {tahunOptions.map((th) => (
                  <option key={th} value={th}>{th}</option>
                ))}
              </AppSelect>
              <AppSelect
                compact
                style={{ width: "175px" }}
                aria-label="Filter metode pelatihan"
                value={metodeFilter}
                onChange={(e) => setMetodeFilter(e.target.value)}
              >
                <option value="">Semua Metode</option>
                {metodeList.map((m) => (
                  <option key={m.kode} value={m.kode}>{m.nama}</option>
                ))}
              </AppSelect>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setKegSearch("");
                  setTahunFilter("");
                  setMetodeFilter("");
                }}
              >
                Reset
              </button>
            </div>
            <div className="filter-toolbar-actions">
              {selectedIds.length > 0 && (
                <button type="button" className="btn btn-danger btn-sm" onClick={handleBulkDelete}>
                  Hapus Terpilih ({selectedIds.length})
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab("rekap")}>
                Lihat Rekap Pelatihan
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddPel(true)}>
                <Plus size={14} strokeWidth={1.75} />
                <span>Tambah Pelatihan</span>
              </button>
              <a href="/api/pelatihan/template" className="btn btn-secondary btn-sm">Templat</a>
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                <span>Import Pelatihan</span>
                <input type="file" accept=".xlsx" onChange={handleImportPelatihan} style={{ display: "none" }} />
              </label>
              <a
                href={`/api/export?table=pelatihan&format=xlsx${tahunFilter ? `&tahun=${tahunFilter}` : ""}`}
                className="btn btn-secondary btn-sm"
              >
                XLSX
              </a>
              <a
                href={`/api/export?table=pelatihan&format=csv${tahunFilter ? `&tahun=${tahunFilter}` : ""}`}
                className="btn btn-secondary btn-sm"
              >
                CSV
              </a>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                <Printer size={14} strokeWidth={1.75} />
                <span>Cetak</span>
              </button>
            </div>
          </div>

          <div className="table-wrap">
            {filteredKegiatan.length === 0 ? (
              <EmptyState
                text={
                  kegSearch.trim()
                    ? "Tidak ada kegiatan yang cocok."
                    : "Belum ada kegiatan. Klik Tambah Kegiatan untuk memulai."
                }
              />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua kegiatan"
                        checked={allSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds(selectableKegiatan.map((k) => k.id));
                          } else {
                            setSelectedIds([]);
                          }
                        }}
                      />
                    </th>
                    <th>#</th>
                    <th>Tahun</th>
                    <th>Nama Kegiatan Pelatihan</th>
                    <th>Metode</th>
                    <th>Lokasi</th>
                    <th>L</th>
                    <th>P</th>
                    <th>Laporan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredKegiatan.map((k, kIdx) => (
                    <tr key={k.id}>
                      <td>
                        <input
                          type="checkbox"
                          disabled={k.status_verifikasi === "TERVERIFIKASI"}
                          aria-label={`Pilih ${k.nama}`}
                          checked={selectedIds.includes(k.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, k.id] : prev.filter((x) => x !== k.id)
                            )
                          }
                        />
                      </td>
                      <td className="mono">{kIdx + 1}</td>
                      <td className="mono">{k.tahun}</td>
                      <td>
                        <CompactCell
                          text={k.nama}
                          bold
                          title="Detail Kegiatan"
                          details={[
                            { label: "Nama Kegiatan", value: k.nama },
                            {
                              label: "Kategori Peserta",
                              value:
                                k.kategori_peserta === "TENAGA_AHLI"
                                  ? "Tenaga Ahli"
                                  : k.kategori_peserta === "TENAGA_TERAMPIL"
                                    ? "Tenaga Terampil"
                                    : "Umum (Semua)",
                            },
                            { label: "Metode", value: k.metode, mono: true },
                            { label: "Lokasi", value: k.lokasi },
                            { label: "Mulai", value: k.tanggal_mulai.slice(0, 10), mono: true },
                            { label: "Selesai", value: k.tanggal_selesai.slice(0, 10), mono: true },
                          ]}
                        />
                      </td>
                      <td className="mono">{k.metode}</td>
                      <td><CompactCell text={k.lokasi} maxWidth="150px" title="Lokasi" /></td>
                      <td className="mono">{k.peserta_l}</td>
                      <td className="mono">{k.peserta_p}</td>
                      <td>
                        <div className="table-cell-row">
                          <StatusBadge status={k.status_verifikasi ?? "DRAFT"} />
                          {(k.laporan_catatan || k.laporan_file_id || k.alasan_tolak) && (
                            <DetailIconButton
                              title="Detail Laporan"
                              items={[
                                { label: "Catatan", value: k.laporan_catatan },
                                {
                                  label: "Berkas",
                                  value: k.laporan_file_id ? (k.laporan_file_nama ?? "Berkas Laporan") : null,
                                  href: k.laporan_file_id ? `/api/files/${k.laporan_file_id}` : undefined,
                                },
                                { label: "Alasan Tolak", value: k.alasan_tolak },
                              ]}
                            />
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDetail(k.id)}>
                            Peserta
                          </button>
                          {k.status_verifikasi !== "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditPelId(k.id);
                                setEditPelNama(k.nama);
                                setEditPelMetode(k.metode);
                                setEditPelKategori(
                                  k.kategori_peserta === "TENAGA_AHLI" || k.kategori_peserta === "TENAGA_TERAMPIL"
                                    ? k.kategori_peserta
                                    : "UMUM"
                                );
                                setEditPelLokasi(k.lokasi);
                                setEditPelMulai(k.tanggal_mulai.slice(0, 10));
                                setEditPelSelesai(k.tanggal_selesai.slice(0, 10));
                                setEditLapCatatan(k.laporan_catatan ?? "");
                                setEditLapFile(
                                  k.laporan_file_id
                                    ? { id: k.laporan_file_id, nama_asli: k.laporan_file_nama ?? "Berkas Laporan" }
                                    : null
                                );
                              }}
                            >
                              Ubah / Laporan
                            </button>
                          )}
                          {k.laporan_pelatihan_id && k.status_verifikasi !== "TERVERIFIKASI" && (
                            <>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => verifyLaporan(k.laporan_pelatihan_id!, "TERVERIFIKASI")}
                              >
                                Sahkan
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => verifyLaporan(k.laporan_pelatihan_id!, "DITOLAK")}
                              >
                                Tolak
                              </button>
                            </>
                          )}
                          {k.laporan_pelatihan_id && k.status_verifikasi === "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => verifyLaporan(k.laporan_pelatihan_id!, "BATAL_VERIFIKASI")}
                            >
                              Batal Verifikasi
                            </button>
                          )}
                          {k.status_verifikasi !== "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleSingleDelete(k.id, k.nama)}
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
      )}

      {tab === "perencanaan" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari tahun atau status..."
                  aria-label="Cari target perencanaan"
                  value={planSearch}
                  onChange={(e) => setPlanSearch(e.target.value)}
                />
              </div>
              <AppSelect
                compact
                style={{ width: "185px" }}
                aria-label="Filter status perencanaan"
                value={planStatusFilter}
                onChange={(e) => setPlanStatusFilter(e.target.value)}
              >
                <option value="">Semua Status</option>
                <option value="DRAFT">Menunggu Verifikasi</option>
                <option value="TERVERIFIKASI">Terverifikasi</option>
                <option value="DITOLAK">Ditolak</option>
              </AppSelect>
              {(planSearch || planStatusFilter) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setPlanSearch("");
                    setPlanStatusFilter("");
                  }}
                >
                  Reset
                </button>
              )}
            </div>
            <div className="filter-toolbar-actions">
              <a
                href={`/api/export?table=perencanaan_pelatihan&format=xlsx${tahunFilter ? `&tahun=${tahunFilter}` : ""}`}
                className="btn btn-secondary btn-sm"
              >
                XLSX
              </a>
              <a
                href={`/api/export?table=perencanaan_pelatihan&format=csv${tahunFilter ? `&tahun=${tahunFilter}` : ""}`}
                className="btn btn-secondary btn-sm"
              >
                CSV
              </a>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEditPlanId(null);
                  setPlanTahun(new Date().getFullYear());
                  setPlanTarget(100);
                  setPlanTautan("");
                  setPlanFile(null);
                  setPlanDirect(false);
                  setShowAddPlan(true);
                }}
              >
                <Plus size={14} strokeWidth={1.75} />
                <span>Tambah Data</span>
              </button>
            </div>
          </div>

          <div className="table-wrap">
            {perencanaan.length === 0 ? (
              <EmptyState text="Belum ada target tahunan. Klik Tambah Data untuk memulai." />
            ) : (
              <table className="table">
                <thead><tr><th>No</th><th>Target Pelaksanaan</th><th>Tahun</th><th>Dokumen</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>
                  {perencanaan
                    .filter((p) => {
                      if (planStatusFilter && p.status_verifikasi !== planStatusFilter) return false;
                      const q = planSearch.trim().toLowerCase();
                      if (!q) return true;
                      return String(p.tahun).includes(q) || p.status_verifikasi.toLowerCase().includes(q);
                    })
                    .map((p, pIdx) => (
                    <tr key={p.id}>
                      <td className="mono">{pIdx + 1}</td>
                      <td className="mono">{p.target}</td>
                      <td className="mono">{p.tahun}</td>
                      <td>
                        <div className="table-actions">
                          {p.file_id && (
                            <a href={`/api/files/${p.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                              Berkas
                            </a>
                          )}
                          {safeExternalHref(p.tautan_dokumen) && (
                            <a href={safeExternalHref(p.tautan_dokumen)!} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                              Tautan
                            </a>
                          )}
                          {!p.file_id && !safeExternalHref(p.tautan_dokumen) && (
                            <span style={{ color: "var(--ink-faint)", fontSize: "12px" }}>-</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="table-cell-row">
                          <StatusBadge status={p.status_verifikasi} />
                          {p.alasan_tolak && (
                            <DetailIconButton
                              title="Alasan Tolak"
                              items={[{ label: "Alasan", value: p.alasan_tolak }]}
                              ariaLabel="Lihat alasan tolak"
                            />
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="table-actions">
                          {p.status_verifikasi !== "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditPlanId(p.id);
                                setPlanTahun(p.tahun);
                                setPlanTarget(p.target);
                                setPlanTautan(p.tautan_dokumen ?? "");
                                setPlanFile(
                                  p.file_id ? { id: p.file_id, nama_asli: p.file_nama ?? "Dokumen Rencana" } : null
                                );
                                setPlanDirect(false);
                                setShowAddPlan(true);
                              }}
                            >
                              Ubah
                            </button>
                          )}
                          {p.status_verifikasi !== "TERVERIFIKASI" && (
                            <>
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => verifyPerencanaan(p.id, "TERVERIFIKASI")}>
                                Verifikasi
                              </button>
                              <button type="button" className="btn btn-danger btn-sm" onClick={() => verifyPerencanaan(p.id, "DITOLAK")}>
                                Tolak
                              </button>
                            </>
                          )}
                          {p.status_verifikasi === "TERVERIFIKASI" && (
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => verifyPerencanaan(p.id, "BATAL_VERIFIKASI")}>
                              Batal Verifikasi
                            </button>
                          )}
                          {p.status_verifikasi !== "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Hapus target tahun ${p.tahun}?`, {
                                  danger: true,
                                  confirmText: "Hapus",
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/perencanaan-pelatihan?id=${p.id}`, {
                                    method: "DELETE",
                                  });
                                  await load();
                                  await swalSuccess("Target perencanaan dihapus.");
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
      )}

      {tab === "rekap" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <AppSelect
                compact
                style={{ width: "155px" }}
                aria-label="Filter tahun rekap"
                value={tahunFilter}
                onChange={(e) => setTahunFilter(e.target.value)}
              >
                <option value="">Semua tahun</option>
                {tahunOptions.map((th) => (
                  <option key={th} value={th}>{th}</option>
                ))}
              </AppSelect>
            </div>
            <div className="filter-toolbar-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab("kegiatan")}>
                Laporan Pelatihan
              </button>
              <a
                href={`/api/export?table=rekap_pelatihan&format=xlsx${tahunFilter ? `&tahun=${tahunFilter}` : ""}`}
                className="btn btn-secondary btn-sm"
              >
                XLSX
              </a>
              <a
                href={`/api/export?table=rekap_pelatihan&format=csv${tahunFilter ? `&tahun=${tahunFilter}` : ""}`}
                className="btn btn-secondary btn-sm"
              >
                CSV
              </a>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                <Printer size={14} strokeWidth={1.75} />
                <span>Cetak</span>
              </button>
            </div>
          </div>

          <div className="table-wrap">
            {rekap.length === 0 ? (
              <EmptyState text="Belum ada data rekap." />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Target</th>
                    <th>Terpenuhi</th>
                    <th>Total TKK</th>
                    <th>Capaian</th>
                    <th>Tahun</th>
                  </tr>
                </thead>
                <tbody>
                  {rekap.map((r, rIdx) => (
                    <tr key={r.tahun}>
                      <td className="mono">{rIdx + 1}</td>
                      <td className="mono">{r.target ?? "Belum tersedia"}</td>
                      <td className="mono">{r.terpenuhi}</td>
                      <td className="mono">{r.total_tkk}</td>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {r.capaian_persen === null ? "Belum tersedia" : `${r.capaian_persen}%`}
                      </td>
                      <td className="mono">{r.tahun}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Modal Tambah Kegiatan */}
      <HeroModal
        isOpen={showAddPel}
        onOpenChange={setShowAddPel}
        title="Tambah Kegiatan"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (pelSelesai < pelMulai) {
              await swalError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
              return;
            }
              try {
                await apiFetch("/api/pelatihan", {
                  method: "POST",
                  body: {
                    tahun: pelTahun,
                    nama: pelNama,
                    metode: pelMetode,
                    kategori_peserta: pelKategori,
                    lokasi: pelLokasi,
                    tanggal_mulai: pelMulai,
                    tanggal_selesai: pelSelesai,
                  },
                });
                setPelTahun(2026);
                setPelNama("");
                setPelMetode("REGULER");
                setPelKategori("UMUM");
                setPelLokasi("");
                setShowAddPel(false);
                await load();
                await swalSuccess("Kegiatan tersimpan.");
              } catch (e2) {
                await swalError((e2 as Error).message);
              }
            }}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="pl-nm">Nama Kegiatan *</label>
              <input id="pl-nm" className="input" required value={pelNama} onChange={(e) => setPelNama(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="pl-thn">Tahun *</label>
              <YearSelect id="pl-thn" required value={pelTahun} onChangeYear={(y) => setPelTahun(Number(y))} />
            </div>
            <div>
              <label className="label" htmlFor="pl-mtd">Metode</label>
              <AppSelect id="pl-mtd" value={pelMetode} onChange={(e) => setPelMetode(e.target.value)}>
                {metodeList.length > 0 ? (
                  metodeList.map((m) => (
                    <option key={m.kode} value={m.kode}>{m.nama}</option>
                  ))
                ) : (
                  <>
                    <option value="REGULER">Reguler</option>
                    <option value="DISTANCE_LEARNING">Distance Learning</option>
                    <option value="HYBRID">Hybrid</option>
                    <option value="IBM">Infrastruktur Berbasis Masyarakat (IBM)</option>
                    <option value="LEMBAGA_PEMASYARAKATAN">Lembaga Pemasyarakatan</option>
                    <option value="MTU">Mobile Training Unit (MTU)</option>
                    <option value="ON_THE_JOB_TRAINING">On The Job Training</option>
                  </>
                )}
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="pl-kat">Kategori Publik</label>
              <AppSelect
                id="pl-kat"
                value={pelKategori}
                onChange={(e) => setPelKategori(e.target.value as "UMUM" | "TENAGA_AHLI" | "TENAGA_TERAMPIL")}
              >
                <option value="UMUM">Umum (Semua)</option>
                <option value="TENAGA_AHLI">Tenaga Ahli</option>
                <option value="TENAGA_TERAMPIL">Tenaga Terampil</option>
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="pl-lok">Lokasi *</label>
              <input id="pl-lok" className="input" required value={pelLokasi} onChange={(e) => setPelLokasi(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="pl-m">Mulai *</label>
              <input id="pl-m" type="date" className="input mono" required value={pelMulai} onChange={(e) => setPelMulai(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="pl-s">Selesai *</label>
              <input id="pl-s" type="date" className="input mono" required value={pelSelesai} onChange={(e) => setPelSelesai(e.target.value)} />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowAddPel(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan</button>
          </div>
        </form>
      </HeroModal>

      {/* Modal Ubah Kegiatan & Laporan */}
      <HeroModal
        isOpen={Boolean(editPelId)}
        onOpenChange={(open) => { if (!open) setEditPelId(null); }}
        title="Ubah Kegiatan &amp; Laporan"
        size="md"
      >
        {editPelId && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (editPelSelesai < editPelMulai) {
                await swalError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
                return;
              }
              try {
                await apiFetch(`/api/pelatihan/${editPelId}`, {
                  method: "PATCH",
                  body: {
                    nama: editPelNama,
                    metode: editPelMetode,
                    kategori_peserta: editPelKategori,
                    lokasi: editPelLokasi,
                    tanggal_mulai: editPelMulai,
                    tanggal_selesai: editPelSelesai,
                    laporan_catatan: editLapCatatan.trim() || null,
                    laporan_file_id: editLapFile ? editLapFile.id : null,
                  },
                });
                setEditPelId(null);
                setEditLapFile(null);
                await load();
                await swalSuccess("Kegiatan diperbarui.");
              } catch (e2) {
                await swalError((e2 as Error).message);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div className="grid-2">
              <div>
                <label className="label" htmlFor="ep-nm">Nama Kegiatan *</label>
                <input id="ep-nm" className="input" required value={editPelNama} onChange={(e) => setEditPelNama(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="ep-mtd">Metode</label>
                <AppSelect id="ep-mtd" value={editPelMetode} onChange={(e) => setEditPelMetode(e.target.value)}>
                  {metodeList.length > 0 ? (
                    metodeList.map((m) => (
                      <option key={m.kode} value={m.kode}>{m.nama}</option>
                    ))
                  ) : (
                    <>
                      <option value="REGULER">Reguler</option>
                      <option value="DISTANCE_LEARNING">Distance Learning</option>
                      <option value="HYBRID">Hybrid</option>
                      <option value="IBM">Infrastruktur Berbasis Masyarakat (IBM)</option>
                      <option value="LEMBAGA_PEMASYARAKATAN">Lembaga Pemasyarakatan</option>
                      <option value="MTU">Mobile Training Unit (MTU)</option>
                      <option value="ON_THE_JOB_TRAINING">On The Job Training</option>
                    </>
                  )}
                </AppSelect>
              </div>
              <div>
                <label className="label" htmlFor="ep-kat">Kategori Publik</label>
                <AppSelect
                  id="ep-kat"
                  value={editPelKategori}
                  onChange={(e) => setEditPelKategori(e.target.value as "UMUM" | "TENAGA_AHLI" | "TENAGA_TERAMPIL")}
                >
                  <option value="UMUM">Umum (Semua)</option>
                  <option value="TENAGA_AHLI">Tenaga Ahli</option>
                  <option value="TENAGA_TERAMPIL">Tenaga Terampil</option>
                </AppSelect>
              </div>
              <div>
                <label className="label" htmlFor="ep-lok">Lokasi *</label>
                <input id="ep-lok" className="input" required value={editPelLokasi} onChange={(e) => setEditPelLokasi(e.target.value)} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div>
                  <label className="label" htmlFor="ep-m">Mulai *</label>
                  <input id="ep-m" type="date" className="input mono" required value={editPelMulai} onChange={(e) => setEditPelMulai(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ep-s">Selesai *</label>
                  <input id="ep-s" type="date" className="input mono" required value={editPelSelesai} onChange={(e) => setEditPelSelesai(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="grid-2" style={{ alignItems: "start" }}>
              <div>
                <label className="label" htmlFor="ep-cat">Catatan Laporan</label>
                <textarea id="ep-cat" className="textarea" placeholder="Ringkasan hasil kegiatan" value={editLapCatatan} onChange={(e) => setEditLapCatatan(e.target.value)} />
              </div>
              <div>
                <FileUploadInput
                  label="Berkas Laporan"
                  uploadedFile={editLapFile}
                  onUploaded={setEditLapFile}
                  onUploadFn={uploadFile}
                />
                {editLapFile && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ marginTop: "6px" }}
                    onClick={() => setEditLapFile(null)}
                  >
                    Hapus Berkas
                  </button>
                )}
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditPelId(null)}>Batal</button>
              <button type="submit" className="btn btn-primary">Simpan</button>
            </div>
          </form>
        )}
      </HeroModal>

      {/* Modal Daftar Peserta Kegiatan */}
      <HeroModal
        isOpen={Boolean(detailPel)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailPel(null);
            setEditPesId(null);
            setPesNama("");
            setPesJk("L");
            setPesNik("");
          }
        }}
        title={detailPel ? `Peserta: ${detailPel.pelatihan.nama}` : "Daftar Peserta"}
        size="lg"
      >
        {detailPel && (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {detailPel.pelatihan.status_verifikasi !== "TERVERIFIKASI" && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch(`/api/pelatihan/${detailPel.pelatihan.id}/peserta`, {
                      method: "POST",
                      body: { nama: pesNama, jenis_kelamin: pesJk, nik: pesNik },
                    });
                    setPesNama("");
                    setPesNik("");
                    await openDetail(detailPel.pelatihan.id);
                    await load();
                    await swalSuccess("Peserta tersimpan.");
                  } catch (e2) {
                    await swalError((e2 as Error).message);
                  }
                }}
                style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "flex-end", paddingBottom: "12px", borderBottom: "1px solid var(--border)" }}
              >
                <div style={{ flex: 1, minWidth: "180px" }}>
                  <label className="label" htmlFor="pes-nm">Nama Peserta *</label>
                  <input id="pes-nm" className="input" required value={pesNama} onChange={(e) => setPesNama(e.target.value)} />
                </div>
                <div style={{ width: "140px" }}>
                  <label className="label" htmlFor="pes-jk">Jenis Kelamin</label>
                  <AppSelect id="pes-jk" value={pesJk} onChange={(e) => setPesJk(e.target.value as "L" | "P")}>
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </AppSelect>
                </div>
                <div style={{ width: "190px" }}>
                  <label className="label" htmlFor="pes-nik">NIK *</label>
                  <input id="pes-nik" className="input mono" placeholder="16 digit" required minLength={16} value={pesNik} onChange={(e) => setPesNik(e.target.value)} />
                </div>
                <button type="submit" className="btn btn-primary btn-sm">Tambah</button>
              </form>
            )}

            <div className="table-wrap">
              {detailPel.peserta.length === 0 ? (
                <EmptyState text="Belum ada peserta pada kegiatan ini." />
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Nama</th>
                      <th>L/P</th>
                      <th>NIK</th>
                      {detailPel.pelatihan.status_verifikasi !== "TERVERIFIKASI" && <th>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {detailPel.peserta.map((p) => (
                      <tr key={p.id}>
                        <td>
                          {editPesId === p.id ? (
                            <input
                              className="input"
                              required
                              aria-label="Ubah nama peserta"
                              value={editPesNama}
                              onChange={(e) => setEditPesNama(e.target.value)}
                            />
                          ) : (
                            p.nama
                          )}
                        </td>
                        <td className="mono">
                          {editPesId === p.id ? (
                            <AppSelect
                              aria-label="Ubah jenis kelamin peserta"
                              style={{ width: "110px" }}
                              value={editPesJk}
                              onChange={(e) => setEditPesJk(e.target.value as "L" | "P")}
                            >
                              <option value="L">L</option>
                              <option value="P">P</option>
                            </AppSelect>
                          ) : (
                            p.jenis_kelamin
                          )}
                        </td>
                        <td className="mono">
                          {editPesId === p.id ? (
                            <input
                              className="input mono"
                              style={{ minWidth: "145px" }}
                              minLength={16}
                              maxLength={16}
                              placeholder="NIK baru (opsional)"
                              aria-label="Ubah NIK peserta"
                              value={editPesNik}
                              onChange={(e) => setEditPesNik(e.target.value)}
                            />
                          ) : (
                            p.nik_masked
                          )}
                        </td>
                        {detailPel.pelatihan.status_verifikasi !== "TERVERIFIKASI" && (
                          <td>
                            <div className="table-actions">
                              {editPesId === p.id ? (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={async () => {
                                      try {
                                        await apiFetch(`/api/pelatihan/${detailPel.pelatihan.id}/peserta`, {
                                          method: "PATCH",
                                          body: {
                                            peserta_id: p.id,
                                            nama: editPesNama,
                                            jenis_kelamin: editPesJk,
                                            ...(editPesNik.trim() ? { nik: editPesNik.trim() } : {}),
                                          },
                                        });
                                        setEditPesId(null);
                                        setEditPesNik("");
                                        await openDetail(detailPel.pelatihan.id);
                                        await load();
                                        await swalSuccess("Data peserta diperbarui.");
                                      } catch (e2) {
                                        await swalError((e2 as Error).message);
                                      }
                                    }}
                                  >
                                    Simpan
                                  </button>
                                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditPesId(null)}>
                                    Batal
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      setEditPesId(p.id);
                                      setEditPesNama(p.nama);
                                      setEditPesJk(p.jenis_kelamin === "P" ? "P" : "L");
                                      setEditPesNik("");
                                    }}
                                  >
                                    Ubah
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    onClick={async () => {
                                      const ok = await swalConfirm(`Hapus peserta "${p.nama}"?`, {
                                        danger: true,
                                        confirmText: "Hapus",
                                      });
                                      if (!ok) return;
                                      try {
                                        await apiFetch(
                                          `/api/pelatihan/${detailPel.pelatihan.id}/peserta?peserta_id=${p.id}`,
                                          { method: "DELETE" }
                                        );
                                        await openDetail(detailPel.pelatihan.id);
                                        await load();
                                        await swalSuccess("Peserta dihapus.");
                                      } catch (e2) {
                                        await swalError((e2 as Error).message);
                                      }
                                    }}
                                  >
                                    Hapus
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </HeroModal>

      {/* Modal Tambah / Ubah Target Perencanaan */}
      <HeroModal
        isOpen={showAddPlan}
        onOpenChange={(open) => {
          setShowAddPlan(open);
          if (!open) setEditPlanId(null);
        }}
        title={editPlanId ? "Ubah Target TKK" : "Tambah Target TKK"}
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              if (editPlanId) {
                await apiFetch("/api/perencanaan-pelatihan", {
                  method: "PATCH",
                  body: {
                    id: editPlanId,
                    target: planTarget,
                    tautan_dokumen: planTautan.trim() || null,
                    file_id: planFile?.id ?? null,
                  },
                });
              } else {
                await apiFetch("/api/perencanaan-pelatihan", {
                  method: "POST",
                  body: {
                    tahun: planTahun,
                    target: planTarget,
                    tautan_dokumen: planTautan.trim() || null,
                    file_id: planFile?.id ?? null,
                    verifikasi_langsung: planDirect,
                  },
                });
              }
              setEditPlanId(null);
              setPlanTahun(2026);
              setPlanTarget(100);
              setPlanDirect(true);
              setPlanTautan("");
              setPlanFile(null);
              setShowAddPlan(false);
              await load();
              await swalSuccess(
                editPlanId
                  ? "Target perencanaan diperbarui."
                  : planDirect
                    ? "Target disimpan dan diverifikasi."
                    : "Draf target disimpan."
              );
            } catch (e2) {
              await swalError((e2 as Error).message);
            }
          }}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="pp-thn">Tahun Anggaran *</label>
              <YearSelect
                id="pp-thn"
                required
                disabled={Boolean(editPlanId)}
                value={planTahun}
                onChangeYear={(y) => setPlanTahun(Number(y))}
              />
            </div>
            <div>
              <label className="label" htmlFor="pp-tgt">Jumlah Target Pelaksanaan Pelatihan dan/atau Sertifikasi *</label>
              <input id="pp-tgt" type="number" min={0} className="input mono" required value={planTarget} onChange={(e) => setPlanTarget(Number(e.target.value))} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="pp-url">Tautan Dokumen</label>
            <input id="pp-url" className="input" placeholder="https://..." value={planTautan} onChange={(e) => setPlanTautan(e.target.value)} />
          </div>
          <div>
            <FileUploadInput
              label="Dokumen Rencana"
              uploadedFile={planFile}
              onUploaded={setPlanFile}
              onUploadFn={uploadFile}
            />
            {planFile && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ marginTop: "6px" }}
                onClick={() => setPlanFile(null)}
              >
                Hapus Berkas
              </button>
            )}
          </div>
          {!editPlanId && (
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px" }}>
              <input type="checkbox" checked={planDirect} onChange={(e) => setPlanDirect(e.target.checked)} />
              <span>Langsung verifikasi</span>
            </label>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowAddPlan(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan</button>
          </div>
        </form>
      </HeroModal>
    </>
  );
}
