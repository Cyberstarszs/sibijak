"use client";

import React, { useMemo, useEffect, useState } from "react";
import { Award, Plus, Search, Users } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { HeroModal } from "@/components/HeroModal";
import { CompactCell, DetailIconButton } from "@/components/TableDetail";
import { EmptyState, FileUploadInput, StatusBadge } from "@/components/ui";
import { apiFetch, uploadFile } from "@/lib/api-client";
import { swalConfirm, swalError, swalSuccess } from "@/lib/swal";

interface SertifikatRow {
  id: string;
  sdm_id: string;
  jenis_sertifikat: string;
  nomor_sertifikat: string;
  klasifikasi: string;
  subklasifikasi: string | null;
  jenjang: string | null;
  penerbit: string | null;
  tanggal_terbit: string | null;
  tanggal_berlaku: string | null;
  file_id: string | null;
  file_nama: string | null;
  status_verifikasi: string;
  alasan_tolak: string | null;
}

interface SdmRow {
  id: string;
  nama: string;
  nik_masked: string | null;
  jenis_kelamin: string;
  jabatan_kerja: string;
  pendidikan: string | null;
  telepon: string | null;
  status_verifikasi: string;
  alasan_tolak: string | null;
  sertifikat: SertifikatRow[];
}

export default function PortalSdmPage() {
  const [items, setItems] = useState<SdmRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [showSdmModal, setShowSdmModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [nik, setNik] = useState("");
  const [jk, setJk] = useState<"L" | "P">("L");
  const [jabatan, setJabatan] = useState("");
  const [pendidikan, setPendidikan] = useState("");
  const [telepon, setTelepon] = useState("");

  const [selectedSdmId, setSelectedSdmId] = useState<string | null>(null);
  const [jenisCert, setJenisCert] = useState<"SKK" | "SKA" | "SKT" | "LAINNYA">("SKK");
  const [nomorCert, setNomorCert] = useState("");
  const [klasifikasiCert, setKlasifikasiCert] = useState("");
  const [subklasCert, setSubklasCert] = useState("");
  const [jenjangCert, setJenjangCert] = useState("");
  const [penerbitCert, setPenerbitCert] = useState("LPJK");
  const [tglTerbit, setTglTerbit] = useState("");
  const [tglBerlaku, setTglBerlaku] = useState("");
  const [certFile, setCertFile] = useState<{ id: string; nama_asli: string } | null>(null);

  async function load() {
    try {
      const res = await apiFetch<{ items: SdmRow[] }>("/api/sdm", { includePetugas: false });
      setItems(res.items);
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((s) => {
      if (statusFilter && s.status_verifikasi !== statusFilter) return false;
      if (q) {
        return (
          s.nama.toLowerCase().includes(q) ||
          s.jabatan_kerja.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, search, statusFilter]);

  function openCreateSdm() {
    setEditId(null);
    setNama("");
    setNik("");
    setJk("L");
    setJabatan("");
    setPendidikan("");
    setTelepon("");
    setShowSdmModal(true);
  }

  function openEditSdm(s: SdmRow) {
    setEditId(s.id);
    setNama(s.nama);
    setNik("");
    setJk(s.jenis_kelamin === "P" ? "P" : "L");
    setJabatan(s.jabatan_kerja);
    setPendidikan(s.pendidikan ?? "");
    setTelepon(s.telepon ?? "");
    setShowSdmModal(true);
  }

  async function saveSdm(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (editId) {
        await apiFetch(`/api/sdm/${editId}`, {
          method: "PATCH",
          includePetugas: false,
          body: {
            nama,
            jenis_kelamin: jk,
            jabatan_kerja: jabatan,
            pendidikan: pendidikan.trim() || null,
            telepon: telepon.trim() || null,
          },
        });
      } else {
        await apiFetch("/api/sdm", {
          method: "POST",
          includePetugas: false,
          body: {
            nama,
            nik: nik.trim() || null,
            jenis_kelamin: jk,
            jabatan_kerja: jabatan,
            pendidikan: pendidikan.trim() || null,
            telepon: telepon.trim() || null,
          },
        });
      }
      const wasEdit = Boolean(editId);
      setShowSdmModal(false);
      setEditId(null);
      await load();
      await swalSuccess(
        wasEdit
          ? "Data SDM diperbarui dan menunggu verifikasi ulang."
          : "SDM ditambahkan dan menunggu verifikasi."
      );
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveCert(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSdmId || busy) return;
    setBusy(true);
    try {
      await apiFetch("/api/sdm/sertifikat", {
        method: "POST",
        includePetugas: false,
        body: {
          sdm_id: selectedSdmId,
          jenis_sertifikat: jenisCert,
          nomor_sertifikat: nomorCert,
          klasifikasi: klasifikasiCert,
          subklasifikasi: subklasCert.trim() || null,
          jenjang: jenjangCert.trim() || null,
          penerbit: penerbitCert.trim() || null,
          tanggal_terbit: tglTerbit || null,
          tanggal_berlaku: tglBerlaku || null,
          file_id: certFile?.id ?? null,
        },
      });
      setNomorCert("");
      setKlasifikasiCert("");
      setSubklasCert("");
      setJenjangCert("");
      setTglTerbit("");
      setTglBerlaku("");
      setCertFile(null);
      await load();
      await swalSuccess("Sertifikat ditambahkan dan menunggu verifikasi.");
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const selectedSdm = selectedSdmId ? items.find((s) => s.id === selectedSdmId) ?? null : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className="filter-toolbar">
        <div className="filter-toolbar-controls">
          <div className="filter-search-wrap">
            <Search size={14} strokeWidth={1.75} className="filter-search-icon" />
            <input
              type="search"
              className="input"
              aria-label="Cari nama atau jabatan SDM"
              placeholder="Cari"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <AppSelect
            compact
            style={{ width: "190px" }}
            aria-label="Filter status verifikasi SDM"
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
            {filteredItems.length} personil
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateSdm}>
            <Plus size={15} strokeWidth={1.75} />
            <span>Tambah SDM</span>
          </button>
        </div>
      </div>

      <div className="table-wrap">
        {filteredItems.length === 0 ? (
          <EmptyState
            text={
              search.trim() || statusFilter
                ? "Tidak ada SDM yang cocok."
                : "Belum ada data SDM. Klik Tambah SDM untuk memulai."
            }
          />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>L/P</th>
                <th>Jabatan</th>
                <th>Sertifikat</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((s) => (
                <tr key={s.id}>
                  <td>
                    <CompactCell
                      text={s.nama}
                      bold
                      title="Detail SDM"
                      details={[
                        { label: "Nama", value: s.nama },
                        { label: "NIK", value: s.nik_masked, mono: true },
                        { label: "Jabatan", value: s.jabatan_kerja },
                        { label: "Pendidikan", value: s.pendidikan },
                        { label: "Telepon", value: s.telepon, mono: true },
                      ]}
                    />
                  </td>
                  <td className="mono">{s.jenis_kelamin}</td>
                  <td><CompactCell text={s.jabatan_kerja} maxWidth="170px" title="Jabatan" /></td>
                  <td className="mono">{s.sertifikat.length} sertifikat</td>
                  <td>
                    <div className="table-cell-row">
                      <StatusBadge status={s.status_verifikasi} />
                      {s.alasan_tolak && (
                        <DetailIconButton
                          title="Alasan Tolak"
                          items={[{ label: "Alasan", value: s.alasan_tolak }]}
                          ariaLabel="Lihat alasan tolak"
                        />
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setSelectedSdmId(s.id)}
                      >
                        Sertifikat
                      </button>
                      {s.status_verifikasi !== "TERVERIFIKASI" && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openEditSdm(s)}
                        >
                          Ubah
                        </button>
                      )}
                      {s.status_verifikasi !== "TERVERIFIKASI" && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={async () => {
                            const ok = await swalConfirm(`Hapus SDM "${s.nama}" beserta sertifikatnya?`, {
                              danger: true,
                              confirmText: "Hapus",
                            });
                            if (!ok) return;
                            try {
                              await apiFetch(`/api/sdm/${s.id}`, { method: "DELETE", includePetugas: false });
                              if (selectedSdmId === s.id) setSelectedSdmId(null);
                              await load();
                              await swalSuccess("Data SDM dihapus.");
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
        isOpen={showSdmModal}
        onOpenChange={setShowSdmModal}
        title={editId ? "Ubah Data SDM" : "Tambah SDM"}
        icon={<Users size={18} strokeWidth={1.75} />}
        size="lg"
        maxWidth="640px"
      >
        <form onSubmit={saveSdm} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="sdm-nm">Nama Lengkap *</label>
              <input id="sdm-nm" className="input" required value={nama} onChange={(e) => setNama(e.target.value)} />
            </div>
            {!editId && (
              <div>
                <label className="label" htmlFor="sdm-nik">NIK</label>
                <input id="sdm-nik" className="input mono" placeholder="NIK" minLength={16} maxLength={20} value={nik} onChange={(e) => setNik(e.target.value)} />
              </div>
            )}
            <div>
              <label className="label" htmlFor="sdm-jk">Jenis Kelamin</label>
              <AppSelect id="sdm-jk" value={jk} onChange={(e) => setJk(e.target.value as "L" | "P")}>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="sdm-jb">Jabatan / Keahlian *</label>
              <input id="sdm-jb" className="input" placeholder="Jabatan" required value={jabatan} onChange={(e) => setJabatan(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="sdm-pd">Pendidikan</label>
              <input id="sdm-pd" className="input" placeholder="Pendidikan" value={pendidikan} onChange={(e) => setPendidikan(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="sdm-tl">Telepon</label>
              <input id="sdm-tl" className="input mono" placeholder="08..." value={telepon} onChange={(e) => setTelepon(e.target.value)} />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowSdmModal(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </HeroModal>

      <HeroModal
        isOpen={Boolean(selectedSdm)}
        onOpenChange={(open) => {
          if (!open) setSelectedSdmId(null);
        }}
        title={selectedSdm ? `Sertifikat: ${selectedSdm.nama}` : "Sertifikat"}
        icon={<Award size={18} strokeWidth={1.75} />}
        size="lg"
        maxWidth="820px"
      >
        {selectedSdm && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <form onSubmit={saveCert} style={{ display: "flex", flexDirection: "column", gap: "12px", paddingBottom: "14px", borderBottom: "1px solid var(--border)" }}>
              <div className="grid-3">
                <div>
                  <label className="label" htmlFor="ct-jns">Jenis</label>
                  <AppSelect id="ct-jns" value={jenisCert} onChange={(e) => setJenisCert(e.target.value as typeof jenisCert)}>
                    <option value="SKK">SKK</option>
                    <option value="SKA">SKA</option>
                    <option value="SKT">SKT</option>
                    <option value="LAINNYA">Lainnya</option>
                  </AppSelect>
                </div>
                <div>
                  <label className="label" htmlFor="ct-no">Nomor Sertifikat *</label>
                  <input id="ct-no" className="input mono" required value={nomorCert} onChange={(e) => setNomorCert(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ct-kls">Klasifikasi *</label>
                  <input id="ct-kls" className="input" placeholder="Klasifikasi" required value={klasifikasiCert} onChange={(e) => setKlasifikasiCert(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ct-sub">Subklasifikasi</label>
                  <input id="ct-sub" className="input" value={subklasCert} onChange={(e) => setSubklasCert(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ct-jen">Jenjang</label>
                  <input id="ct-jen" className="input" placeholder="Jenjang" value={jenjangCert} onChange={(e) => setJenjangCert(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ct-pen">Penerbit</label>
                  <input id="ct-pen" className="input" value={penerbitCert} onChange={(e) => setPenerbitCert(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ct-tt">Tanggal Terbit</label>
                  <input id="ct-tt" type="date" className="input mono" value={tglTerbit} onChange={(e) => setTglTerbit(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ct-tb">Berlaku Sampai</label>
                  <input id="ct-tb" type="date" className="input mono" value={tglBerlaku} onChange={(e) => setTglBerlaku(e.target.value)} />
                </div>
                <FileUploadInput
                  label="Berkas Sertifikat"
                  uploadedFile={certFile}
                  onUploaded={setCertFile}
                  onUploadFn={uploadFile}
                />
              </div>
              <div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                  {busy ? "Menyimpan..." : "Tambah Sertifikat"}
                </button>
              </div>
            </form>

            <div className="table-wrap">
              {selectedSdm.sertifikat.length === 0 ? (
                <EmptyState text="Belum ada sertifikat. Tambahkan lewat formulir di atas." />
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Jenis</th>
                      <th>Nomor</th>
                      <th>Klasifikasi</th>
                      <th>Berlaku</th>
                      <th>Berkas</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedSdm.sertifikat.map((c) => (
                      <tr key={c.id}>
                        <td className="mono">{c.jenis_sertifikat}</td>
                        <td className="mono">{c.nomor_sertifikat}</td>
                        <td>
                          <CompactCell
                            text={c.klasifikasi}
                            title="Detail Sertifikat"
                            details={[
                              { label: "Klasifikasi", value: c.klasifikasi },
                              { label: "Subklasifikasi", value: c.subklasifikasi },
                              { label: "Jenjang", value: c.jenjang },
                              { label: "Penerbit", value: c.penerbit },
                              { label: "Tgl Terbit", value: c.tanggal_terbit?.slice(0, 10), mono: true },
                            ]}
                          />
                        </td>
                        <td className="mono">{c.tanggal_berlaku ? c.tanggal_berlaku.slice(0, 10) : "-"}</td>
                        <td>
                          {c.file_id ? (
                            <a href={`/api/files/${c.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                              Berkas
                            </a>
                          ) : (
                            <span style={{ color: "var(--ink-faint)", fontSize: "12px" }}>-</span>
                          )}
                        </td>
                        <td>
                          <div className="table-cell-row">
                            <StatusBadge status={c.status_verifikasi} />
                            {c.alasan_tolak && (
                              <DetailIconButton
                                title="Alasan Tolak"
                                items={[{ label: "Alasan", value: c.alasan_tolak }]}
                                ariaLabel="Lihat alasan tolak"
                              />
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="table-actions">
                            {c.status_verifikasi !== "TERVERIFIKASI" && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={async () => {
                                  const ok = await swalConfirm(`Hapus sertifikat ${c.nomor_sertifikat}?`, {
                                    danger: true,
                                    confirmText: "Hapus",
                                  });
                                  if (!ok) return;
                                  try {
                                    await apiFetch(`/api/sdm/sertifikat?id=${c.id}`, {
                                      method: "DELETE",
                                      includePetugas: false,
                                    });
                                    await load();
                                    await swalSuccess("Sertifikat dihapus.");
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
          </div>
        )}
      </HeroModal>
    </div>
  );
}
