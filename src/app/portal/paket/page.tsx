"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FolderKanban, Plus, Search } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { HeroModal } from "@/components/HeroModal";
import { CompactCell, DetailIconButton } from "@/components/TableDetail";
import { EmptyState, StatCard, StatusBadge } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";
import { swalConfirm, swalError, swalSuccess } from "@/lib/swal";

interface PaketRow {
  id: string;
  tahun: number;
  nomor_kontrak: string;
  nama: string;
  skpd: string;
  nilai_kontrak: string;
  progres_fisik: string | number;
  progres_keuangan: string | number;
  status: string;
  status_verifikasi: string;
  alasan_tolak: string | null;
  sumber_dana_nama: string;
  jenis_kontrak_nama: string;
  mulai: string;
  selesai: string;
}

export default function PortalPaketPage() {
  const [data, setData] = useState<{
    kartu: { total_paket: number; total_nilai_kontrak: string };
    items: PaketRow[];
  } | null>(null);
  const [sumberList, setSumberList] = useState<Array<{ id: string; nama: string }>>([]);
  const [jenisList, setJenisList] = useState<Array<{ id: string; nama: string }>>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [tahun, setTahun] = useState(2026);
  const [nama, setNama] = useState("");
  const [nomorKontrak, setNomorKontrak] = useState("");
  const [skpd, setSkpd] = useState("DPRKP Kab. Pamekasan");
  const [nilai, setNilai] = useState(150000000);
  const [fisik, setFisik] = useState("0");
  const [keu, setKeu] = useState("0");
  const [mulai, setMulai] = useState("2026-03-01");
  const [selesai, setSelesai] = useState("2026-09-01");
  const [sumberId, setSumberId] = useState("");
  const [jenisId, setJenisId] = useState("");
  const [karakteristik, setKarakteristik] = useState<"TAHUN_TUNGGAL" | "TAHUN_JAMAK">("TAHUN_TUNGGAL");

  async function load() {
    try {
      const [pk, refs] = await Promise.all([
        apiFetch<typeof data>("/api/paket?page=1&pageSize=500", { includePetugas: false }),
        apiFetch<{
          sumber_dana: Array<{ id: string; nama: string }>;
          jenis_kontrak: Array<{ id: string; nama: string }>;
        }>("/api/referensi", { includePetugas: false }),
      ]);
      setData(pk);
      setSumberList(refs.sumber_dana);
      setJenisList(refs.jenis_kontrak);
      if (refs.sumber_dana[0] && !sumberId) setSumberId(refs.sumber_dana[0].id);
      if (refs.jenis_kontrak[0] && !jenisId) setJenisId(refs.jenis_kontrak[0].id);
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    const q = search.trim().toLowerCase();
    return items.filter((p) => {
      const st = p.status_verifikasi ?? "TERVERIFIKASI";
      if (statusFilter && st !== statusFilter) return false;
      if (q) {
        return (
          p.nama.toLowerCase().includes(q) ||
          p.nomor_kontrak.toLowerCase().includes(q) ||
          p.skpd.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, search, statusFilter]);

  function openCreate() {
    setEditId(null);
    setTahun(2026);
    setNama("");
    setNomorKontrak("");
    setSkpd("DPRKP Kab. Pamekasan");
    setNilai(150000000);
    setFisik("0");
    setKeu("0");
    setMulai("2026-03-01");
    setSelesai("2026-09-01");
    setSumberId(sumberList[0]?.id ?? "");
    setJenisId(jenisList[0]?.id ?? "");
    setKarakteristik("TAHUN_TUNGGAL");
    setShowModal(true);
  }

  function openEdit(p: PaketRow) {
    setEditId(p.id);
    setNama(p.nama);
    setSkpd(p.skpd);
    setNilai(Number(p.nilai_kontrak));
    setFisik(String(p.progres_fisik ?? 0));
    setKeu(String(p.progres_keuangan ?? 0));
    setShowModal(true);
  }

  async function submitPaket(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!editId && selesai < mulai) {
      await swalError("Tanggal selesai harus >= tanggal mulai");
      return;
    }
    setBusy(true);
    try {
      if (editId) {
        await apiFetch(`/api/paket/${editId}`, {
          method: "PATCH",
          includePetugas: false,
          body: {
            nama,
            skpd,
            nilai_kontrak: Number(nilai),
            progres_fisik: Number(fisik || 0),
            progres_keuangan: Number(keu || 0),
          },
        });
      } else {
        await apiFetch("/api/paket", {
          method: "POST",
          includePetugas: false,
          body: {
            tahun: Number(tahun),
            nama,
            nomor_kontrak: nomorKontrak,
            skpd,
            nilai_kontrak: Number(nilai),
            progres_fisik: Number(fisik || 0),
            progres_keuangan: Number(keu || 0),
            mulai,
            selesai,
            sumber_dana_id: sumberId,
            jenis_kontrak_id: jenisId,
            karakteristik,
          },
        });
      }
      const wasEdit = Boolean(editId);
      setShowModal(false);
      setEditId(null);
      await load();
      await swalSuccess(
        wasEdit
          ? "Paket pekerjaan diperbarui dan menunggu verifikasi."
          : "Paket pekerjaan dikirim dan menunggu verifikasi."
      );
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
          <StatCard label="Total Paket" value={data.kartu.total_paket} />
          <StatCard label="Nilai Kontrak" value={`Rp ${Number(data.kartu.total_nilai_kontrak).toLocaleString("id-ID")}`} />
        </div>
      )}

      <div className="filter-toolbar">
        <div className="filter-toolbar-controls">
          <div className="filter-search-wrap">
            <Search size={14} strokeWidth={1.75} className="filter-search-icon" />
            <input
              type="search"
              className="input"
              aria-label="Cari paket atau nomor kontrak"
              placeholder="Cari"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <AppSelect
            compact
            style={{ width: "190px" }}
            aria-label="Filter status verifikasi paket"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Semua status</option>
            <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
            <option value="TERVERIFIKASI">Terverifikasi</option>
            <option value="DITOLAK">Ditolak</option>
          </AppSelect>
        </div>
        <div className="filter-toolbar-actions">
          <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
            {filteredItems.length} paket
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
            <Plus size={15} strokeWidth={1.75} />
            <span>Tambah Paket</span>
          </button>
        </div>
      </div>

      <div className="table-wrap">
        {filteredItems.length === 0 ? (
          <EmptyState
            text={
              search.trim() || statusFilter
                ? "Tidak ada paket yang cocok."
                : "Belum ada paket pekerjaan. Klik Tambah Paket untuk memulai."
            }
          />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Tahun</th>
                <th>Paket</th>
                <th>SKPD</th>
                <th>Nilai Kontrak</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((p) => (
                <tr key={p.id}>
                  <td className="mono">{p.tahun}</td>
                  <td>
                    <CompactCell
                      text={p.nama}
                      bold
                      title="Detail Paket"
                      details={[
                        { label: "Nama Paket", value: p.nama },
                        { label: "No. Kontrak", value: p.nomor_kontrak, mono: true },
                        { label: "Sumber Dana", value: p.sumber_dana_nama },
                        { label: "Jenis Kontrak", value: p.jenis_kontrak_nama },
                        { label: "Progres", value: `Fisik ${p.progres_fisik}% · Keuangan ${p.progres_keuangan}%`, mono: true },
                      ]}
                    />
                  </td>
                  <td><CompactCell text={p.skpd} maxWidth="160px" title="SKPD" /></td>
                  <td className="mono">Rp {Number(p.nilai_kontrak).toLocaleString("id-ID")}</td>
                  <td>
                    <div className="table-cell-row">
                      <StatusBadge status={p.status_verifikasi ?? "TERVERIFIKASI"} />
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
                          onClick={() => openEdit(p)}
                        >
                          Ubah
                        </button>
                      )}
                      {p.status_verifikasi !== "TERVERIFIKASI" && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={async () => {
                            const ok = await swalConfirm(`Hapus paket "${p.nama}"?`, {
                              danger: true,
                              confirmText: "Hapus",
                            });
                            if (!ok) return;
                            try {
                              await apiFetch(`/api/paket/${p.id}`, { method: "DELETE", includePetugas: false });
                              await load();
                              await swalSuccess("Paket dihapus.");
                            } catch (err) {
                              await swalError((err as Error).message);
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

      <HeroModal
        isOpen={showModal}
        onOpenChange={setShowModal}
        title={editId ? "Ubah Paket Pekerjaan" : "Tambah Paket Pekerjaan"}
        icon={<FolderKanban size={18} strokeWidth={1.75} />}
        size="lg"
        maxWidth="720px"
      >
        <form onSubmit={submitPaket} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="grid-2">
            {!editId && (
              <>
                <div>
                  <label className="label" htmlFor="ppk-th">Tahun *</label>
                  <input id="ppk-th" type="number" className="input mono" required value={tahun} onChange={(e) => setTahun(Number(e.target.value))} />
                </div>
                <div>
                  <label className="label" htmlFor="ppk-no">No. Kontrak *</label>
                  <input id="ppk-no" className="input mono" required value={nomorKontrak} onChange={(e) => setNomorKontrak(e.target.value)} />
                </div>
              </>
            )}
            <div>
              <label className="label" htmlFor="ppk-nm">Nama Paket *</label>
              <input id="ppk-nm" className="input" required value={nama} onChange={(e) => setNama(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ppk-skpd">SKPD *</label>
              <input id="ppk-skpd" className="input" required value={skpd} onChange={(e) => setSkpd(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ppk-nil">Nilai Kontrak (Rp) *</label>
              <input id="ppk-nil" type="number" min={0} className="input mono" required value={nilai} onChange={(e) => setNilai(Number(e.target.value))} />
            </div>
            <div>
              <label className="label" htmlFor="ppk-fs">Progres Fisik (%)</label>
              <input id="ppk-fs" type="number" min={0} max={100} className="input mono" value={fisik} onChange={(e) => setFisik(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ppk-ke">Progres Keuangan (%)</label>
              <input id="ppk-ke" type="number" min={0} max={100} className="input mono" value={keu} onChange={(e) => setKeu(e.target.value)} />
            </div>
            {!editId && (
              <>
                <div>
                  <label className="label" htmlFor="ppk-ml">Tanggal Mulai *</label>
                  <input id="ppk-ml" type="date" className="input mono" required value={mulai} onChange={(e) => setMulai(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ppk-sl">Tanggal Selesai *</label>
                  <input id="ppk-sl" type="date" className="input mono" required value={selesai} onChange={(e) => setSelesai(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ppk-sd">Sumber Dana *</label>
                  <AppSelect id="ppk-sd" required value={sumberId} onChange={(e) => setSumberId(e.target.value)}>
                    {sumberList.map((s) => (
                      <option key={s.id} value={s.id}>{s.nama}</option>
                    ))}
                  </AppSelect>
                </div>
                <div>
                  <label className="label" htmlFor="ppk-jk">Jenis Kontrak *</label>
                  <AppSelect id="ppk-jk" required value={jenisId} onChange={(e) => setJenisId(e.target.value)}>
                    {jenisList.map((j) => (
                      <option key={j.id} value={j.id}>{j.nama}</option>
                    ))}
                  </AppSelect>
                </div>
                <div>
                  <label className="label" htmlFor="ppk-kr">Karakteristik</label>
                  <AppSelect id="ppk-kr" value={karakteristik} onChange={(e) => setKarakteristik(e.target.value as "TAHUN_TUNGGAL" | "TAHUN_JAMAK")}>
                    <option value="TAHUN_TUNGGAL">Tahun Tunggal</option>
                    <option value="TAHUN_JAMAK">Tahun Jamak</option>
                  </AppSelect>
                </div>
              </>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </HeroModal>
    </div>
  );
}
