"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, RotateCcw, Search } from "lucide-react";
import QRCode from "qrcode";
import { AppSelect } from "@/components/AppSelect";
import { HeroModal } from "@/components/HeroModal";
import { YearSelect } from "@/components/YearSelect";
import { CompactCell } from "@/components/TableDetail";
import { EmptyState, StatusBadge } from "@/components/ui";
import { apiFetch, useTabQueryState } from "@/lib/api-client";
import { swalConfirm, swalError, swalPrompt, swalSuccess } from "@/lib/swal";

interface AkunRow {
  id: string;
  email: string | null;
  status_akun: string | null;
  status_registrasi: string;
  jenis_pemohon: string;
  sub_jenis?: string | null;
  nama: string;
  nama_pemilik: string | null;
  nib: string | null;
  npwp_masked: string | null;
  alamat: string | null;
  kontak: string | null;
  kualifikasi_usaha: string | null;
  klasifikasi_usaha: string | null;
  asosiasi: string | null;
  status_verifikasi: string;
  alasan_tolak: string | null;
}

export default function AdminAdministrasiPage() {
  const router = useRouter();
  const [tab, setTab] = useTabQueryState(
    "keamanan",
    ["akun", "personalia", "master", "keamanan"] as const
  );

  // Akun Rekanan
  const [akunList, setAkunList] = useState<AkunRow[]>([]);
  const [akunTotal, setAkunTotal] = useState(0);
  const [akunSearch, setAkunSearch] = useState("");
  const [akunStatus, setAkunStatus] = useState("");
  const [akunPage, setAkunPage] = useState(1);
  const akunPageSize = 20;
  const [akunRegFilter, setAkunRegFilter] = useState("");
  const [selectedAkunIds, setSelectedAkunIds] = useState<string[]>([]);
  const [editAkunTarget, setEditAkunTarget] = useState<AkunRow | null>(null);
  const [petSearch, setPetSearch] = useState("");
  const [petStatusFilter, setPetStatusFilter] = useState("");
  const [mfaEnabled, setMfaEnabled] = useState(false);

  // Personalia
  const [petugasList, setPetugasList] = useState<
    Array<{ id: string; nama: string; nip: string; jabatan: string; peran: string; aktif: boolean }>
  >([]);
  const [petNama, setPetNama] = useState("");
  const [petNip, setPetNip] = useState("");
  const [petJabatan, setPetJabatan] = useState("");
  const [petPeran, setPetPeran] = useState("Pengawas");
  const [editPetId, setEditPetId] = useState<string | null>(null);
  const [editPetAktif, setEditPetAktif] = useState(true);

  // Master
  const [masterData, setMasterData] = useState<{
    wilayah?: { provinsi: string; kabupaten: string } | null;
    tahun: Array<{ tahun: number; aktif: boolean; kecelakaan_nihil: boolean }>;
    sumber_dana?: Array<{ id: string; kode: string; nama: string; dalam_kewenangan_kabupaten: boolean; aktif?: boolean }>;
    jenis_kontrak?: Array<{ id: string; kode: string; nama: string; aktif?: boolean }>;
    kualifikasi_usaha?: Array<{ kode: string; nama: string; dalam_kewenangan_kabupaten: boolean; aktif?: boolean }>;
    kategori_peraturan?: Array<{ kode: string; nama: string; aktif?: boolean }>;
    metode_pelatihan?: Array<{ kode: string; nama: string; aktif?: boolean }>;
    hari_libur: Array<{ tanggal: string; keterangan: string }>;
  } | null>(null);
  const [wilProv, setWilProv] = useState("");
  const [wilKab, setWilKab] = useState("");
  const [masterType, setMasterType] = useState<
    | "UPSERT_SUMBER_DANA"
    | "UPSERT_JENIS_KONTRAK"
    | "UPSERT_KUALIFIKASI"
    | "UPSERT_KATEGORI_PERATURAN"
    | "UPSERT_METODE_PELATIHAN"
  >("UPSERT_SUMBER_DANA");
  const [mKode, setMKode] = useState("");
  const [mNama, setMNama] = useState("");
  const [mDalamKew, setMDalamKew] = useState(true);
  const [mAktif, setMAktif] = useState(true);
  const [tahunInput, setTahunInput] = useState(2027);
  const [tahunAktif, setTahunAktif] = useState(true);
  const [liburTgl, setLiburTgl] = useState("2026-12-25");
  const [liburKet, setLiburKet] = useState("");

  // Keamanan Admin (MFA & Serah Terima)
  const [mfaSetup, setMfaSetup] = useState<{ secretBase32: string; otpauthUri: string } | null>(null);
  const [mfaQrDataUrl, setMfaQrDataUrl] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaPass, setMfaPass] = useState("");
  const [curPass, setCurPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [resetMfa, setResetMfa] = useState(false);
  const [resetMfaTotp, setResetMfaTotp] = useState("");

  const loadAkun = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(akunPage),
      pageSize: String(akunPageSize),
    });
    if (akunStatus) qs.set("status", akunStatus);
    if (akunSearch.trim()) qs.set("search", akunSearch.trim());
    const ak = await apiFetch<{ items: AkunRow[]; total: number }>(`/api/admin/akun?${qs.toString()}`);
    setAkunList(ak.items);
    setAkunTotal(ak.total ?? ak.items.length);
  }, [akunPage, akunPageSize, akunSearch, akunStatus]);

  async function loadBase() {
    try {
      const [pt, ms, me] = await Promise.all([
        apiFetch<{ items: typeof petugasList }>("/api/admin/personalia"),
        apiFetch<typeof masterData>("/api/admin/master"),
        apiFetch<{ mfa_enabled?: boolean }>("/api/auth/me").catch(() => ({ mfa_enabled: false })),
      ]);
      setPetugasList(pt.items);
      setMasterData(ms);
      setMfaEnabled(Boolean(me.mfa_enabled));
      if (ms?.wilayah) {
        setWilProv(ms.wilayah.provinsi);
        setWilKab(ms.wilayah.kabupaten);
      }
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  useEffect(() => {
    loadBase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadAkun().catch((e) => {
      swalError((e as Error).message);
    });
  }, [loadAkun]);

  const akunTotalPages = Math.max(1, Math.ceil(akunTotal / akunPageSize));

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Bagian Administrasi">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "akun"}
          className={`tab-btn ${tab === "akun" ? "active" : ""}`}
          onClick={() => setTab("akun")}
        >
          Verifikasi Akun Rekanan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "personalia"}
          className={`tab-btn ${tab === "personalia" ? "active" : ""}`}
          onClick={() => setTab("personalia")}
        >
          Petugas Pengawas ({petugasList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "master"}
          className={`tab-btn ${tab === "master" ? "active" : ""}`}
          onClick={() => setTab("master")}
        >
          Tahun &amp; Referensi Master
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "keamanan"}
          className={`tab-btn ${tab === "keamanan" ? "active" : ""}`}
          onClick={() => setTab("keamanan")}
        >
          Keamanan &amp; Kredensial
        </button>
      </div>

      {tab === "akun" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari"
                  aria-label="Cari rekanan"
                  value={akunSearch}
                  onChange={(e) => {
                    setAkunSearch(e.target.value);
                    setAkunPage(1);
                  }}
                />
              </div>
              <AppSelect
                compact
                aria-label="Filter status akun"
                style={{ width: "185px" }}
                value={akunStatus}
                onChange={(e) => {
                  setAkunStatus(e.target.value);
                  setAkunPage(1);
                }}
              >
                <option value="">Semua status</option>
                <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
                <option value="TERVERIFIKASI">Terverifikasi</option>
                <option value="DITOLAK">Ditolak</option>
                <option value="DRAFT">Draf</option>
              </AppSelect>
              <AppSelect
                compact
                style={{ width: "160px" }}
                aria-label="Filter jenis registrasi"
                value={akunRegFilter}
                onChange={(e) => {
                  setAkunRegFilter(e.target.value);
                  setSelectedAkunIds([]);
                }}
              >
                <option value="">Semua tipe</option>
                <option value="TERDAFTAR">Terdaftar</option>
                <option value="TAMU_BELUM_TERDAFTAR">Tamu</option>
              </AppSelect>
            </div>
            <div className="filter-toolbar-actions">
              {selectedAkunIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    const ok = await swalConfirm(`Hapus ${selectedAkunIds.length} data rekanan terpilih?`, {
                      title: "Hapus Rekanan Terpilih",
                      danger: true,
                      confirmText: "Ya, Hapus",
                    });
                    if (!ok) return;
                    try {
                      await Promise.all(selectedAkunIds.map((id) => apiFetch(`/api/admin/akun/${id}`, { method: "DELETE" })));
                      const cnt = selectedAkunIds.length;
                      setSelectedAkunIds([]);
                      await loadAkun();
                      await swalSuccess(`${cnt} rekanan dihapus.`);
                    } catch (err) {
                      await swalError((err as Error).message, "Sebagian atau semua gagal dihapus");
                    }
                  }}
                >
                  Hapus Terpilih ({selectedAkunIds.length})
                </button>
              )}
              <a href="/api/export?table=akun&format=xlsx" className="btn btn-secondary btn-sm">XLSX</a>
              <a href="/api/export?table=akun&format=csv" className="btn btn-secondary btn-sm">CSV</a>
              {(akunSearch || akunStatus || akunRegFilter) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setAkunSearch("");
                    setAkunStatus("");
                    setAkunRegFilter("");
                    setAkunPage(1);
                  }}
                >
                  <RotateCcw size={13} strokeWidth={1.75} />
                  <span>Atur Ulang</span>
                </button>
              )}
            </div>
          </div>

          <div className="table-wrap">
            {(() => {
              const visibleAkun = akunList.filter((a) => !akunRegFilter || a.status_registrasi === akunRegFilter);
              if (visibleAkun.length === 0) {
                return <EmptyState text="Belum ada pendaftar rekanan." />;
              }
              return (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua rekanan"
                        checked={visibleAkun.length > 0 && visibleAkun.every((a) => selectedAkunIds.includes(a.id))}
                        onChange={(e) => setSelectedAkunIds(e.target.checked ? visibleAkun.map((a) => a.id) : [])}
                      />
                    </th>
                    <th>Perusahaan</th>
                    <th>NIB &amp; Kualifikasi</th>
                    <th>Akun</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleAkun.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${a.nama}`}
                          checked={selectedAkunIds.includes(a.id)}
                          onChange={(e) =>
                            setSelectedAkunIds((prev) =>
                              e.target.checked ? [...prev, a.id] : prev.filter((x) => x !== a.id)
                            )
                          }
                        />
                      </td>
                      <td>
                        <CompactCell
                          text={a.nama}
                          bold
                          title="Detail Rekanan"
                          details={[
                            { label: "Perusahaan", value: a.nama },
                            { label: "Pemilik / Direktur", value: a.nama_pemilik },
                            { label: "Email", value: a.email ?? "Belum ada akun" },
                            { label: "No. Telepon", value: a.kontak, mono: true },
                            { label: "NPWP", value: a.npwp_masked, mono: true },
                            { label: "NIB", value: a.nib, mono: true },
                            { label: "Klasifikasi", value: a.klasifikasi_usaha },
                            { label: "Asosiasi", value: a.asosiasi },
                            { label: "Alamat", value: a.alamat },
                            { label: "Alasan Tolak", value: a.alasan_tolak },
                          ]}
                        />
                      </td>
                      <td className="mono">{a.nib ?? "-"} · {a.kualifikasi_usaha ?? "-"}</td>
                      <td>{a.status_akun ? <StatusBadge status={a.status_akun} /> : "Tamu"}</td>
                      <td><StatusBadge status={a.status_verifikasi} /></td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditAkunTarget(a)}
                          >
                            Ubah
                          </button>
                          {a.status_verifikasi !== "TERVERIFIKASI" && a.status_registrasi === "TERDAFTAR" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(
                                  `Setujui akun rekanan "${a.nama}"? Kredensial akses akan dikirim ke email rekanan.`,
                                  {
                                    title: "Setujui Akun Rekanan",
                                    confirmText: "Ya, Setujui",
                                  }
                                );
                                if (!ok) return;
                                try {
                                  const res = await apiFetch<{
                                    email?: string;
                                    emailSent: boolean;
                                    emailNote?: string;
                                    temporaryPassword?: string;
                                  }>(`/api/admin/akun/${a.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "TERVERIFIKASI" },
                                  });
                                  await loadAkun();
                                  if (res.emailSent) {
                                    await swalSuccess(
                                      `Rekanan ${a.nama} disetujui. Data akses login berhasil dikirim ke ${res.email ?? a.email ?? "email rekanan"}.`
                                    );
                                  } else {
                                    const extra = res.temporaryPassword
                                      ? `${res.emailNote ? `Email gagal dikirim (${res.emailNote})` : "SMTP belum dikonfigurasi"} — sandi sementara: ${res.temporaryPassword}`
                                      : (res.emailNote ?? "Email belum terkirim.");
                                    await swalError(
                                      `Akun ${a.nama} sudah disetujui, namun email belum terkirim. ${extra}`,
                                      "Disetujui (Email Belum Terkirim)"
                                    );
                                  }
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Setujui
                            </button>
                          )}
                          {a.status_verifikasi === "TERVERIFIKASI" && a.status_registrasi === "TERDAFTAR" && a.email && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={async () => {
                                const yakin = await swalConfirm(
                                  `Buat kata sandi sementara baru dan kirim ulang informasi login ke ${a.email}?`,
                                  {
                                    title: "Kirim Ulang Akses Login",
                                    confirmText: "Kirim Email",
                                  }
                                );
                                if (!yakin) return;
                                try {
                                  const res = await apiFetch<{
                                    email: string;
                                    emailSent: boolean;
                                    emailNote?: string;
                                    temporaryPassword?: string;
                                  }>(`/api/admin/akun/${a.id}/resend-access`, {
                                    method: "POST",
                                    body: {},
                                  });
                                  await loadAkun();
                                  if (res.emailSent) {
                                    await swalSuccess(
                                      `Informasi login terbaru berhasil dikirim ke ${res.email}.`
                                    );
                                  } else {
                                    await swalError(
                                      `Gagal mengirim email ke ${res.email}${res.emailNote ? ` (${res.emailNote})` : ""}.${res.temporaryPassword ? ` Sandi sementara baru: ${res.temporaryPassword}` : ""}`,
                                      "Email Belum Terkirim"
                                    );
                                  }
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Kirim Ulang Akses
                            </button>
                          )}
                          {a.status_verifikasi === "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Batalkan verifikasi akun rekanan "${a.nama}"?`, {
                                  title: "Batal Verifikasi Rekanan",
                                  confirmText: "Ya, Batalkan",
                                  danger: true,
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/admin/akun/${a.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "BATAL_VERIFIKASI" },
                                  });
                                  await loadAkun();
                                  await swalSuccess(`Verifikasi ${a.nama} dibatalkan.`);
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Batal Verifikasi
                            </button>
                          )}
                          {a.status_verifikasi !== "DITOLAK" && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                const alasan = await swalPrompt({
                                  title: "Tolak Pendaftaran",
                                  inputLabel: "Alasan",
                                  input: "textarea",
                                  minLength: 10,
                                  required: true,
                                  confirmText: "Tolak",
                                });
                                if (!alasan) return;
                                try {
                                  const res = await apiFetch<{
                                    emailSent: boolean;
                                    emailNote?: string;
                                  }>(`/api/admin/akun/${a.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "DITOLAK", alasan },
                                  });
                                  await loadAkun();
                                  const extra = res.emailSent
                                    ? "Pemberitahuan penolakan telah dikirim ke email rekanan."
                                    : res.emailNote
                                      ? `Catatan email: ${res.emailNote}`
                                      : "";
                                  await swalSuccess(`Pendaftaran ${a.nama} ditolak. ${extra}`.trim());
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Tolak
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              const yakin = await swalConfirm(
                                `Hapus data rekanan "${a.nama}"${a.email ? ` (${a.email})` : ""}? Akun login terkait juga akan dinonaktifkan.`,
                                {
                                  title: "Hapus Data Rekanan",
                                  confirmText: "Hapus",
                                  danger: true,
                                }
                              );
                              if (!yakin) return;
                              try {
                                await apiFetch(`/api/admin/akun/${a.id}`, {
                                  method: "DELETE",
                                });
                                await loadAkun();
                                await swalSuccess(`Data rekanan ${a.nama} berhasil dihapus.`);
                              } catch (e2) {
                                await swalError((e2 as Error).message, "Gagal Menghapus");
                              }
                            }}
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              );
            })()}
          </div>

          {akunTotal > 0 && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12.5px", color: "var(--ink-muted)" }}>
              <span className="mono">
                Hal {akunPage}/{akunTotalPages} ({akunTotal} rekanan)
              </span>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={akunPage <= 1}
                  onClick={() => setAkunPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} strokeWidth={1.75} />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={akunPage >= akunTotalPages}
                  onClick={() => setAkunPage((p) => Math.min(akunTotalPages, p + 1))}
                >
                  <span>Berikutnya</span>
                  <ChevronRight size={14} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "personalia" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (editPetId) {
                  await apiFetch(`/api/admin/personalia/${editPetId}`, {
                    method: "PATCH",
                    body: { nama: petNama, jabatan: petJabatan, peran: petPeran, aktif: editPetAktif },
                  });
                } else {
                  await apiFetch("/api/admin/personalia", {
                    method: "POST",
                    body: { nama: petNama, nip: petNip, jabatan: petJabatan, peran: petPeran },
                  });
                }
                const wasEdit = Boolean(editPetId);
                setEditPetId(null);
                setPetNama("");
                setPetNip("");
                setPetJabatan("");
                setPetPeran("Pengawas");
                setEditPetAktif(true);
                await loadBase();
                await swalSuccess(wasEdit ? "Data petugas diperbarui." : "Petugas ditambahkan.");
              } catch (e2) {
                await swalError((e2 as Error).message);
              }
            }}
            className="card card-pad"
            style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}
          >
            <div style={{ flex: 1, minWidth: "180px" }}>
              <label className="label" htmlFor="pet-nama">Nama Lengkap *</label>
              <input id="pet-nama" className="input" placeholder="Nama" required value={petNama} onChange={(e) => setPetNama(e.target.value)} />
            </div>
            <div style={{ width: "180px" }}>
              <label className="label" htmlFor="pet-nip">NIP *</label>
              <input id="pet-nip" className="input mono" disabled={Boolean(editPetId)} placeholder="NIP" required minLength={5} value={petNip} onChange={(e) => setPetNip(e.target.value)} />
            </div>
            <div style={{ width: "180px" }}>
              <label className="label" htmlFor="pet-jab">Jabatan *</label>
              <input id="pet-jab" className="input" placeholder="Jabatan" required value={petJabatan} onChange={(e) => setPetJabatan(e.target.value)} />
            </div>
            <div style={{ width: "130px" }}>
              <label className="label" htmlFor="pet-peran">Peran *</label>
              <input id="pet-peran" className="input" placeholder="Pengawas" required value={petPeran} onChange={(e) => setPetPeran(e.target.value)} />
            </div>
            {editPetId && (
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", height: "38px" }}>
                <input type="checkbox" checked={editPetAktif} onChange={(e) => setEditPetAktif(e.target.checked)} />
                <span>Aktif</span>
              </label>
            )}
            <button type="submit" className="btn btn-primary btn-sm">{editPetId ? "Simpan" : "Tambah"}</button>
            {editPetId && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setEditPetId(null);
                  setPetNama("");
                  setPetNip("");
                  setPetJabatan("");
                }}
              >
                Batal
              </button>
            )}
          </form>

          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari"
                  aria-label="Cari petugas"
                  value={petSearch}
                  onChange={(e) => setPetSearch(e.target.value)}
                />
              </div>
              <AppSelect
                compact
                style={{ width: "160px" }}
                aria-label="Filter status petugas"
                value={petStatusFilter}
                onChange={(e) => setPetStatusFilter(e.target.value)}
              >
                <option value="">Semua status</option>
                <option value="AKTIF">Aktif</option>
                <option value="NONAKTIF">Nonaktif</option>
              </AppSelect>
            </div>
          </div>

          <div className="table-wrap">
            {petugasList.length === 0 ? (
              <EmptyState text="Belum ada petugas pengawas terdaftar." />
            ) : (
              <table className="table">
                <thead><tr><th>Nama</th><th>NIP</th><th>Jabatan</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>
                  {petugasList
                    .filter((p) => {
                      if (petStatusFilter === "AKTIF" && !p.aktif) return false;
                      if (petStatusFilter === "NONAKTIF" && p.aktif) return false;
                      const q = petSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        p.nama.toLowerCase().includes(q) ||
                        p.nip.toLowerCase().includes(q) ||
                        p.jabatan.toLowerCase().includes(q)
                      );
                    })
                    .map((p) => (
                    <tr key={p.id}>
                      <td><CompactCell text={p.nama} bold title="Petugas" /></td>
                      <td className="mono">{p.nip}</td>
                      <td><CompactCell text={p.jabatan} maxWidth="160px" title="Jabatan" /></td>
                      <td>{p.peran}</td>
                      <td><StatusBadge status={p.aktif ? "AKTIF" : "DRAFT"} /></td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditPetId(p.id);
                              setPetNama(p.nama);
                              setPetNip(p.nip);
                              setPetJabatan(p.jabatan);
                              setPetPeran(p.peran);
                              setEditPetAktif(p.aktif);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              const ok = await swalConfirm(
                                p.aktif ? `Nonaktifkan petugas "${p.nama}"?` : `Aktifkan kembali petugas "${p.nama}"?`,
                                {
                                  title: p.aktif ? "Nonaktifkan Petugas" : "Aktifkan Petugas",
                                  confirmText: p.aktif ? "Ya, Nonaktifkan" : "Ya, Aktifkan",
                                  danger: p.aktif,
                                }
                              );
                              if (!ok) return;
                              try {
                                await apiFetch(`/api/admin/personalia/${p.id}`, {
                                  method: "PATCH",
                                  body: { aktif: !p.aktif },
                                });
                                await loadBase();
                                await swalSuccess(p.aktif ? "Petugas dinonaktifkan." : "Petugas diaktifkan.");
                              } catch (e2) {
                                await swalError((e2 as Error).message);
                              }
                            }}
                          >
                            {p.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              const ok = await swalConfirm(`Hapus petugas "${p.nama}" (${p.nip})?`, {
                                title: "Hapus Petugas",
                                danger: true,
                                confirmText: "Ya, Hapus",
                              });
                              if (!ok) return;
                              try {
                                await apiFetch(`/api/admin/personalia/${p.id}`, { method: "DELETE" });
                                await loadBase();
                                await swalSuccess(`Petugas ${p.nama} dihapus.`);
                              } catch (e2) {
                                await swalError((e2 as Error).message);
                              }
                            }}
                          >
                            Hapus
                          </button>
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

      {tab === "master" && masterData && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch("/api/admin/master", {
                  method: "POST",
                  body: { type: "UPSERT_TAHUN", tahun: Number(tahunInput), aktif: tahunAktif },
                });
                await loadBase();
                await swalSuccess(`Tahun ${tahunInput} disimpan.`);
              } catch (e2) {
                await swalError((e2 as Error).message);
              }
            }}
            className="card card-pad"
            style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}
          >
            <div style={{ width: "120px" }}>
              <label className="label" htmlFor="m-thn">Tahun Anggaran</label>
              <YearSelect id="m-thn" value={tahunInput} onChangeYear={(y) => setTahunInput(Number(y))} required />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", height: "38px" }}>
              <input type="checkbox" checked={tahunAktif} onChange={(e) => setTahunAktif(e.target.checked)} />
              <span>Aktif</span>
            </label>
            <button type="submit" className="btn btn-primary btn-sm">Simpan Tahun</button>
            <span style={{ fontSize: "12.5px", color: "var(--ink-muted)", alignSelf: "center" }}>
              {masterData.tahun.map((t) => `${t.tahun}${t.aktif ? " (Aktif)" : ""}${t.kecelakaan_nihil ? " (Nihil)" : ""}`).join(" · ")}
            </span>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch("/api/admin/master", {
                  method: "POST",
                  body: { type: "ADD_HOLIDAY", tanggal: liburTgl, keterangan: liburKet },
                });
                setLiburKet("");
                await loadBase();
                await swalSuccess("Hari libur ditambahkan.");
              } catch (e2) {
                await swalError((e2 as Error).message);
              }
            }}
            className="card card-pad"
            style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}
          >
            <div style={{ width: "165px" }}>
              <label className="label" htmlFor="libur-tgl">Tanggal Libur *</label>
              <input id="libur-tgl" type="date" className="input mono" value={liburTgl} onChange={(e) => setLiburTgl(e.target.value)} required />
            </div>
            <div style={{ flex: 1, minWidth: "220px" }}>
              <label className="label" htmlFor="libur-ket">Keterangan Hari Libur *</label>
              <input id="libur-ket" className="input" placeholder="Keterangan" value={liburKet} onChange={(e) => setLiburKet(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">Tambah Libur</button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch("/api/admin/master", {
                  method: "POST",
                  body: { type: "UPDATE_WILAYAH", provinsi: wilProv, kabupaten: wilKab },
                });
                await loadBase();
                await swalSuccess("Konfigurasi wilayah diperbarui.");
              } catch (e2) {
                await swalError((e2 as Error).message);
              }
            }}
            className="card card-pad"
            style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}
          >
            <div style={{ flex: 1, minWidth: "180px" }}>
              <label className="label" htmlFor="wil-prov">Provinsi</label>
              <input id="wil-prov" className="input" required minLength={2} value={wilProv} onChange={(e) => setWilProv(e.target.value)} />
            </div>
            <div style={{ flex: 1, minWidth: "200px" }}>
              <label className="label" htmlFor="wil-kab">Kabupaten / Kota</label>
              <input id="wil-kab" className="input" required minLength={2} value={wilKab} onChange={(e) => setWilKab(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">Simpan Wilayah</button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch("/api/admin/master", {
                  method: "POST",
                  body: {
                    type: masterType,
                    kode: mKode,
                    nama: mNama,
                    ...(masterType === "UPSERT_SUMBER_DANA" || masterType === "UPSERT_KUALIFIKASI"
                      ? { dalam_kewenangan_kabupaten: mDalamKew }
                      : {}),
                    aktif: mAktif,
                  },
                });
                setMKode("");
                setMNama("");
                await loadBase();
                await swalSuccess("Data referensi berhasil disimpan.");
              } catch (e2) {
                await swalError((e2 as Error).message);
              }
            }}
            className="card card-pad"
            style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}
          >
            <div style={{ minWidth: "200px" }}>
              <label className="label" htmlFor="m-type">Katalog Referensi</label>
              <AppSelect id="m-type" value={masterType} onChange={(e) => setMasterType(e.target.value as typeof masterType)}>
                <option value="UPSERT_SUMBER_DANA">Sumber Dana</option>
                <option value="UPSERT_JENIS_KONTRAK">Jenis Kontrak</option>
                <option value="UPSERT_KUALIFIKASI">Kualifikasi Usaha</option>
                <option value="UPSERT_KATEGORI_PERATURAN">Kategori Peraturan</option>
                <option value="UPSERT_METODE_PELATIHAN">Metode Pelatihan</option>
              </AppSelect>
            </div>
            <div style={{ width: "140px" }}>
              <label className="label" htmlFor="m-kode">Kode</label>
              <input id="m-kode" className="input mono" required value={mKode} onChange={(e) => setMKode(e.target.value)} />
            </div>
            <div style={{ flex: 1, minWidth: "180px" }}>
              <label className="label" htmlFor="m-nama">Nama</label>
              <input id="m-nama" className="input" required minLength={2} value={mNama} onChange={(e) => setMNama(e.target.value)} />
            </div>
            {(masterType === "UPSERT_SUMBER_DANA" || masterType === "UPSERT_KUALIFIKASI") && (
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", height: "38px" }}>
                <input type="checkbox" checked={mDalamKew} onChange={(e) => setMDalamKew(e.target.checked)} />
                <span>Kewenangan Kab.</span>
              </label>
            )}
            <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", height: "38px" }}>
              <input type="checkbox" checked={mAktif} onChange={(e) => setMAktif(e.target.checked)} />
              <span>Aktif</span>
            </label>
            <button type="submit" className="btn btn-primary btn-sm">Simpan Referensi</button>
          </form>

          <div className="card" style={{ overflow: "hidden" }}>
            <div className="master-wilayah-bar">
              <span style={{ fontWeight: 600, color: "var(--ink)" }}>Wilayah Aktif</span>
              <span style={{ color: "var(--ink-secondary)" }}>
                {masterData.wilayah ? `${masterData.wilayah.kabupaten}, ${masterData.wilayah.provinsi}` : "-"}
              </span>
            </div>
            <div className="master-catalog-list">
              <div className="master-catalog-row">
                <div className="master-catalog-key">Sumber Dana ({masterData.sumber_dana?.length ?? 0})</div>
                <div className="master-catalog-items">
                  {masterData.sumber_dana?.length ? masterData.sumber_dana.map((x) => (
                    <button
                      key={x.kode}
                      type="button"
                      className={`master-ref-chip ${x.aktif === false ? "inactive" : ""}`}
                      onClick={() => {
                        setMasterType("UPSERT_SUMBER_DANA");
                        setMKode(x.kode);
                        setMNama(x.nama);
                        setMDalamKew(x.dalam_kewenangan_kabupaten);
                        setMAktif(x.aktif !== false);
                      }}
                    >
                      {x.nama}{x.dalam_kewenangan_kabupaten ? " (Kab)" : ""}
                    </button>
                  )) : "-"}
                </div>
              </div>
              <div className="master-catalog-row">
                <div className="master-catalog-key">Jenis Kontrak ({masterData.jenis_kontrak?.length ?? 0})</div>
                <div className="master-catalog-items">
                  {masterData.jenis_kontrak?.length ? masterData.jenis_kontrak.map((x) => (
                    <button
                      key={x.kode}
                      type="button"
                      className={`master-ref-chip ${x.aktif === false ? "inactive" : ""}`}
                      onClick={() => {
                        setMasterType("UPSERT_JENIS_KONTRAK");
                        setMKode(x.kode);
                        setMNama(x.nama);
                        setMAktif(x.aktif !== false);
                      }}
                    >
                      {x.nama}
                    </button>
                  )) : "-"}
                </div>
              </div>
              <div className="master-catalog-row">
                <div className="master-catalog-key">Kualifikasi ({masterData.kualifikasi_usaha?.length ?? 0})</div>
                <div className="master-catalog-items">
                  {masterData.kualifikasi_usaha?.length ? masterData.kualifikasi_usaha.map((x) => (
                    <button
                      key={x.kode}
                      type="button"
                      className={`master-ref-chip ${x.aktif === false ? "inactive" : ""}`}
                      onClick={() => {
                        setMasterType("UPSERT_KUALIFIKASI");
                        setMKode(x.kode);
                        setMNama(x.nama);
                        setMDalamKew(x.dalam_kewenangan_kabupaten);
                        setMAktif(x.aktif !== false);
                      }}
                    >
                      {x.nama}
                    </button>
                  )) : "-"}
                </div>
              </div>
              <div className="master-catalog-row">
                <div className="master-catalog-key">Kategori Peraturan ({masterData.kategori_peraturan?.length ?? 0})</div>
                <div className="master-catalog-items">
                  {masterData.kategori_peraturan?.length ? masterData.kategori_peraturan.map((x) => (
                    <button
                      key={x.kode}
                      type="button"
                      className={`master-ref-chip ${x.aktif === false ? "inactive" : ""}`}
                      onClick={() => {
                        setMasterType("UPSERT_KATEGORI_PERATURAN");
                        setMKode(x.kode);
                        setMNama(x.nama);
                        setMAktif(x.aktif !== false);
                      }}
                    >
                      {x.kode} · {x.nama}
                    </button>
                  )) : "-"}
                </div>
              </div>
              <div className="master-catalog-row">
                <div className="master-catalog-key">Metode Pelatihan ({masterData.metode_pelatihan?.length ?? 0})</div>
                <div className="master-catalog-items">
                  {masterData.metode_pelatihan?.length ? masterData.metode_pelatihan.map((x) => (
                    <button
                      key={x.kode}
                      type="button"
                      className={`master-ref-chip ${x.aktif === false ? "inactive" : ""}`}
                      onClick={() => {
                        setMasterType("UPSERT_METODE_PELATIHAN");
                        setMKode(x.kode);
                        setMNama(x.nama);
                        setMAktif(x.aktif !== false);
                      }}
                    >
                      {x.nama}
                    </button>
                  )) : "-"}
                </div>
              </div>
            </div>
          </div>

          <div className="table-wrap">
            {masterData.hari_libur.length === 0 ? (
              <EmptyState text="Belum ada hari libur nasional tercatat." />
            ) : (
              <table className="table">
                <thead><tr><th>Tanggal</th><th>Keterangan</th><th>Aksi</th></tr></thead>
                <tbody>
                  {masterData.hari_libur.map((h) => (
                    <tr key={h.tanggal}>
                      <td className="mono">{h.tanggal}</td>
                      <td><CompactCell text={h.keterangan} maxWidth="240px" title="Hari Libur" /></td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setLiburTgl(h.tanggal);
                              setLiburKet(h.keterangan);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              const ok = await swalConfirm(`Hapus hari libur ${h.tanggal}?`, {
                                danger: true,
                                confirmText: "Hapus",
                              });
                              if (!ok) return;
                              try {
                                await apiFetch("/api/admin/master", {
                                  method: "POST",
                                  body: { type: "DELETE_HOLIDAY", tanggal: h.tanggal },
                                });
                                await loadBase();
                                await swalSuccess("Hari libur dihapus.");
                              } catch (e2) {
                                await swalError((e2 as Error).message);
                              }
                            }}
                          >
                            Hapus
                          </button>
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

      {tab === "keamanan" && (
        <div className="grid-2">
          <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
              <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Autentikasi Dua Faktor (MFA / TOTP)</h2>
              <StatusBadge status={mfaEnabled ? "AKTIF" : "DRAFT"} />
            </div>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)" }}>
              Pindai kode QR menggunakan aplikasi autentikator untuk mengamankan login Admin.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  try {
                    const res = await apiFetch<{ secretBase32: string; otpauthUri: string }>("/api/auth/mfa", {
                      method: "POST",
                      body: { action: "SETUP" },
                    });
                    setMfaSetup(res);
                    const qrUrl = await QRCode.toDataURL(res.otpauthUri, { width: 180, margin: 1 });
                    setMfaQrDataUrl(qrUrl);
                  } catch (e2) {
                    await swalError((e2 as Error).message);
                  }
                }}
              >
                Buat Kunci Baru
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={async () => {
                  const ok = await swalConfirm("Nonaktifkan MFA pada akun Admin ini?", {
                    danger: true,
                    confirmText: "Nonaktifkan",
                  });
                  if (!ok) return;
                  const pwd = await swalPrompt({
                    title: "Verifikasi Kata Sandi Admin",
                    inputLabel: "Masukkan kata sandi saat ini",
                    input: "password",
                    required: true,
                    confirmText: "Lanjut",
                  });
                  if (pwd === null) return;
                  const totp = await swalPrompt({
                    title: "Kode Autentikator (TOTP)",
                    inputLabel: "Masukkan kode 6 digit dari aplikasi autentikator (kosongkan jika MFA belum aktif)",
                    placeholder: "123456",
                    input: "text",
                    confirmText: "Nonaktifkan MFA",
                  });
                  if (totp === null) return;
                  try {
                    await apiFetch("/api/auth/mfa", {
                      method: "POST",
                      body: {
                        action: "DISABLE",
                        current_password: pwd,
                        ...(totp ? { code: totp } : {}),
                      },
                    });
                    setMfaEnabled(false);
                    setMfaSetup(null);
                    setMfaQrDataUrl(null);
                    await swalSuccess("MFA dinonaktifkan.");
                  } catch (e2) {
                    await swalError((e2 as Error).message);
                  }
                }}
              >
                Nonaktifkan MFA
              </button>
            </div>
            {mfaSetup && (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {mfaQrDataUrl && (
                  <div style={{ display: "flex", justifyContent: "flex-start" }}>
                    <img
                      src={mfaQrDataUrl}
                      alt="QR Code MFA TOTP"
                      width={180}
                      height={180}
                      style={{
                        borderRadius: "8px",
                        border: "1px solid var(--border)",
                        background: "#ffffff",
                        padding: "4px",
                      }}
                    />
                  </div>
                )}
                <div>
                  <div className="label">Kunci Rahasia (Base32)</div>
                  <div className="mono" style={{ fontSize: "12px", wordBreak: "break-all", padding: "8px 10px", background: "var(--bg)", borderRadius: "6px" }}>
                    {mfaSetup.secretBase32}
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="mfa-uri">Tautan Autentikator</label>
                  <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                    <input
                      id="mfa-uri"
                      className="input mono"
                      readOnly
                      value={mfaSetup.otpauthUri}
                      style={{ fontSize: "11.5px" }}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        await navigator.clipboard?.writeText(mfaSetup.otpauthUri);
                        await swalSuccess("URI otpauth disalin.");
                      }}
                    >
                      Salin
                    </button>
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="mfa-pass">Kata Sandi Admin Saat Ini *</label>
                  <input
                    id="mfa-pass"
                    type="password"
                    className="input"
                    placeholder="Sandi"
                    value={mfaPass}
                    onChange={(e) => setMfaPass(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="mfa-code">Kode Verifikasi 6 Digit *</label>
                  <input
                    id="mfa-code"
                    className="input mono"
                    placeholder="123456"
                    inputMode="numeric"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                  />
                </div>
                <div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={async () => {
                      try {
                        await apiFetch("/api/auth/mfa", {
                          method: "POST",
                          body: {
                            action: "ENABLE",
                            secret: mfaSetup.secretBase32,
                            code: mfaCode,
                            current_password: mfaPass,
                          },
                        });
                        setMfaEnabled(true);
                        setMfaCode("");
                        setMfaPass("");
                        setMfaSetup(null);
                        setMfaQrDataUrl(null);
                        await swalSuccess("MFA diaktifkan.");
                      } catch (e2) {
                        await swalError((e2 as Error).message);
                      }
                    }}
                  >
                    Aktifkan MFA
                  </button>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch("/api/auth/change-credentials", {
                  method: "POST",
                  body: {
                    current_password: curPass,
                    ...(newPass ? { new_password: newPass } : {}),
                    ...(newEmail ? { new_email: newEmail } : {}),
                    reset_mfa: resetMfa,
                    ...(resetMfa && resetMfaTotp.trim() ? { totp_code: resetMfaTotp.trim() } : {}),
                  },
                });
                setCurPass("");
                setNewPass("");
                setResetMfa(false);
                setResetMfaTotp("");
                await swalSuccess("Kredensial admin diperbarui. Silakan masuk kembali.");
                await apiFetch("/api/auth/logout", { method: "POST", includePetugas: false }).catch(
                  () => undefined
                );
                router.replace("/login");
              } catch (e2) {
                await swalError((e2 as Error).message);
              }
            }}
            className="card card-pad"
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Edit Profile — Ubah Password</h2>
            <div>
              <label className="label" htmlFor="adm-cur-pass">Kata Sandi Saat Ini *</label>
              <input
                id="adm-cur-pass"
                type="password"
                className="input"
                placeholder="Sandi"
                required
                value={curPass}
                onChange={(e) => setCurPass(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="adm-new-email">Email Baru</label>
              <input
                id="adm-new-email"
                type="email"
                className="input"
                placeholder="admin.baru@pamekasankab.go.id"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="adm-new-pass">Kata Sandi Baru</label>
              <input
                id="adm-new-pass"
                type="password"
                className="input"
                placeholder="Opsional"
                minLength={10}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
              />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
              <input type="checkbox" checked={resetMfa} onChange={(e) => setResetMfa(e.target.checked)} />
              <span>Reset MFA bersamaan dengan perubahan kredensial</span>
            </label>
            {resetMfa && (
              <div>
                <label className="label" htmlFor="reset-mfa-totp">Kode Autentikator</label>
                <input
                  id="reset-mfa-totp"
                  className="input mono"
                  placeholder="123456"
                  inputMode="numeric"
                  maxLength={6}
                  value={resetMfaTotp}
                  onChange={(e) => setResetMfaTotp(e.target.value)}
                />
              </div>
            )}
            <div>
              <button type="submit" className="btn btn-primary btn-sm">Perbarui Profil &amp; Password</button>
            </div>
          </form>
        </div>
      )}
      {/* Modal Ubah Data Rekanan */}
      <HeroModal
        isOpen={Boolean(editAkunTarget)}
        onOpenChange={(open) => { if (!open) setEditAkunTarget(null); }}
        title="Ubah Data Rekanan"
        size="md"
        maxWidth="520px"
      >
        {editAkunTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/admin/akun/${editAkunTarget.id}`, {
                  method: "PATCH",
                  body: {
                    nama: editAkunTarget.nama,
                    nib: editAkunTarget.nib ?? null,
                    kualifikasi_usaha: editAkunTarget.kualifikasi_usaha?.trim()
                      ? editAkunTarget.kualifikasi_usaha.trim().toUpperCase()
                      : null,
                    klasifikasi_usaha: editAkunTarget.klasifikasi_usaha ?? null,
                    asosiasi: editAkunTarget.asosiasi ?? null,
                    kontak: editAkunTarget.kontak ?? null,
                    alamat: editAkunTarget.alamat ?? null,
                  },
                });
                setEditAkunTarget(null);
                await loadAkun();
                await swalSuccess("Data rekanan diperbarui.");
              } catch (err) {
                await swalError((err as Error).message);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div>
              <label className="label">Nama Perusahaan / Pemohon *</label>
              <input className="input" required value={editAkunTarget.nama} onChange={(e) => setEditAkunTarget({ ...editAkunTarget, nama: e.target.value })} />
            </div>
            <div className="grid-2">
              <div>
                <label className="label">NIB</label>
                <input className="input mono" value={editAkunTarget.nib ?? ""} onChange={(e) => setEditAkunTarget({ ...editAkunTarget, nib: e.target.value })} />
              </div>
              <div>
                <label className="label">No. Telepon</label>
                <input className="input mono" value={editAkunTarget.kontak ?? ""} onChange={(e) => setEditAkunTarget({ ...editAkunTarget, kontak: e.target.value })} />
              </div>
            </div>
            <div className="grid-2">
              <div>
                <label className="label">Kualifikasi Usaha</label>
                <AppSelect
                  value={(editAkunTarget.kualifikasi_usaha ?? "").toUpperCase()}
                  onChange={(e) => setEditAkunTarget({ ...editAkunTarget, kualifikasi_usaha: e.target.value })}
                >
                  <option value="">-- Pilih Kualifikasi --</option>
                  <option value="KECIL">Kecil</option>
                  <option value="MENENGAH">Menengah</option>
                  <option value="BESAR">Besar</option>
                </AppSelect>
              </div>
              <div>
                <label className="label">Klasifikasi</label>
                <input className="input" value={editAkunTarget.klasifikasi_usaha ?? ""} onChange={(e) => setEditAkunTarget({ ...editAkunTarget, klasifikasi_usaha: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Asosiasi</label>
              <input className="input" value={editAkunTarget.asosiasi ?? ""} onChange={(e) => setEditAkunTarget({ ...editAkunTarget, asosiasi: e.target.value })} />
            </div>
            <div>
              <label className="label">Alamat</label>
              <textarea className="textarea" rows={2} value={editAkunTarget.alamat ?? ""} onChange={(e) => setEditAkunTarget({ ...editAkunTarget, alamat: e.target.value })} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditAkunTarget(null)}>Batal</button>
              <button type="submit" className="btn btn-primary btn-sm">Simpan Perubahan</button>
            </div>
          </form>
        )}
      </HeroModal>
    </>
  );
}
