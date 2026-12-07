"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { CurrencyInput } from "@/components/CurrencyInput";
import { HeroModal } from "@/components/HeroModal";
import { SumberDanaField } from "@/components/SumberDanaField";
import { YearSelect } from "@/components/YearSelect";
import { CompactCell, DetailIconButton } from "@/components/TableDetail";
import {
  EmptyState,
  FileUploadInput,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import {
  apiFetch,
  getActivePetugasId,
  getCookieValue,
  uploadFile,
  useTabQueryState,
} from "@/lib/api-client";
import { swalConfirm, swalError, swalPrompt, swalSuccess } from "@/lib/swal";

interface PaketDetail {
  id: string;
  tahun: number;
  nama: string;
  nomor_kontrak: string;
  skpd: string;
  nilai_kontrak: string;
  progres_fisik: string | number;
  progres_keuangan: string | number;
  fisik_bulan?: Record<string, number> | null;
  keuangan_bulan?: Record<string, number> | null;
  status: string;
  mulai: string;
  selesai: string;
  karakteristik: string;
  sumber_dana_id?: string | null;
  jenis_kontrak_id?: string | null;
  sumber_dana_nama: string;
  jenis_kontrak_nama: string;
}

interface SdmRow {
  id: string;
  pemohon_id: string;
  perusahaan_nama: string;
  nama: string;
  nik_masked: string | null;
  jenis_kelamin: string;
  jabatan_kerja: string;
  pendidikan: string | null;
  telepon: string | null;
  status_verifikasi: string;
  alasan_tolak: string | null;
  sertifikat: Array<{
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
    status_verifikasi: string;
    alasan_tolak: string | null;
  }>;
}

interface ObjekRow {
  id: string;
  tipe: string;
  nama: string;
  lokasi?: string | null;
  dalam_kewenangan: boolean;
  status_verifikasi: string;
}

interface ObjekDetail {
  id: string;
  tipe: string;
  nama: string;
  lokasi: string | null;
  koordinat: string | null;
  pemohon_nama?: string | null;
  dalam_kewenangan?: boolean;
  is_kewenangan_override?: boolean;
  alasan_override?: string | null;
  status_verifikasi: string;
  alasan_tolak?: string | null;
}

const MONTHS_12 = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export default function AdminSijakiPage() {
  const router = useRouter();
  const [tab, setTab] = useTabQueryState(
    "paket",
    ["paket", "kecelakaan", "sdm", "objek"] as const
  );

  // Redirect old Publikasi tabs cleanly to /admin/publikasi
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (raw === "opd" || raw === "berita" || raw === "peraturan") {
      router.replace(`/admin/publikasi?tab=${raw}`);
    }
  }, [router]);

  // Master & Pemohon refs
  const [sumberDanaList, setSumberDanaList] = useState<Array<{ id: string; kode: string; nama: string }>>([]);
  const [jenisKontrakList, setJenisKontrakList] = useState<Array<{ id: string; kode: string; nama: string }>>([]);
  const [rekananList, setRekananList] = useState<Array<{ id: string; nama: string; nib: string | null; status_verifikasi: string }>>([]);
  const [tahunList, setTahunList] = useState<
    Array<{
      tahun: number;
      aktif: boolean;
      kecelakaan_nihil: boolean;
      kecelakaan_nihil_catatan?: string | null;
      kecelakaan_nihil_at?: string | null;
    }>
  >([]);

  // SDM & Sertifikasi
  const [sdmList, setSdmList] = useState<SdmRow[]>([]);
  const [sdmSearch, setSdmSearch] = useState("");
  const [sdmStatusFilter, setSdmStatusFilter] = useState("");
  const [showAddSdm, setShowAddSdm] = useState(false);
  const [sdmPemohonId, setSdmPemohonId] = useState("");
  const [sdmNama, setSdmNama] = useState("");
  const [sdmNik, setSdmNik] = useState("");
  const [sdmJk, setSdmJk] = useState<"L" | "P">("L");
  const [sdmJabatan, setSdmJabatan] = useState("");
  const [sdmPendidikan, setSdmPendidikan] = useState("");
  const [sdmTelepon, setSdmTelepon] = useState("");
  const [selectedSdmId, setSelectedSdmId] = useState<string | null>(null);
  const [admCertJenis, setAdmCertJenis] = useState<"SKK" | "SKA" | "SKT" | "LAINNYA">("SKK");
  const [admCertNo, setAdmCertNo] = useState("");
  const [admCertKlas, setAdmCertKlas] = useState("");
  const [admCertJenjang, setAdmCertJenjang] = useState("");
  const [admCertBerlaku, setAdmCertBerlaku] = useState("");
  const [admCertFile, setAdmCertFile] = useState<{ id: string; nama_asli: string } | null>(null);

  // Paket
  const [paketTahunFilter, setPaketTahunFilter] = useState("");
  const [paketSearch, setPaketSearch] = useState("");
  const paketSearchTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (paketSearchTimerRef.current) window.clearTimeout(paketSearchTimerRef.current);
    };
  }, []);
  const [paketPage, setPaketPage] = useState(1);
  const paketPageSize = 20;
  const [showAddPaket, setShowAddPaket] = useState(false);
  const [pkTahun, setPkTahun] = useState(2026);
  const [pkNama, setPkNama] = useState("");
  const [pkNoKontrak, setPkNoKontrak] = useState("");
  const [pkSkpd, setPkSkpd] = useState("DPRKP Kab. Pamekasan");
  const [pkNilai, setPkNilai] = useState(150000000);
  const [pkFisik, setPkFisik] = useState("0");
  const [pkKeu, setPkKeu] = useState("0");
  const [pkMulai, setPkMulai] = useState(() => new Date().toISOString().slice(0, 10));
  const [pkSelesai, setPkSelesai] = useState(() => `${new Date().getFullYear()}-12-31`);
  const [pkSumberId, setPkSumberId] = useState("");
  const [pkJenisId, setPkJenisId] = useState("");
  const [pkKarakter, setPkKarakter] = useState<"TAHUN_TUNGGAL" | "TAHUN_JAMAK">("TAHUN_TUNGGAL");
  const [pkPenyediaId, setPkPenyediaId] = useState("");
  const [pkPenyediaNama, setPkPenyediaNama] = useState("");
  const [pkPenyediaNib, setPkPenyediaNib] = useState("");
  const [importStrict, setImportStrict] = useState(false);
  const [importErrors, setImportErrors] = useState<Array<{ row: number; column: string; reason: string }>>([]);

  const [paketData, setPaketData] = useState<{
    kartu: { total_paket: number; total_nilai_kontrak: string };
    total?: number;
    items: Array<{
      id: string;
      tahun: number;
      nomor_kontrak: string;
      nama: string;
      skpd: string;
      nilai_kontrak: string;
      progres_fisik?: string | number;
      progres_keuangan?: string | number;
      status?: string;
      status_verifikasi?: string;
      alasan_tolak?: string | null;
      penyedia_nama: string;
      dalam_kewenangan: boolean;
    }>;
  } | null>(null);
  const [editPaket, setEditPaket] = useState<PaketDetail | null>(null);
  const [epNama, setEpNama] = useState("");
  const [epSkpd, setEpSkpd] = useState("");
  const [epNoKontrak, setEpNoKontrak] = useState("");
  const [epTahun, setEpTahun] = useState("2026");
  const [epMulai, setEpMulai] = useState("");
  const [epSelesai, setEpSelesai] = useState("");
  const [epKarakter, setEpKarakter] = useState<"TAHUN_TUNGGAL" | "TAHUN_JAMAK">("TAHUN_TUNGGAL");
  const [epSumberId, setEpSumberId] = useState("");
  const [epJenisId, setEpJenisId] = useState("");
  const [epNilai, setEpNilai] = useState("0");
  const [epFisik, setEpFisik] = useState("0");
  const [epKeu, setEpKeu] = useState("0");
  const [epStatus, setEpStatus] = useState("BERJALAN");
  const [epFisikBulan, setEpFisikBulan] = useState<Record<string, number>>({});
  const [epKeuBulan, setEpKeuBulan] = useState<Record<string, number>>({});
  const [paketStatusFilter, setPaketStatusFilter] = useState("");
  const [paketSumberFilter, setPaketSumberFilter] = useState("");
  const [paketJenisFilter, setPaketJenisFilter] = useState("");
  const [paketKarakterFilter, setPaketKarakterFilter] = useState("");
  const [kecTahunFilter, setKecTahunFilter] = useState("");
  const [allPaketOptions, setAllPaketOptions] = useState<Array<{ id: string; nama: string }>>([]);
  const [selectedPaketIds, setSelectedPaketIds] = useState<string[]>([]);
  const [selectedSdmIds, setSelectedSdmIds] = useState<string[]>([]);
  const [editSdmTarget, setEditSdmTarget] = useState<SdmRow | null>(null);
  const [editCertTarget, setEditCertTarget] = useState<SdmRow["sertifikat"][0] | null>(null);
  const [objekStatusFilter, setObjekStatusFilter] = useState("");
  const [kecSearch, setKecSearch] = useState("");

  // Objek Pengawasan
  const [objekList, setObjekList] = useState<ObjekRow[]>([]);
  const [objekTotal, setObjekTotal] = useState(0);
  const [objekPage, setObjekPage] = useState(1);
  const objekPageSize = 20;
  const [objekSearch, setObjekSearch] = useState("");
  const [objekTipe, setObjekTipe] = useState("");
  const [showNewObjek, setShowNewObjek] = useState(false);
  const [newObjTipe, setNewObjTipe] = useState<"USAHA" | "PAKET" | "BANGUNAN">("USAHA");
  const [newObjNama, setNewObjNama] = useState("");
  const [newObjLok, setNewObjLok] = useState("");
  const [newObjKoor, setNewObjKoor] = useState("");
  const [newObjSumberId, setNewObjSumberId] = useState("");
  const [newObjSubmit, setNewObjSubmit] = useState(true);
  const [detailObjek, setDetailObjek] = useState<ObjekDetail | null>(null);
  const [editObjNama, setEditObjNama] = useState("");
  const [editObjLok, setEditObjLok] = useState("");
  const [editObjKoor, setEditObjKoor] = useState("");

  // Kecelakaan
  const [kecData, setKecData] = useState<{
    kartu: { total_kejadian: number; kejadian_tahun_berjalan: number };
    items: Array<{
      id: string;
      paket_id: string;
      paket_nama: string;
      lokasi: string;
      waktu: string;
      deskripsi: string;
      korban_meninggal: number;
      korban_luka: number;
      kerugian_rupiah: string;
      masalah?: string | null;
    }>;
  } | null>(null);
  const [nihilTahun, setNihilTahun] = useState(2026);
  const [nihilCatatan, setNihilCatatan] = useState("Deklarasi nihil melalui menu Kecelakaan Data Konstruksi");
  const [showAddKec, setShowAddKec] = useState(false);
  const [editKecId, setEditKecId] = useState<string | null>(null);
  const [kecPaketId, setKecPaketId] = useState("");
  const [kecLokasi, setKecLokasi] = useState("");
  const [kecWaktu, setKecWaktu] = useState(() => new Date().toISOString().slice(0, 16));
  const [kecDesk, setKecDesk] = useState("");
  const [kecMasalah, setKecMasalah] = useState("");
  const [kecMeninggal, setKecMeninggal] = useState(0);
  const [kecLuka, setKecLuka] = useState(0);
  const [kecRugi, setKecRugi] = useState("0");

  const loadObjek = useCallback(
    async (pageNum = objekPage, searchVal = objekSearch, tipeVal = objekTipe) => {
      const qs = new URLSearchParams({
        page: String(pageNum),
        pageSize: String(objekPageSize),
      });
      if (searchVal.trim()) qs.set("search", searchVal.trim());
      if (tipeVal) qs.set("tipe", tipeVal);
      const ob = await apiFetch<{ items: ObjekRow[]; total?: number }>(`/api/objek?${qs.toString()}`);
      setObjekList(ob.items);
      setObjekTotal(ob.total ?? ob.items.length);
    },
    [objekPage, objekPageSize, objekSearch, objekTipe]
  );

  async function load(
    tahunFilter = paketTahunFilter,
    searchFilter = paketSearch,
    pageNum = paketPage,
    statusFilter = paketStatusFilter,
    sumberFilter = paketSumberFilter,
    jenisFilter = paketJenisFilter,
    karakterFilter = paketKarakterFilter
  ) {
    try {
      const qs = new URLSearchParams({ page: String(pageNum), pageSize: String(paketPageSize) });
      if (tahunFilter) qs.set("tahun", tahunFilter);
      if (searchFilter.trim()) qs.set("search", searchFilter.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (sumberFilter) qs.set("sumber_dana_id", sumberFilter);
      if (jenisFilter) qs.set("jenis_kontrak_id", jenisFilter);
      if (karakterFilter) qs.set("karakteristik", karakterFilter);

      const [pk, pkAll, kec, ms, sdmRes, rekRes] = await Promise.all([
        apiFetch<typeof paketData>(`/api/paket?${qs.toString()}`),
        apiFetch<{ items: Array<{ id: string; nama: string }> }>("/api/paket?page=1&pageSize=500").catch(() => ({ items: [] })),
        apiFetch<typeof kecData>("/api/kecelakaan"),
        apiFetch<{
          tahun: typeof tahunList;
          sumber_dana: Array<{ id: string; kode: string; nama: string }>;
          jenis_kontrak: Array<{ id: string; kode: string; nama: string }>;
        }>("/api/admin/master"),
        apiFetch<{ items: SdmRow[] }>("/api/sdm").catch(() => ({ items: [] })),
        apiFetch<{ items: typeof rekananList }>("/api/admin/akun?page=1&pageSize=500").catch(() => ({ items: [] })),
      ]);

      setPaketData(pk);
      setAllPaketOptions(pkAll.items);
      setKecData(kec);
      setTahunList(ms.tahun ?? []);
      setSumberDanaList(ms.sumber_dana);
      setJenisKontrakList(ms.jenis_kontrak);
      setSdmList(sdmRes.items);
      setRekananList(rekRes.items);
      if (ms.sumber_dana[0] && !pkSumberId) setPkSumberId(ms.sumber_dana[0].id);
      if (ms.jenis_kontrak[0] && !pkJenisId) setPkJenisId(ms.jenis_kontrak[0].id);
      if (pk?.items[0] && !kecPaketId) setKecPaketId(pk.items[0].id);
      await loadObjek();
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createPaketManual(e: React.FormEvent) {
    e.preventDefault();
    if (pkSelesai < pkMulai) {
      await swalError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    try {
      await apiFetch("/api/paket", {
        method: "POST",
        body: {
          tahun: Number(pkTahun),
          nama: pkNama,
          nomor_kontrak: pkNoKontrak,
          skpd: pkSkpd,
          nilai_kontrak: Number(pkNilai),
          progres_fisik: Number(pkFisik || 0),
          progres_keuangan: Number(pkKeu || 0),
          mulai: pkMulai,
          selesai: pkSelesai,
          sumber_dana_id: pkSumberId,
          jenis_kontrak_id: pkJenisId,
          karakteristik: pkKarakter,
          ...(pkPenyediaId
            ? { penyedia_pemohon_id: pkPenyediaId }
            : { penyedia_tamu: { nama: pkPenyediaNama, nib: pkPenyediaNib } }),
        },
      });
      setPkTahun(2026);
      setPkNama("");
      setPkNoKontrak("");
      setPkSkpd("DPRKP Kab. Pamekasan");
      setPkNilai(150000000);
      setPkMulai(new Date().toISOString().slice(0, 10));
      setPkSelesai(`${new Date().getFullYear()}-12-31`);
      setPkKarakter("TAHUN_TUNGGAL");
      setPkFisik("0");
      setPkKeu("0");
      setPkPenyediaId("");
      setPkPenyediaNama("");
      setPkPenyediaNib("");
      setShowAddPaket(false);
      await load();
      await swalSuccess("Paket pekerjaan ditambahkan.");
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  async function openPaketDetail(id: string) {
    try {
      const det = await apiFetch<PaketDetail>(`/api/paket/${id}`);
      setEditPaket(det);
      setEpNama(det.nama);
      setEpSkpd(det.skpd);
      setEpNoKontrak(det.nomor_kontrak ?? "");
      setEpTahun(String(det.tahun ?? 2026));
      setEpMulai(det.mulai ? String(det.mulai).slice(0, 10) : "");
      setEpSelesai(det.selesai ? String(det.selesai).slice(0, 10) : "");
      setEpKarakter(det.karakteristik === "TAHUN_JAMAK" ? "TAHUN_JAMAK" : "TAHUN_TUNGGAL");
      setEpSumberId(det.sumber_dana_id ?? "");
      setEpJenisId(det.jenis_kontrak_id ?? "");
      setEpNilai(String(Number(det.nilai_kontrak)));
      setEpFisik(String(Number(det.progres_fisik ?? 0)));
      setEpKeu(String(Number(det.progres_keuangan ?? 0)));
      setEpStatus(det.status ?? "BERJALAN");
      setEpFisikBulan(det.fisik_bulan ?? {});
      setEpKeuBulan(det.keuangan_bulan ?? {});
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function savePaketEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editPaket) return;
    try {
      await apiFetch(`/api/paket/${editPaket.id}`, {
        method: "PATCH",
        body: {
          nama: epNama,
          skpd: epSkpd,
          nomor_kontrak: epNoKontrak || undefined,
          tahun: epTahun ? Number(epTahun) : undefined,
          mulai: epMulai || undefined,
          selesai: epSelesai || undefined,
          karakteristik: epKarakter,
          sumber_dana_id: epSumberId || null,
          jenis_kontrak_id: epJenisId || null,
          nilai_kontrak: Number(epNilai),
          progres_fisik: Number(epFisik),
          progres_keuangan: Number(epKeu),
          fisik_bulan: epFisikBulan,
          keuangan_bulan: epKeuBulan,
          status: epStatus,
        },
      });
      setEditPaket(null);
      await load();
      await swalSuccess("Paket diperbarui.");
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  async function handleImportPaket(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportErrors([]);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("partial", importStrict ? "false" : "true");
    const pid = getActivePetugasId();
    if (pid) fd.append("petugas_id", pid);

    const headers: Record<string, string> = {};
    const csrf = getCookieValue("sipjaki_csrf");
    if (csrf) headers["X-CSRF-Token"] = csrf;

    try {
      const r = await fetch("/api/paket/import", { method: "POST", headers, body: fd });
      const j = await r.json().catch(() => null);
      if (!r.ok) {
        await swalError(j?.error?.message ?? "Impor gagal");
        return;
      }
      const errs = Array.isArray(j?.data?.errors) ? j.data.errors : [];
      setImportErrors(errs);
      await load();
      await swalSuccess(`Impor: ${j?.data?.importedCount ?? 0} masuk, ${errs.length} gagal.`);
    } finally {
      e.target.value = "";
    }
  }

  async function handleImportKecelakaan(e: React.ChangeEvent<HTMLInputElement>) {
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
      const r = await fetch("/api/kecelakaan/import", { method: "POST", headers, body: fd });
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
        await swalSuccess(`Impor kecelakaan: ${j?.data?.importedCount ?? 0} data berhasil masuk.`);
      }
    } finally {
      e.target.value = "";
    }
  }

  async function updateKecelakaanNihil(nihilVal: boolean) {
    const ok = await swalConfirm(
      nihilVal
        ? `Deklarasikan Kecelakaan Nihil untuk tahun ${nihilTahun}?`
        : `Batalkan status Kecelakaan Nihil tahun ${nihilTahun}?`,
      {
        title: nihilVal ? "Deklarasi Kecelakaan Nihil" : "Batalkan Status Nihil",
        confirmText: nihilVal ? "Ya, Deklarasikan" : "Ya, Batalkan",
        danger: !nihilVal,
      }
    );
    if (!ok) return;
    try {
      await apiFetch("/api/admin/master", {
        method: "POST",
        body: {
          type: "UPSERT_TAHUN",
          tahun: nihilTahun,
          aktif: true,
          kecelakaan_nihil: nihilVal,
          kecelakaan_nihil_catatan: nihilVal ? nihilCatatan.trim() || null : null,
        },
      });
      await load();
      await swalSuccess(nihilVal ? `Kecelakaan Nihil ${nihilTahun} dicatat.` : `Status nihil ${nihilTahun} dibatalkan.`);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  const activeNihilRow = tahunList.find((t) => t.tahun === nihilTahun);
  const totalPaket = paketData?.total ?? paketData?.items.length ?? 0;
  const totalPaketPages = Math.max(1, Math.ceil(totalPaket / paketPageSize));
  const objekTotalPages = Math.max(1, Math.ceil(objekTotal / objekPageSize));

  const filteredSdm = sdmList.filter((s) => {
    if (sdmStatusFilter && s.status_verifikasi !== sdmStatusFilter) return false;
    if (sdmSearch.trim()) {
      const q = sdmSearch.trim().toLowerCase();
      if (
        !s.nama.toLowerCase().includes(q) &&
        !s.perusahaan_nama.toLowerCase().includes(q) &&
        !s.jabatan_kerja.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });
  const selectedSdm = selectedSdmId ? sdmList.find((s) => s.id === selectedSdmId) ?? null : null;

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Bagian Data Konstruksi">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "paket"}
          className={`tab-btn ${tab === "paket" ? "active" : ""}`}
          onClick={() => setTab("paket")}
        >
          Data Paket Pekerjaan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "kecelakaan"}
          className={`tab-btn ${tab === "kecelakaan" ? "active" : ""}`}
          onClick={() => setTab("kecelakaan")}
        >
          Data Kecelakaan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "sdm"}
          className={`tab-btn ${tab === "sdm" ? "active" : ""}`}
          onClick={() => setTab("sdm")}
        >
          SDM &amp; Sertifikat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "objek"}
          className={`tab-btn ${tab === "objek" ? "active" : ""}`}
          onClick={() => setTab("objek")}
        >
          Objek Pengawasan
        </button>
      </div>

      {tab === "paket" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {paketData && (
            <div className="grid-cards">
              <StatCard label="Total Paket" value={paketData.kartu.total_paket} />
              <StatCard
                label="Nilai Kontrak"
                value={`Rp ${Number(paketData.kartu.total_nilai_kontrak).toLocaleString("id-ID")}`}
              />
            </div>
          )}

          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari"
                  aria-label="Cari paket pekerjaan"
                  value={paketSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPaketSearch(val);
                    setPaketPage(1);
                    if (paketSearchTimerRef.current) window.clearTimeout(paketSearchTimerRef.current);
                    paketSearchTimerRef.current = window.setTimeout(() => {
                      load(paketTahunFilter, val, 1);
                    }, 300);
                  }}
                />
              </div>
              <AppSelect
                compact
                style={{ width: "135px" }}
                aria-label="Filter tahun paket"
                value={paketTahunFilter}
                onChange={(e) => {
                  const v = e.target.value;
                  setPaketTahunFilter(v);
                  setPaketPage(1);
                  load(v, paketSearch, 1);
                }}
              >
                <option value="">Semua Tahun</option>
                {(tahunList.length > 0 ? tahunList.map((t) => String(t.tahun)) : ["2026", "2025", "2024", "2023", "2022", "2021", "2020"]).map((th) => (
                  <option key={th} value={th}>{th}</option>
                ))}
              </AppSelect>
              <AppSelect
                compact
                style={{ width: "185px" }}
                aria-label="Filter status paket"
                value={paketStatusFilter}
                onChange={(e) => {
                  const v = e.target.value;
                  setPaketStatusFilter(v);
                  setPaketPage(1);
                  load(paketTahunFilter, paketSearch, 1, v, paketSumberFilter, paketJenisFilter, paketKarakterFilter);
                }}
              >
                <option value="">Semua status</option>
                <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
                <option value="TERVERIFIKASI">Terverifikasi</option>
                <option value="DITOLAK">Ditolak</option>
              </AppSelect>
              <AppSelect
                compact
                style={{ width: "175px" }}
                aria-label="Filter sumber dana paket"
                value={paketSumberFilter}
                onChange={(e) => {
                  const v = e.target.value;
                  setPaketSumberFilter(v);
                  setPaketPage(1);
                  load(paketTahunFilter, paketSearch, 1, paketStatusFilter, v, paketJenisFilter, paketKarakterFilter);
                }}
              >
                <option value="">Semua Sumber Dana</option>
                {sumberDanaList.map((sd) => (
                  <option key={sd.id} value={sd.id}>{sd.nama}</option>
                ))}
              </AppSelect>
              <AppSelect
                compact
                style={{ width: "175px" }}
                aria-label="Filter jenis kontrak paket"
                value={paketJenisFilter}
                onChange={(e) => {
                  const v = e.target.value;
                  setPaketJenisFilter(v);
                  setPaketPage(1);
                  load(paketTahunFilter, paketSearch, 1, paketStatusFilter, paketSumberFilter, v, paketKarakterFilter);
                }}
              >
                <option value="">Semua Jenis</option>
                {jenisKontrakList.map((jk) => (
                  <option key={jk.id} value={jk.id}>{jk.nama}</option>
                ))}
              </AppSelect>
              <AppSelect
                compact
                style={{ width: "165px" }}
                aria-label="Filter karakteristik paket"
                value={paketKarakterFilter}
                onChange={(e) => {
                  const v = e.target.value;
                  setPaketKarakterFilter(v);
                  setPaketPage(1);
                  load(paketTahunFilter, paketSearch, 1, paketStatusFilter, paketSumberFilter, paketJenisFilter, v);
                }}
              >
                <option value="">Semua Karakteristik</option>
                <option value="TAHUN_TUNGGAL">Tahun Tunggal</option>
                <option value="TAHUN_JAMAK">Tahun Jamak</option>
              </AppSelect>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setPaketSearch("");
                  setPaketTahunFilter("");
                  setPaketStatusFilter("");
                  setPaketSumberFilter("");
                  setPaketJenisFilter("");
                  setPaketKarakterFilter("");
                  setPaketPage(1);
                  load("", "", 1, "", "", "", "");
                }}
              >
                Reset
              </button>
            </div>
            <div className="filter-toolbar-actions">
              {selectedPaketIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    const ok = await swalConfirm(`Hapus ${selectedPaketIds.length} paket pekerjaan terpilih?`, {
                      title: "Hapus Paket Terpilih",
                      danger: true,
                      confirmText: "Ya, Hapus",
                    });
                    if (!ok) return;
                    try {
                      await Promise.all(selectedPaketIds.map((id) => apiFetch(`/api/paket/${id}`, { method: "DELETE" })));
                      const cnt = selectedPaketIds.length;
                      setSelectedPaketIds([]);
                      await load();
                      await swalSuccess(`${cnt} paket dihapus.`);
                    } catch (err) {
                      await swalError((err as Error).message);
                    }
                  }}
                >
                  Hapus Terpilih ({selectedPaketIds.length})
                </button>
              )}
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddPaket(true)}>
                <Plus size={14} strokeWidth={1.75} />
                <span>Tambah Paket</span>
              </button>
              <a href="/api/paket/template" className="btn btn-secondary btn-sm">Templat</a>
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                <span>Import Excel</span>
                <input type="file" accept=".xlsx" onChange={handleImportPaket} style={{ display: "none" }} />
              </label>
              <label
                title="Ketat: batalkan seluruh impor jika ada 1 baris yang tidak valid"
                style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12.5px", color: "var(--ink-secondary)", cursor: "pointer" }}
              >
                <input type="checkbox" checked={importStrict} onChange={(e) => setImportStrict(e.target.checked)} />
                <span>Ketat</span>
              </label>
              <a href={`/api/export?table=paket&format=xlsx${paketTahunFilter ? `&tahun=${paketTahunFilter}` : ""}`} className="btn btn-secondary btn-sm">XLSX</a>
              <a href={`/api/export?table=paket&format=csv${paketTahunFilter ? `&tahun=${paketTahunFilter}` : ""}`} className="btn btn-secondary btn-sm">CSV</a>
            </div>
          </div>

          {importErrors.length > 0 && (
            <div className="card card-pad" style={{ borderColor: "var(--err-fg)", display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: "13px", color: "var(--err-fg)" }}>Detail Baris Gagal Impor ({importErrors.length})</strong>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setImportErrors([])}>Tutup</button>
              </div>
              <div className="table-wrap" style={{ maxHeight: "180px", overflowY: "auto" }}>
                <table className="table">
                  <thead><tr><th>Baris</th><th>Kolom</th><th>Alasan</th></tr></thead>
                  <tbody>
                    {importErrors.map((er, i) => (
                      <tr key={i}>
                        <td className="mono">{er.row}</td>
                        <td className="mono">{er.column}</td>
                        <td><CompactCell text={er.reason} title="Alasan Gagal Impor" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="table-wrap">
            {!paketData || paketData.items.length === 0 ? (
              <EmptyState text="Belum ada paket pekerjaan." />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua paket non-terverifikasi"
                        checked={
                          paketData.items.some((p) => (p.status_verifikasi ?? "TERVERIFIKASI") !== "TERVERIFIKASI") &&
                          paketData.items
                            .filter((p) => (p.status_verifikasi ?? "TERVERIFIKASI") !== "TERVERIFIKASI")
                            .every((p) => selectedPaketIds.includes(p.id))
                        }
                        onChange={(e) =>
                          setSelectedPaketIds(
                            e.target.checked
                              ? paketData.items
                                  .filter((p) => (p.status_verifikasi ?? "TERVERIFIKASI") !== "TERVERIFIKASI")
                                  .map((p) => p.id)
                              : []
                          )
                        }
                      />
                    </th>
                    <th>Tahun</th>
                    <th>Nama Pekerjaan</th>
                    <th>Nilai Kontrak</th>
                    <th>Progress Fisik (%)</th>
                    <th>Progress Keuangan (%)</th>
                    <th>Pengguna Jasa</th>
                    <th>Penyedia Nama</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {paketData.items.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <input
                          type="checkbox"
                          disabled={(p.status_verifikasi ?? "TERVERIFIKASI") === "TERVERIFIKASI"}
                          aria-label={`Pilih ${p.nama}`}
                          checked={selectedPaketIds.includes(p.id)}
                          onChange={(e) =>
                            setSelectedPaketIds((prev) =>
                              e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)
                            )
                          }
                        />
                      </td>
                      <td className="mono">{p.tahun}</td>
                      <td>
                        <CompactCell
                          text={p.nama}
                          bold
                          title="Detail Paket"
                          details={[
                            { label: "Nama Paket", value: p.nama },
                            { label: "No. Kontrak", value: p.nomor_kontrak, mono: true },
                            { label: "Pengguna Jasa", value: p.skpd },
                            { label: "Penyedia", value: p.penyedia_nama },
                            { label: "Kewenangan", value: p.dalam_kewenangan ? "Dalam Kabupaten" : "Luar" },
                            { label: "Nilai Kontrak", value: `Rp ${Number(p.nilai_kontrak).toLocaleString("id-ID")}`, mono: true },
                            { label: "Progres", value: `Fisik ${p.progres_fisik ?? 0}% · Keuangan ${p.progres_keuangan ?? 0}%`, mono: true },
                          ]}
                        />
                      </td>
                      <td className="mono">
                        Rp {Number(p.nilai_kontrak).toLocaleString("id-ID")}
                      </td>
                      <td className="mono">{p.progres_fisik ?? 0}%</td>
                      <td className="mono">{p.progres_keuangan ?? 0}%</td>
                      <td><CompactCell text={p.skpd} maxWidth="160px" title="Pengguna Jasa" /></td>
                      <td><CompactCell text={p.penyedia_nama} maxWidth="160px" title="Penyedia Nama" /></td>
                      <td>
                        <div className="table-cell-row">
                          <StatusBadge status={p.status_verifikasi ?? "TERVERIFIKASI"} />
                          {p.alasan_tolak && (
                            <DetailIconButton title="Alasan Tolak" items={[{ label: "Alasan", value: p.alasan_tolak }]} />
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="table-actions">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPaketDetail(p.id)}>
                            Ubah
                          </button>
                          {(p.status_verifikasi ?? "TERVERIFIKASI") !== "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Verifikasi paket "${p.nama}"?`, {
                                  title: "Verifikasi Paket",
                                  confirmText: "Ya, Verifikasi",
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/paket/${p.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "TERVERIFIKASI" },
                                  });
                                  await load();
                                  await swalSuccess("Paket pekerjaan diverifikasi.");
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Verifikasi
                            </button>
                          )}
                          {(p.status_verifikasi ?? "TERVERIFIKASI") === "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Batalkan verifikasi paket "${p.nama}"?`, {
                                  title: "Batal Verifikasi Paket",
                                  confirmText: "Ya, Batalkan",
                                  danger: true,
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/paket/${p.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "BATAL_VERIFIKASI" },
                                  });
                                  await load();
                                  await swalSuccess("Verifikasi paket dibatalkan.");
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Batal Verifikasi
                            </button>
                          )}
                          {p.status_verifikasi === "MENUNGGU_VERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                const alasan = await swalPrompt({
                                  title: "Tolak Paket",
                                  inputLabel: "Alasan",
                                  input: "textarea",
                                  minLength: 10,
                                  required: true,
                                  confirmText: "Tolak",
                                });
                                if (!alasan) return;
                                try {
                                  await apiFetch(`/api/paket/${p.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "DITOLAK", alasan },
                                  });
                                  await load();
                                  await swalSuccess("Paket pekerjaan ditolak.");
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Tolak
                            </button>
                          )}
                          {(p.status_verifikasi ?? "TERVERIFIKASI") !== "TERVERIFIKASI" && (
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
                                  await apiFetch(`/api/paket/${p.id}`, { method: "DELETE" });
                                  await load();
                                  await swalSuccess("Paket dihapus.");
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

          {totalPaket > 0 && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12.5px", color: "var(--ink-muted)" }}>
              <span className="mono">Hal {paketPage}/{totalPaketPages} ({totalPaket} paket)</span>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={paketPage <= 1}
                  onClick={() => {
                    const next = Math.max(1, paketPage - 1);
                    setPaketPage(next);
                    load(paketTahunFilter, paketSearch, next);
                  }}
                >
                  <ChevronLeft size={14} strokeWidth={1.75} />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={paketPage >= totalPaketPages}
                  onClick={() => {
                    const next = Math.min(totalPaketPages, paketPage + 1);
                    setPaketPage(next);
                    load(paketTahunFilter, paketSearch, next);
                  }}
                >
                  <span>Berikutnya</span>
                  <ChevronRight size={14} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {(tab as string) === "sdm" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari"
                  aria-label="Cari tenaga konstruksi"
                  value={sdmSearch}
                  onChange={(e) => setSdmSearch(e.target.value)}
                />
              </div>
              <AppSelect
                compact
                aria-label="Filter status SDM"
                style={{ width: "195px" }}
                value={sdmStatusFilter}
                onChange={(e) => setSdmStatusFilter(e.target.value)}
              >
                <option value="">Semua status</option>
                <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
                <option value="TERVERIFIKASI">Terverifikasi</option>
                <option value="DITOLAK">Ditolak</option>
              </AppSelect>
            </div>
            <div className="filter-toolbar-actions">
              <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
                {filteredSdm.length} SDM
              </span>
              {selectedSdmIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    const ok = await swalConfirm(`Hapus ${selectedSdmIds.length} data SDM terpilih?`, {
                      title: "Hapus SDM Terpilih",
                      danger: true,
                      confirmText: "Ya, Hapus",
                    });
                    if (!ok) return;
                    try {
                      await Promise.all(selectedSdmIds.map((id) => apiFetch(`/api/sdm/${id}`, { method: "DELETE" })));
                      const cnt = selectedSdmIds.length;
                      setSelectedSdmIds([]);
                      await load();
                      await swalSuccess(`${cnt} data SDM dihapus.`);
                    } catch (err) {
                      await swalError((err as Error).message);
                    }
                  }}
                >
                  Hapus Terpilih ({selectedSdmIds.length})
                </button>
              )}
              <a href="/api/export?table=sdm&format=xlsx" className="btn btn-secondary btn-sm">XLSX</a>
              <a href="/api/export?table=sdm&format=csv" className="btn btn-secondary btn-sm">CSV</a>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddSdm(true)}>
                <Plus size={14} strokeWidth={1.75} />
                <span>Tambah SDM</span>
              </button>
            </div>
          </div>

          <div className="table-wrap">
            {filteredSdm.length === 0 ? (
              <EmptyState text="Belum ada data tenaga konstruksi yang sesuai." />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua SDM"
                        checked={filteredSdm.length > 0 && filteredSdm.every((s) => selectedSdmIds.includes(s.id))}
                        onChange={(e) => setSelectedSdmIds(e.target.checked ? filteredSdm.map((s) => s.id) : [])}
                      />
                    </th>
                    <th>Nama SDM</th>
                    <th>Perusahaan</th>
                    <th>Jabatan</th>
                    <th>Sertifikat</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSdm.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${s.nama}`}
                          checked={selectedSdmIds.includes(s.id)}
                          onChange={(e) =>
                            setSelectedSdmIds((prev) =>
                              e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id)
                            )
                          }
                        />
                      </td>
                      <td>
                        <CompactCell
                          text={s.nama}
                          bold
                          title="Detail SDM"
                          details={[
                            { label: "Nama", value: s.nama },
                            { label: "NIK", value: s.nik_masked, mono: true },
                            { label: "Perusahaan", value: s.perusahaan_nama },
                            { label: "Jabatan", value: s.jabatan_kerja },
                            { label: "Pendidikan", value: s.pendidikan },
                            { label: "Telepon", value: s.telepon, mono: true },
                          ]}
                        />
                      </td>
                      <td><CompactCell text={s.perusahaan_nama} maxWidth="160px" title="Perusahaan" /></td>
                      <td><CompactCell text={s.jabatan_kerja} maxWidth="150px" title="Jabatan" /></td>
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
                            className="btn btn-secondary btn-sm"
                            onClick={() => setSelectedSdmId(s.id)}
                          >
                            Sertifikat
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditSdmTarget(s)}
                          >
                            Ubah
                          </button>
                          {s.status_verifikasi !== "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Verifikasi data SDM "${s.nama}"?`, {
                                  title: "Verifikasi SDM",
                                  confirmText: "Ya, Verifikasi",
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/sdm/${s.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "TERVERIFIKASI" },
                                  });
                                  await load();
                                  await swalSuccess(`SDM ${s.nama} diverifikasi.`);
                                } catch (err) {
                                  await swalError((err as Error).message);
                                }
                              }}
                            >
                              Verifikasi
                            </button>
                          )}
                          {s.status_verifikasi === "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Batalkan verifikasi SDM "${s.nama}"?`, {
                                  title: "Batal Verifikasi SDM",
                                  confirmText: "Ya, Batalkan",
                                  danger: true,
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/sdm/${s.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "BATAL_VERIFIKASI" },
                                  });
                                  await load();
                                  await swalSuccess(`Verifikasi SDM ${s.nama} dibatalkan.`);
                                } catch (err) {
                                  await swalError((err as Error).message);
                                }
                              }}
                            >
                              Batal Verifikasi
                            </button>
                          )}
                          {s.status_verifikasi === "MENUNGGU_VERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                const alasan = await swalPrompt({
                                  title: "Tolak Data SDM",
                                  inputLabel: "Alasan",
                                  input: "textarea",
                                  minLength: 10,
                                  required: true,
                                  confirmText: "Tolak",
                                });
                                if (!alasan) return;
                                try {
                                  await apiFetch(`/api/sdm/${s.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "DITOLAK", alasan },
                                  });
                                  await load();
                                  await swalSuccess("Data SDM ditolak.");
                                } catch (err) {
                                  await swalError((err as Error).message);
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
                              const ok = await swalConfirm(`Hapus data SDM "${s.nama}" beserta sertifikatnya?`, {
                                title: "Hapus Data SDM",
                                danger: true,
                                confirmText: "Ya, Hapus",
                              });
                              if (!ok) return;
                              try {
                                await apiFetch(`/api/sdm/${s.id}`, { method: "DELETE" });
                                await load();
                                await swalSuccess(`SDM ${s.nama} dihapus.`);
                              } catch (err) {
                                await swalError((err as Error).message);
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

      {(tab as string) === "objek" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari"
                  aria-label="Cari objek pengawasan"
                  value={objekSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setObjekSearch(val);
                    setObjekPage(1);
                    loadObjek(1, val, objekTipe).catch((err) => swalError((err as Error).message));
                  }}
                />
              </div>
              <AppSelect
                compact
                aria-label="Filter tipe objek"
                style={{ width: "155px" }}
                value={objekTipe}
                onChange={(e) => {
                  const val = e.target.value;
                  setObjekTipe(val);
                  setObjekPage(1);
                  loadObjek(1, objekSearch, val).catch((err) => swalError((err as Error).message));
                }}
              >
                <option value="">Semua tipe</option>
                <option value="USAHA">Usaha</option>
                <option value="PAKET">Paket</option>
                <option value="BANGUNAN">Bangunan</option>
              </AppSelect>
              <AppSelect
                compact
                aria-label="Filter status objek"
                style={{ width: "185px" }}
                value={objekStatusFilter}
                onChange={(e) => setObjekStatusFilter(e.target.value)}
              >
                <option value="">Semua status</option>
                <option value="DRAFT">Draf</option>
                <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
                <option value="TERVERIFIKASI">Terverifikasi</option>
                <option value="DITOLAK">Ditolak</option>
              </AppSelect>
            </div>
            <div className="filter-toolbar-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowNewObjek(true)}>
                <Plus size={14} strokeWidth={1.75} />
                <span>Tambah Objek</span>
              </button>
              <a href="/api/export?table=objek&format=xlsx" className="btn btn-secondary btn-sm">XLSX</a>
              <a href="/api/export?table=objek&format=csv" className="btn btn-secondary btn-sm">CSV</a>
            </div>
          </div>

          <div className="table-wrap">
            {(() => {
              const filteredObjek = objekList.filter((o) => !objekStatusFilter || o.status_verifikasi === objekStatusFilter);
              if (filteredObjek.length === 0) {
                return <EmptyState text="Belum ada objek pengawasan." />;
              }
              return (
              <table className="table">
                <thead>
                  <tr><th>Tipe</th><th>Nama</th><th>Kewenangan</th><th>Status</th><th>Aksi</th></tr>
                </thead>
                <tbody>
                  {filteredObjek.map((o) => (
                    <tr key={o.id}>
                      <td className="mono">{o.tipe}</td>
                      <td>
                        <CompactCell
                          text={o.nama}
                          bold
                          title="Detail Objek"
                          details={[
                            { label: "Nama", value: o.nama },
                            { label: "Tipe", value: o.tipe, mono: true },
                            { label: "Lokasi", value: o.lokasi },
                            { label: "Kewenangan", value: o.dalam_kewenangan ? "Kabupaten" : "Luar" },
                          ]}
                        />
                      </td>
                      <td>{o.dalam_kewenangan ? "Kabupaten" : "Luar"}</td>
                      <td><StatusBadge status={o.status_verifikasi} /></td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              try {
                                const det = await apiFetch<ObjekDetail>(`/api/objek/${o.id}`);
                                setDetailObjek(det);
                                setEditObjNama(det.nama);
                                setEditObjLok(det.lokasi ?? "");
                                setEditObjKoor(det.koordinat ?? "");
                              } catch (e2) {
                                await swalError((e2 as Error).message);
                              }
                            }}
                          >
                            Detail
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              const alasan = await swalPrompt({
                                title: "Ubah Kewenangan",
                                inputLabel: "Alasan",
                                input: "textarea",
                                minLength: 10,
                                required: true,
                              });
                              if (!alasan) return;
                              try {
                                await apiFetch(`/api/objek/${o.id}/kewenangan`, {
                                  method: "PATCH",
                                  body: { dalam_kewenangan: !o.dalam_kewenangan, alasan_override: alasan },
                                });
                                await loadObjek();
                                await swalSuccess("Kewenangan objek diperbarui.");
                              } catch (e2) {
                                await swalError((e2 as Error).message);
                              }
                            }}
                          >
                            Kewenangan
                          </button>
                          {o.status_verifikasi !== "TERVERIFIKASI" && (
                            <>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={async () => {
                                  const ok = await swalConfirm(`Verifikasi objek "${o.nama}"?`, {
                                    title: "Verifikasi Objek",
                                    confirmText: "Ya, Verifikasi",
                                  });
                                  if (!ok) return;
                                  try {
                                    await apiFetch(`/api/objek/${o.id}/verify`, {
                                      method: "POST",
                                      body: { keputusan: "TERVERIFIKASI" },
                                    });
                                    await loadObjek();
                                    await swalSuccess("Objek diverifikasi.");
                                  } catch (e2) {
                                    await swalError((e2 as Error).message);
                                  }
                                }}
                              >
                                Verifikasi
                              </button>
                              {o.status_verifikasi === "MENUNGGU_VERIFIKASI" && (
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={async () => {
                                    const alasan = await swalPrompt({
                                      title: "Tolak Objek",
                                      inputLabel: "Alasan",
                                      input: "textarea",
                                      minLength: 10,
                                      required: true,
                                      confirmText: "Tolak",
                                    });
                                    if (!alasan) return;
                                    try {
                                      await apiFetch(`/api/objek/${o.id}/verify`, {
                                        method: "POST",
                                        body: { keputusan: "DITOLAK", alasan },
                                      });
                                      await loadObjek();
                                      await swalSuccess("Objek ditolak.");
                                    } catch (e2) {
                                      await swalError((e2 as Error).message);
                                    }
                                  }}
                                >
                                  Tolak
                                </button>
                              )}
                            </>
                          )}
                          {o.status_verifikasi === "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Batalkan verifikasi objek "${o.nama}"?`, {
                                  title: "Batal Verifikasi Objek",
                                  confirmText: "Ya, Batalkan",
                                  danger: true,
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/objek/${o.id}/verify`, {
                                    method: "POST",
                                    body: { keputusan: "BATAL_VERIFIKASI" },
                                  });
                                  await loadObjek();
                                  await swalSuccess("Verifikasi objek dibatalkan.");
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Batal Verifikasi
                            </button>
                          )}
                          {o.status_verifikasi !== "TERVERIFIKASI" && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Hapus objek "${o.nama}"?`, {
                                  danger: true,
                                  confirmText: "Hapus",
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/objek/${o.id}`, { method: "DELETE" });
                                  await loadObjek();
                                  await swalSuccess("Objek dihapus.");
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
              );
            })()}
          </div>

          {objekTotal > 0 && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12.5px", color: "var(--ink-muted)" }}>
              <span className="mono">Hal {objekPage}/{objekTotalPages} ({objekTotal} objek)</span>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={objekPage <= 1}
                  onClick={() => {
                    const next = Math.max(1, objekPage - 1);
                    setObjekPage(next);
                    loadObjek(next, objekSearch, objekTipe).catch((err) => swalError((err as Error).message));
                  }}
                >
                  <ChevronLeft size={14} strokeWidth={1.75} />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={objekPage >= objekTotalPages}
                  onClick={() => {
                    const next = Math.min(objekTotalPages, objekPage + 1);
                    setObjekPage(next);
                    loadObjek(next, objekSearch, objekTipe).catch((err) => swalError((err as Error).message));
                  }}
                >
                  <span>Berikutnya</span>
                  <ChevronRight size={14} strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "kecelakaan" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {kecData && (
            <div className="grid-cards">
              <StatCard label="Total Kejadian" value={kecData.kartu.total_kejadian} />
              <StatCard label="Tahun Berjalan" value={kecData.kartu.kejadian_tahun_berjalan} />
            </div>
          )}

          <div className="card card-pad" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: "10px", flexWrap: "wrap", flex: 1 }}>
              <div style={{ width: "110px" }}>
                <label className="label" htmlFor="nihil-thn">Tahun</label>
                <YearSelect
                  id="nihil-thn"
                  value={nihilTahun}
                  onChangeYear={(y) => setNihilTahun(Number(y))}
                />
              </div>
              <div style={{ flex: 1, minWidth: "200px" }}>
                <label className="label" htmlFor="nihil-cat">Catatan Deklarasi Nihil</label>
                <input
                  id="nihil-cat"
                  className="input"
                  placeholder="Catatan"
                  value={nihilCatatan}
                  onChange={(e) => setNihilCatatan(e.target.value)}
                />
              </div>
              {activeNihilRow?.kecelakaan_nihil && (
                <div style={{ display: "flex", alignItems: "center", gap: "6px", height: "38px" }}>
                  <StatusBadge status="TERVERIFIKASI" />
                  {activeNihilRow.kecelakaan_nihil_at && (
                    <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                      {String(activeNihilRow.kecelakaan_nihil_at).slice(0, 10)}
                    </span>
                  )}
                </div>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => updateKecelakaanNihil(true)}>
                Deklarasi Nihil
              </button>
              {activeNihilRow?.kecelakaan_nihil && (
                <button type="button" className="btn btn-danger btn-sm" onClick={() => updateKecelakaanNihil(false)}>
                  Batalkan Nihil
                </button>
              )}
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              <div className="filter-search-wrap" style={{ minWidth: "200px" }}>
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari"
                  aria-label="Cari kecelakaan konstruksi"
                  value={kecSearch}
                  onChange={(e) => setKecSearch(e.target.value)}
                />
              </div>
              <AppSelect
                compact
                style={{ width: "130px" }}
                aria-label="Filter tahun kecelakaan"
                value={kecTahunFilter}
                onChange={(e) => setKecTahunFilter(e.target.value)}
              >
                <option value="">Semua Tahun</option>
                {(tahunList.length > 0 ? tahunList.map((t) => String(t.tahun)) : ["2026", "2025", "2024", "2023", "2022", "2021", "2020"]).map((th) => (
                  <option key={th} value={th}>{th}</option>
                ))}
              </AppSelect>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setKecSearch("");
                  setKecTahunFilter("");
                }}
              >
                Reset
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEditKecId(null);
                  setKecPaketId("");
                  setKecLokasi("");
                  setKecWaktu(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
                  setKecDesk("");
                  setKecMasalah("");
                  setKecMeninggal(0);
                  setKecLuka(0);
                  setKecRugi("0");
                  setShowAddKec(true);
                }}
              >
                <Plus size={14} strokeWidth={1.75} />
                <span>Tambah Data</span>
              </button>
              <a href="/api/kecelakaan/template" className="btn btn-secondary btn-sm">Templat</a>
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                <span>Import Excel</span>
                <input type="file" accept=".xlsx" onChange={handleImportKecelakaan} style={{ display: "none" }} />
              </label>
              <a href="/api/export?table=kecelakaan&format=xlsx" className="btn btn-secondary btn-sm">XLSX</a>
              <a href="/api/export?table=kecelakaan&format=csv" className="btn btn-secondary btn-sm">CSV</a>
            </div>
          </div>

          <div className="table-wrap">
            {(() => {
              const filteredKec = (kecData?.items ?? []).filter((k) => {
                if (kecTahunFilter && !k.waktu.startsWith(kecTahunFilter)) return false;
                const q = kecSearch.trim().toLowerCase();
                if (!q) return true;
                return k.paket_nama.toLowerCase().includes(q) || k.lokasi.toLowerCase().includes(q);
              });
              if (filteredKec.length === 0) {
                return <EmptyState text="Belum ada catatan kecelakaan konstruksi." />;
              }
              return (
              <table className="table">
                <thead>
                  <tr>
                    <th>Pekerjaan</th>
                    <th>Lokasi</th>
                    <th>Waktu</th>
                    <th>Deskripsi</th>
                    <th>Kerugian</th>
                    <th>Masalah</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredKec.map((k) => (
                    <tr key={k.id}>
                      <td>
                        <CompactCell
                          text={k.paket_nama}
                          bold
                          title="Detail Kecelakaan"
                          details={[
                            { label: "Paket", value: k.paket_nama },
                            { label: "Lokasi", value: k.lokasi },
                            { label: "Kronologi", value: k.deskripsi },
                            { label: "Masalah", value: k.masalah },
                            { label: "Korban Meninggal", value: String(k.korban_meninggal), mono: true },
                            { label: "Korban Luka", value: String(k.korban_luka), mono: true },
                            { label: "Kerugian", value: `Rp ${Number(k.kerugian_rupiah).toLocaleString("id-ID")}`, mono: true },
                          ]}
                        />
                      </td>
                      <td><CompactCell text={k.lokasi} maxWidth="160px" title="Lokasi" /></td>
                      <td className="mono">{k.waktu.slice(0, 10)}</td>
                      <td><CompactCell text={k.deskripsi} maxWidth="180px" title="Deskripsi" /></td>
                      <td className="mono">
                        Rp {Number(k.kerugian_rupiah).toLocaleString("id-ID")}
                      </td>
                      <td><CompactCell text={k.masalah ?? "-"} maxWidth="150px" title="Masalah" /></td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditKecId(k.id);
                              setKecPaketId(k.paket_id);
                              setKecLokasi(k.lokasi);
                              setKecWaktu(
                                new Intl.DateTimeFormat("sv-SE", {
                                  timeZone: "Asia/Jakarta",
                                  year: "numeric",
                                  month: "2-digit",
                                  day: "2-digit",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  hour12: false,
                                })
                                  .format(new Date(k.waktu))
                                  .replace(" ", "T")
                              );
                              setKecDesk(k.deskripsi);
                              setKecMasalah(k.masalah ?? "");
                              setKecMeninggal(k.korban_meninggal);
                              setKecLuka(k.korban_luka);
                              setKecRugi(String(k.kerugian_rupiah));
                              setShowAddKec(true);
                            }}
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              const ok = await swalConfirm(`Hapus catatan kecelakaan pada paket "${k.paket_nama}"?`, {
                                danger: true,
                                confirmText: "Ya, Hapus",
                              });
                              if (!ok) return;
                              try {
                                await apiFetch(`/api/kecelakaan/${k.id}`, { method: "DELETE" });
                                await load();
                                await swalSuccess("Catatan kecelakaan dihapus.");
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
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal Tambah Paket */}
      <HeroModal
        isOpen={showAddPaket}
        onOpenChange={setShowAddPaket}
        title="Tambah Paket Pekerjaan"
        subtitle="Masukkan kontrak baru secara manual. Gunakan Impor Excel di toolbar untuk unggah massal."
        size="lg"
        maxWidth="820px"
      >
        <form onSubmit={createPaketManual} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="pk-nama">Nama Paket *</label>
              <input id="pk-nama" className="input" required minLength={3} value={pkNama} onChange={(e) => setPkNama(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="pk-no">No. Kontrak *</label>
              <input id="pk-no" className="input mono" required minLength={3} value={pkNoKontrak} onChange={(e) => setPkNoKontrak(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="pk-skpd">SKPD *</label>
              <input id="pk-skpd" className="input" required value={pkSkpd} onChange={(e) => setPkSkpd(e.target.value)} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: "10px" }}>
              <div>
                <label className="label" htmlFor="pk-thn">Tahun *</label>
                <YearSelect id="pk-thn" required value={pkTahun} onChangeYear={(y) => setPkTahun(Number(y))} />
              </div>
              <div>
                <label className="label" htmlFor="pk-nil">Nilai Kontrak (Rp) *</label>
                <CurrencyInput id="pk-nil" minValue={1} required value={pkNilai} onValueChange={(d) => setPkNilai(d ? Number(d) : 0)} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="pk-kar">Karakteristik *</label>
              <AppSelect id="pk-kar" required value={pkKarakter} onChange={(e) => setPkKarakter(e.target.value as "TAHUN_TUNGGAL" | "TAHUN_JAMAK")}>
                <option value="TAHUN_TUNGGAL">Tahun Tunggal</option>
                <option value="TAHUN_JAMAK">Tahun Jamak</option>
              </AppSelect>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label className="label" htmlFor="pk-mulai">Tanggal Mulai *</label>
                <input id="pk-mulai" type="date" className="input mono" required value={pkMulai} onChange={(e) => setPkMulai(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="pk-selesai">Tanggal Selesai *</label>
                <input id="pk-selesai" type="date" className="input mono" required value={pkSelesai} onChange={(e) => setPkSelesai(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="pk-sumber">Sumber Dana *</label>
              <SumberDanaField
                id="pk-sumber"
                required
                value={pkSumberId}
                onChange={setPkSumberId}
                items={sumberDanaList}
                onCreated={(created) =>
                  setSumberDanaList((prev) =>
                    prev.some((x) => x.id === created.id)
                      ? prev.map((x) => (x.id === created.id ? created : x))
                      : [...prev, created]
                  )
                }
              />
            </div>
            <div>
              <label className="label" htmlFor="pk-jenis">Jenis Kontrak *</label>
              <AppSelect id="pk-jenis" required value={pkJenisId} onChange={(e) => setPkJenisId(e.target.value)}>
                <option value="">Pilih jenis kontrak</option>
                {jenisKontrakList.map((j) => (
                  <option key={j.id} value={j.id}>{j.nama}</option>
                ))}
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="pk-fis">Progres Fisik (%)</label>
              <input id="pk-fis" type="number" min={0} max={100} className="input mono" value={pkFisik} onChange={(e) => setPkFisik(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="pk-keu">Progres Keuangan (%)</label>
              <input id="pk-keu" type="number" min={0} max={100} className="input mono" value={pkKeu} onChange={(e) => setPkKeu(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="pk-pid">Penyedia (Rekanan)</label>
            <AppSelect id="pk-pid" value={pkPenyediaId} onChange={(e) => setPkPenyediaId(e.target.value)}>
              <option value="">Input Penyedia Manual</option>
              {rekananList.map((r) => (
                <option key={r.id} value={r.id}>{r.nama} ({r.nib ?? "-"})</option>
              ))}
            </AppSelect>
          </div>
          {!pkPenyediaId && (
            <div className="grid-2">
              <div>
                <label className="label" htmlFor="pk-pen">Nama Penyedia *</label>
                <input id="pk-pen" className="input" required value={pkPenyediaNama} onChange={(e) => setPkPenyediaNama(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="pk-nib">NIB Penyedia *</label>
                <input id="pk-nib" className="input mono" required minLength={5} value={pkPenyediaNib} onChange={(e) => setPkPenyediaNib(e.target.value)} />
              </div>
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowAddPaket(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan Paket</button>
          </div>
        </form>
      </HeroModal>

      {/* Modal Edit Paket */}
      <HeroModal
        isOpen={Boolean(editPaket)}
        onOpenChange={(open) => { if (!open) setEditPaket(null); }}
        title={editPaket ? `Ubah Paket — ${editPaket.nomor_kontrak}` : "Ubah Paket"}
        subtitle={
          editPaket
            ? `${editPaket.sumber_dana_nama} · ${editPaket.jenis_kontrak_nama} · ${String(editPaket.mulai).slice(0, 10)} s.d. ${String(editPaket.selesai).slice(0, 10)}`
            : undefined
        }
        size="lg"
        maxWidth="860px"
      >
        {editPaket && (
          <form onSubmit={savePaketEdit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div className="grid-2">
              <div>
                <label className="label" htmlFor="ep-nm">Nama Paket *</label>
                <input id="ep-nm" className="input" required minLength={3} value={epNama} onChange={(e) => setEpNama(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="ep-no">Nomor Kontrak *</label>
                <input id="ep-no" className="input mono" required minLength={3} value={epNoKontrak} onChange={(e) => setEpNoKontrak(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="ep-thn">Tahun Anggaran *</label>
                <YearSelect id="ep-thn" required value={epTahun} onChangeYear={setEpTahun} />
              </div>
              <div>
                <label className="label" htmlFor="ep-skpd">SKPD *</label>
                <input id="ep-skpd" className="input" required value={epSkpd} onChange={(e) => setEpSkpd(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="ep-mul">Tanggal Mulai *</label>
                <input id="ep-mul" type="date" className="input mono" required value={epMulai} onChange={(e) => setEpMulai(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="ep-sel">Tanggal Selesai *</label>
                <input id="ep-sel" type="date" className="input mono" required value={epSelesai} onChange={(e) => setEpSelesai(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="ep-kar">Karakteristik *</label>
                <AppSelect id="ep-kar" required value={epKarakter} onChange={(e) => setEpKarakter(e.target.value as "TAHUN_TUNGGAL" | "TAHUN_JAMAK")}>
                  <option value="TAHUN_TUNGGAL">Tahun Tunggal</option>
                  <option value="TAHUN_JAMAK">Tahun Jamak</option>
                </AppSelect>
              </div>
              <div>
                <label className="label" htmlFor="ep-sumber">Sumber Dana</label>
                <SumberDanaField
                  id="ep-sumber"
                  value={epSumberId}
                  onChange={setEpSumberId}
                  items={sumberDanaList}
                  onCreated={(created) =>
                    setSumberDanaList((prev) =>
                      prev.some((x) => x.id === created.id)
                        ? prev.map((x) => (x.id === created.id ? created : x))
                        : [...prev, created]
                    )
                  }
                />
              </div>
              <div>
                <label className="label" htmlFor="ep-jenis">Jenis Kontrak</label>
                <AppSelect id="ep-jenis" value={epJenisId} onChange={(e) => setEpJenisId(e.target.value)}>
                  <option value="">Pilih jenis kontrak</option>
                  {jenisKontrakList.map((j) => (
                    <option key={j.id} value={j.id}>{j.nama}</option>
                  ))}
                </AppSelect>
              </div>
              <div>
                <label className="label" htmlFor="ep-nil">Nilai Kontrak (Rp) *</label>
                <CurrencyInput id="ep-nil" minValue={1} required value={epNilai} onValueChange={setEpNilai} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
                <div>
                  <label className="label" htmlFor="ep-fis">Fisik (%)</label>
                  <input id="ep-fis" type="number" min={0} max={100} className="input mono" value={epFisik} onChange={(e) => setEpFisik(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ep-keu">Keuangan (%)</label>
                  <input id="ep-keu" type="number" min={0} max={100} className="input mono" value={epKeu} onChange={(e) => setEpKeu(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ep-st">Status Pelaksanaan</label>
                  <AppSelect id="ep-st" value={epStatus} onChange={(e) => setEpStatus(e.target.value)}>
                    <option value="BERJALAN">Berjalan</option>
                    <option value="SELESAI">Selesai</option>
                    <option value="DIHENTIKAN">Dihentikan</option>
                  </AppSelect>
                </div>
              </div>
            </div>

            <div>
              <div className="label" style={{ marginBottom: "6px" }}>Progres Bulanan Fisik &amp; Keuangan (%)</div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Bulan</th>
                      {MONTH_NAMES.map((mn) => (
                        <th key={mn} className="mono" style={{ textAlign: "center" }}>{mn}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ fontWeight: 500, fontSize: "12.5px" }}>Fisik %</td>
                      {MONTHS_12.map((m, idx) => (
                        <td key={m} style={{ padding: "4px" }}>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            className="input mono"
                            style={{ padding: "4px 6px", fontSize: "12px", textAlign: "center" }}
                            aria-label={`Fisik ${MONTH_NAMES[idx]}`}
                            value={epFisikBulan[m] ?? ""}
                            onChange={(e) =>
                              setEpFisikBulan((prev) => ({ ...prev, [m]: Number(e.target.value || 0) }))
                            }
                          />
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td style={{ fontWeight: 500, fontSize: "12.5px" }}>Keu %</td>
                      {MONTHS_12.map((m, idx) => (
                        <td key={m} style={{ padding: "4px" }}>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            className="input mono"
                            style={{ padding: "4px 6px", fontSize: "12px", textAlign: "center" }}
                            aria-label={`Keuangan ${MONTH_NAMES[idx]}`}
                            value={epKeuBulan[m] ?? ""}
                            onChange={(e) =>
                              setEpKeuBulan((prev) => ({ ...prev, [m]: Number(e.target.value || 0) }))
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditPaket(null)}>Batal</button>
              <button type="submit" className="btn btn-primary">Simpan Perubahan</button>
            </div>
          </form>
        )}
      </HeroModal>

      {/* Modal Tambah SDM */}
      <HeroModal
        isOpen={showAddSdm}
        onOpenChange={setShowAddSdm}
        title="Tambah Tenaga Konstruksi (SDM)"
        subtitle="SDM yang ditambahkan oleh Admin langsung berstatus Terverifikasi."
        size="lg"
        maxWidth="720px"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch("/api/sdm", {
                method: "POST",
                body: {
                  pemohon_id: sdmPemohonId,
                  nama: sdmNama,
                  nik: sdmNik.trim() || null,
                  jenis_kelamin: sdmJk,
                  jabatan_kerja: sdmJabatan,
                  pendidikan: sdmPendidikan.trim() || null,
                  telepon: sdmTelepon.trim() || null,
                },
              });
              setSdmNama("");
              setSdmNik("");
              setSdmJabatan("");
              setSdmPendidikan("");
              setSdmTelepon("");
              setShowAddSdm(false);
              await load();
              await swalSuccess("SDM ditambahkan (Terverifikasi otomatis).");
            } catch (err) {
              await swalError((err as Error).message);
            }
          }}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="asdm-per">Perusahaan Rekanan *</label>
              <AppSelect id="asdm-per" required value={sdmPemohonId} onChange={(e) => setSdmPemohonId(e.target.value)}>
                <option value="">Pilih perusahaan...</option>
                {rekananList.map((r) => (
                  <option key={r.id} value={r.id}>{r.nama} ({r.nib ?? "-"})</option>
                ))}
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="asdm-nm">Nama SDM *</label>
              <input id="asdm-nm" className="input" placeholder="Nama" required value={sdmNama} onChange={(e) => setSdmNama(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="asdm-nik">NIK</label>
              <input id="asdm-nik" className="input mono" placeholder="NIK" minLength={16} maxLength={20} value={sdmNik} onChange={(e) => setSdmNik(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="asdm-jk">Jenis Kelamin</label>
              <AppSelect id="asdm-jk" value={sdmJk} onChange={(e) => setSdmJk(e.target.value as "L" | "P")}>
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="asdm-jb">Jabatan / Keahlian *</label>
              <input id="asdm-jb" className="input" placeholder="Jabatan" required value={sdmJabatan} onChange={(e) => setSdmJabatan(e.target.value)} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <div>
                <label className="label" htmlFor="asdm-pd">Pendidikan</label>
                <input id="asdm-pd" className="input" placeholder="Pendidikan" value={sdmPendidikan} onChange={(e) => setSdmPendidikan(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="asdm-tl">Telepon</label>
                <input id="asdm-tl" className="input mono" placeholder="08..." value={sdmTelepon} onChange={(e) => setSdmTelepon(e.target.value)} />
              </div>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowAddSdm(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan SDM</button>
          </div>
        </form>
      </HeroModal>

      {/* Modal Kelola Sertifikat SDM */}
      <HeroModal
        isOpen={Boolean(selectedSdm)}
        onOpenChange={(open) => { if (!open) setSelectedSdmId(null); }}
        title={selectedSdm ? `Sertifikat — ${selectedSdm.nama}` : "Sertifikat SDM"}
        subtitle={selectedSdm ? selectedSdm.perusahaan_nama : undefined}
        size="lg"
      >
        {selectedSdm && (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch("/api/sdm/sertifikat", {
                    method: "POST",
                    body: {
                      sdm_id: selectedSdm.id,
                      jenis_sertifikat: admCertJenis,
                      nomor_sertifikat: admCertNo,
                      klasifikasi: admCertKlas,
                      jenjang: admCertJenjang.trim() || null,
                      tanggal_berlaku: admCertBerlaku || null,
                      file_id: admCertFile?.id ?? null,
                    },
                  });
                  setAdmCertNo("");
                  setAdmCertKlas("");
                  setAdmCertJenjang("");
                  setAdmCertBerlaku("");
                  setAdmCertFile(null);
                  await load();
                  await swalSuccess("Sertifikat ditambahkan (Terverifikasi otomatis).");
                } catch (err) {
                  await swalError((err as Error).message);
                }
              }}
              style={{ display: "flex", flexDirection: "column", gap: "10px", paddingBottom: "12px", borderBottom: "1px solid var(--border)" }}
            >
              <div className="grid-3">
                <div>
                  <label className="label" htmlFor="ac-jns">Jenis Sertifikat</label>
                  <AppSelect id="ac-jns" value={admCertJenis} onChange={(e) => setAdmCertJenis(e.target.value as typeof admCertJenis)}>
                    <option value="SKK">SKK</option>
                    <option value="SKA">SKA</option>
                    <option value="SKT">SKT</option>
                    <option value="LAINNYA">Lainnya</option>
                  </AppSelect>
                </div>
                <div>
                  <label className="label" htmlFor="ac-no">Nomor Sertifikat *</label>
                  <input id="ac-no" className="input mono" placeholder="Nomor" required value={admCertNo} onChange={(e) => setAdmCertNo(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ac-kls">Klasifikasi *</label>
                  <input id="ac-kls" className="input" placeholder="Klasifikasi" required value={admCertKlas} onChange={(e) => setAdmCertKlas(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ac-jen">Jenjang</label>
                  <input id="ac-jen" className="input" placeholder="Jenjang" value={admCertJenjang} onChange={(e) => setAdmCertJenjang(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="ac-tb">Berlaku Sampai</label>
                  <input id="ac-tb" type="date" className="input mono" value={admCertBerlaku} onChange={(e) => setAdmCertBerlaku(e.target.value)} />
                </div>
                <FileUploadInput label="Berkas Sertifikat" uploadedFile={admCertFile} onUploaded={setAdmCertFile} onUploadFn={uploadFile} />
              </div>
              <div>
                <button type="submit" className="btn btn-primary btn-sm">Tambah Sertifikat</button>
              </div>
            </form>

            <div className="table-wrap">
              {selectedSdm.sertifikat.length === 0 ? (
                <EmptyState text="Belum ada sertifikat untuk SDM ini." />
              ) : (
                <table className="table">
                  <thead>
                    <tr><th>Jenis</th><th>Nomor</th><th>Klasifikasi</th><th>Berlaku</th><th>Berkas</th><th>Status</th><th>Aksi</th></tr>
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
                              <DetailIconButton title="Alasan Tolak" items={[{ label: "Alasan", value: c.alasan_tolak }]} />
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="table-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setEditCertTarget(c)}
                            >
                              Ubah
                            </button>
                            {c.status_verifikasi !== "TERVERIFIKASI" && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={async () => {
                                  const ok = await swalConfirm(`Verifikasi sertifikat "${c.nomor_sertifikat}"?`, {
                                    title: "Verifikasi Sertifikat",
                                    confirmText: "Ya, Verifikasi",
                                  });
                                  if (!ok) return;
                                  try {
                                    await apiFetch(`/api/sdm/sertifikat/${c.id}/verify`, {
                                      method: "POST",
                                      body: { keputusan: "TERVERIFIKASI" },
                                    });
                                    await load();
                                    await swalSuccess("Sertifikat diverifikasi.");
                                  } catch (err) {
                                    await swalError((err as Error).message);
                                  }
                                }}
                              >
                                Verifikasi
                              </button>
                            )}
                            {c.status_verifikasi === "TERVERIFIKASI" && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={async () => {
                                  const ok = await swalConfirm(`Batalkan verifikasi sertifikat "${c.nomor_sertifikat}"?`, {
                                    title: "Batal Verifikasi Sertifikat",
                                    confirmText: "Ya, Batalkan",
                                    danger: true,
                                  });
                                  if (!ok) return;
                                  try {
                                    await apiFetch(`/api/sdm/sertifikat/${c.id}/verify`, {
                                      method: "POST",
                                      body: { keputusan: "BATAL_VERIFIKASI" },
                                    });
                                    await load();
                                    await swalSuccess("Verifikasi sertifikat dibatalkan.");
                                  } catch (err) {
                                    await swalError((err as Error).message);
                                  }
                                }}
                              >
                                Batal Verifikasi
                              </button>
                            )}
                            {c.status_verifikasi === "MENUNGGU_VERIFIKASI" && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={async () => {
                                  const alasan = await swalPrompt({
                                    title: "Tolak Sertifikat",
                                    inputLabel: "Alasan",
                                    input: "textarea",
                                    minLength: 10,
                                    required: true,
                                    confirmText: "Tolak",
                                  });
                                  if (!alasan) return;
                                  try {
                                    await apiFetch(`/api/sdm/sertifikat/${c.id}/verify`, {
                                      method: "POST",
                                      body: { keputusan: "DITOLAK", alasan },
                                    });
                                    await load();
                                    await swalSuccess("Sertifikat ditolak.");
                                  } catch (err) {
                                    await swalError((err as Error).message);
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
                                const ok = await swalConfirm(`Hapus sertifikat "${c.nomor_sertifikat}"?`, {
                                  title: "Hapus Sertifikat",
                                  danger: true,
                                  confirmText: "Ya, Hapus",
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/sdm/sertifikat?id=${c.id}`, { method: "DELETE" });
                                  await load();
                                  await swalSuccess("Sertifikat dihapus.");
                                } catch (err) {
                                  await swalError((err as Error).message);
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
      </HeroModal>

      {/* Modal Tambah Objek Pengawasan */}
      <HeroModal
        isOpen={showNewObjek}
        onOpenChange={setShowNewObjek}
        title="Tambah Objek Pengawasan"
        subtitle="Daftarkan objek tertib usaha, penyelenggaraan, atau pemanfaatan bangunan."
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch("/api/objek", {
                method: "POST",
                body: {
                  tipe: newObjTipe,
                  nama: newObjNama,
                  lokasi: newObjLok || null,
                  koordinat: newObjKoor || null,
                  pemohon_id: null,
                  sumber_dana_id: newObjSumberId || null,
                  submit: newObjSubmit,
                },
              });
              setNewObjNama("");
              setNewObjLok("");
              setNewObjKoor("");
              setShowNewObjek(false);
              setObjekPage(1);
              await loadObjek(1, objekSearch, objekTipe);
              await swalSuccess("Objek baru ditambahkan.");
            } catch (e2) {
              await swalError((e2 as Error).message);
            }
          }}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="no-tipe">Tipe Objek *</label>
              <AppSelect id="no-tipe" value={newObjTipe} onChange={(e) => setNewObjTipe(e.target.value as "USAHA" | "PAKET" | "BANGUNAN")}>
                <option value="USAHA">Usaha</option>
                <option value="PAKET">Paket</option>
                <option value="BANGUNAN">Bangunan</option>
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="no-nama">Nama Objek *</label>
              <input id="no-nama" className="input" required minLength={2} value={newObjNama} onChange={(e) => setNewObjNama(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="no-lok">Lokasi</label>
              <input id="no-lok" className="input" value={newObjLok} onChange={(e) => setNewObjLok(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="no-koor">Koordinat</label>
              <input id="no-koor" className="input mono" placeholder="Koordinat" value={newObjKoor} onChange={(e) => setNewObjKoor(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="no-sd">Sumber Dana</label>
              <SumberDanaField
                id="no-sd"
                value={newObjSumberId}
                onChange={setNewObjSumberId}
                items={sumberDanaList}
                onCreated={(created) =>
                  setSumberDanaList((prev) =>
                    prev.some((x) => x.id === created.id)
                      ? prev.map((x) => (x.id === created.id ? created : x))
                      : [...prev, created]
                  )
                }
              />
            </div>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
            <input type="checkbox" checked={newObjSubmit} onChange={(e) => setNewObjSubmit(e.target.checked)} />
            <span>Langsung ajukan untuk verifikasi</span>
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowNewObjek(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan Objek</button>
          </div>
        </form>
      </HeroModal>

      {/* Modal Detail / Ubah Objek */}
      <HeroModal
        isOpen={Boolean(detailObjek)}
        onOpenChange={(open) => { if (!open) setDetailObjek(null); }}
        title={detailObjek ? `Detail Objek — ${detailObjek.tipe}` : "Detail Objek"}
        subtitle={
          detailObjek
            ? `Pemohon: ${detailObjek.pemohon_nama ?? "Admin / Umum"}${
                detailObjek.dalam_kewenangan !== undefined
                  ? ` · Kewenangan: ${detailObjek.dalam_kewenangan ? "Kabupaten" : "Luar"}`
                  : ""
              }`
            : undefined
        }
        size="md"
      >
        {detailObjek && (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {(detailObjek.is_kewenangan_override || detailObjek.alasan_tolak) && (
              <div style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                {detailObjek.is_kewenangan_override && (
                  <div>Override Kewenangan{detailObjek.alasan_override ? `: ${detailObjek.alasan_override}` : ""}</div>
                )}
                {detailObjek.alasan_tolak && (
                  <div style={{ color: "var(--err-fg)" }}>Alasan Tolak: {detailObjek.alasan_tolak}</div>
                )}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div>
                <label className="label" htmlFor="eo-nm">Nama Objek</label>
                <input id="eo-nm" className="input" disabled={detailObjek.status_verifikasi === "TERVERIFIKASI"} value={editObjNama} onChange={(e) => setEditObjNama(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="eo-lok">Lokasi</label>
                <input id="eo-lok" className="input" disabled={detailObjek.status_verifikasi === "TERVERIFIKASI"} value={editObjLok} onChange={(e) => setEditObjLok(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="eo-koor">Koordinat</label>
                <input id="eo-koor" className="input mono" disabled={detailObjek.status_verifikasi === "TERVERIFIKASI"} value={editObjKoor} onChange={(e) => setEditObjKoor(e.target.value)} />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDetailObjek(null)}>Tutup</button>
              {detailObjek.status_verifikasi !== "TERVERIFIKASI" && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={async () => {
                      try {
                        await apiFetch(`/api/objek/${detailObjek.id}`, {
                          method: "PATCH",
                          body: {
                            nama: editObjNama,
                            lokasi: editObjLok || null,
                            koordinat: editObjKoor || null,
                            submit: false,
                          },
                        });
                        setDetailObjek(null);
                        await loadObjek();
                        await swalSuccess("Objek diperbarui.");
                      } catch (e2) {
                        await swalError((e2 as Error).message);
                      }
                    }}
                  >
                    Simpan Perubahan
                  </button>
                  {(detailObjek.status_verifikasi === "DRAFT" || detailObjek.status_verifikasi === "DITOLAK") && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={async () => {
                        try {
                          await apiFetch(`/api/objek/${detailObjek.id}`, {
                            method: "PATCH",
                            body: {
                              nama: editObjNama,
                              lokasi: editObjLok || null,
                              koordinat: editObjKoor || null,
                              submit: true,
                            },
                          });
                          setDetailObjek(null);
                          await loadObjek();
                          await swalSuccess("Objek diperbarui & diajukan untuk verifikasi.");
                        } catch (e2) {
                          await swalError((e2 as Error).message);
                        }
                      }}
                    >
                      Simpan &amp; Ajukan
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </HeroModal>

      {/* Modal Catat / Ubah Kecelakaan Konstruksi */}
      <HeroModal
        isOpen={showAddKec}
        onOpenChange={(open) => {
          setShowAddKec(open);
          if (!open) setEditKecId(null);
        }}
        title={editKecId ? "Ubah Catatan Kecelakaan" : "Catat Kecelakaan Konstruksi"}
        subtitle="Rekam atau perbarui kejadian kecelakaan kerja pada paket konstruksi yang sedang berjalan."
        size="lg"
        maxWidth="720px"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const waktuIso = kecWaktu.length === 16 ? `${kecWaktu}:00+07:00` : kecWaktu;
              await apiFetch(editKecId ? `/api/kecelakaan/${editKecId}` : "/api/kecelakaan", {
                method: editKecId ? "PATCH" : "POST",
                body: {
                  paket_id: kecPaketId,
                  ...(editKecId ? {} : { pemohon_id: null }),
                  lokasi: kecLokasi,
                  waktu: waktuIso,
                  deskripsi: kecDesk,
                  masalah: kecMasalah || null,
                  korban_meninggal: kecMeninggal,
                  korban_luka: kecLuka,
                  kerugian_rupiah: Number(kecRugi),
                },
              });
              setEditKecId(null);
              setKecPaketId("");
              setKecWaktu("");
              setKecLokasi("");
              setKecDesk("");
              setKecMasalah("");
              setKecMeninggal(0);
              setKecLuka(0);
              setKecRugi("0");
              setShowAddKec(false);
              await load();
              await swalSuccess(editKecId ? "Catatan kecelakaan diperbarui." : "Data kecelakaan dicatat.");
            } catch (e2) {
              await swalError((e2 as Error).message);
            }
          }}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="kec-pkt">Paket Pekerjaan *</label>
              <AppSelect id="kec-pkt" required value={kecPaketId} onChange={(e) => setKecPaketId(e.target.value)}>
                <option value="">Pilih paket...</option>
                {(allPaketOptions.length > 0 ? allPaketOptions : (paketData?.items ?? [])).map((p) => (
                  <option key={p.id} value={p.id}>{p.nama}</option>
                ))}
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="kec-lok">Lokasi Kejadian *</label>
              <input id="kec-lok" className="input" placeholder="Lokasi" required value={kecLokasi} onChange={(e) => setKecLokasi(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="kec-wkt">Waktu Kejadian *</label>
              <input
                id="kec-wkt"
                type="datetime-local"
                className="input mono"
                required
                value={kecWaktu.slice(0, 16)}
                onChange={(e) => setKecWaktu(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="kec-msl">Penyebab Utama</label>
              <input id="kec-msl" className="input" placeholder="Opsional" value={kecMasalah} onChange={(e) => setKecMasalah(e.target.value)} />
            </div>
          </div>
          <div className="grid-3">
            <div>
              <label className="label" htmlFor="kec-mng">Korban Meninggal</label>
              <input id="kec-mng" type="number" min={0} className="input mono" value={kecMeninggal} onChange={(e) => setKecMeninggal(Number(e.target.value))} />
            </div>
            <div>
              <label className="label" htmlFor="kec-luka">Korban Luka</label>
              <input id="kec-luka" type="number" min={0} className="input mono" value={kecLuka} onChange={(e) => setKecLuka(Number(e.target.value))} />
            </div>
            <div>
              <label className="label" htmlFor="kec-rugi">Taksiran Kerugian (Rp)</label>
              <CurrencyInput id="kec-rugi" value={kecRugi} onValueChange={(d) => setKecRugi(d || "0")} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="kec-desk">Kronologi / Deskripsi Kejadian *</label>
            <textarea id="kec-desk" className="textarea" placeholder="Kronologi" required minLength={5} value={kecDesk} onChange={(e) => setKecDesk(e.target.value)} />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowAddKec(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">Simpan Catatan</button>
          </div>
        </form>
      </HeroModal>

      {/* Modal Ubah Data SDM */}
      <HeroModal
        isOpen={Boolean(editSdmTarget)}
        onOpenChange={(open) => { if (!open) setEditSdmTarget(null); }}
        title="Ubah Data SDM"
        size="md"
        maxWidth="520px"
      >
        {editSdmTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/sdm/${editSdmTarget.id}`, {
                  method: "PATCH",
                  body: {
                    nama: editSdmTarget.nama,
                    jenis_kelamin: editSdmTarget.jenis_kelamin,
                    jabatan_kerja: editSdmTarget.jabatan_kerja,
                    pendidikan: editSdmTarget.pendidikan?.trim() || null,
                    telepon: editSdmTarget.telepon?.trim() || null,
                  },
                });
                setEditSdmTarget(null);
                await load();
                await swalSuccess("Data SDM diperbarui.");
              } catch (err) {
                await swalError((err as Error).message);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div>
              <label className="label">Nama Lengkap *</label>
              <input className="input" required value={editSdmTarget.nama} onChange={(e) => setEditSdmTarget({ ...editSdmTarget, nama: e.target.value })} />
            </div>
            <div className="grid-2">
              <div>
                <label className="label">Jenis Kelamin *</label>
                <AppSelect value={editSdmTarget.jenis_kelamin} onChange={(e) => setEditSdmTarget({ ...editSdmTarget, jenis_kelamin: e.target.value })}>
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </AppSelect>
              </div>
              <div>
                <label className="label">Telepon</label>
                <input className="input mono" value={editSdmTarget.telepon ?? ""} onChange={(e) => setEditSdmTarget({ ...editSdmTarget, telepon: e.target.value })} />
              </div>
            </div>
            <div className="grid-2">
              <div>
                <label className="label">Jabatan Kerja *</label>
                <input className="input" required value={editSdmTarget.jabatan_kerja} onChange={(e) => setEditSdmTarget({ ...editSdmTarget, jabatan_kerja: e.target.value })} />
              </div>
              <div>
                <label className="label">Pendidikan</label>
                <input className="input" value={editSdmTarget.pendidikan ?? ""} onChange={(e) => setEditSdmTarget({ ...editSdmTarget, pendidikan: e.target.value })} />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditSdmTarget(null)}>Batal</button>
              <button type="submit" className="btn btn-primary">Simpan Perubahan</button>
            </div>
          </form>
        )}
      </HeroModal>

      {/* Modal Ubah Sertifikat SDM */}
      <HeroModal
        isOpen={Boolean(editCertTarget)}
        onOpenChange={(open) => { if (!open) setEditCertTarget(null); }}
        title="Ubah Sertifikat SDM"
        size="md"
        maxWidth="520px"
      >
        {editCertTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch("/api/sdm/sertifikat", {
                  method: "PATCH",
                  body: {
                    id: editCertTarget.id,
                    jenis_sertifikat: editCertTarget.jenis_sertifikat,
                    nomor_sertifikat: editCertTarget.nomor_sertifikat,
                    klasifikasi: editCertTarget.klasifikasi,
                    jenjang: editCertTarget.jenjang ?? null,
                    penerbit: editCertTarget.penerbit ?? null,
                  },
                });
                setEditCertTarget(null);
                await load();
                await swalSuccess("Sertifikat diperbarui.");
              } catch (err) {
                await swalError((err as Error).message);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div className="grid-2">
              <div>
                <label className="label">Jenis Sertifikat *</label>
                <AppSelect value={editCertTarget.jenis_sertifikat} onChange={(e) => setEditCertTarget({ ...editCertTarget, jenis_sertifikat: e.target.value })}>
                  <option value="SKK">SKK</option>
                  <option value="SKA">SKA</option>
                  <option value="SKT">SKT</option>
                  <option value="LAINNYA">LAINNYA</option>
                </AppSelect>
              </div>
              <div>
                <label className="label">Nomor Sertifikat *</label>
                <input className="input mono" required value={editCertTarget.nomor_sertifikat} onChange={(e) => setEditCertTarget({ ...editCertTarget, nomor_sertifikat: e.target.value })} />
              </div>
            </div>
            <div className="grid-2">
              <div>
                <label className="label">Klasifikasi *</label>
                <input className="input" required value={editCertTarget.klasifikasi} onChange={(e) => setEditCertTarget({ ...editCertTarget, klasifikasi: e.target.value })} />
              </div>
              <div>
                <label className="label">Jenjang</label>
                <input className="input mono" value={editCertTarget.jenjang ?? ""} onChange={(e) => setEditCertTarget({ ...editCertTarget, jenjang: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Penerbit</label>
              <input className="input" value={editCertTarget.penerbit ?? ""} onChange={(e) => setEditCertTarget({ ...editCertTarget, penerbit: e.target.value })} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditCertTarget(null)}>Batal</button>
              <button type="submit" className="btn btn-primary">Simpan Perubahan</button>
            </div>
          </form>
        )}
      </HeroModal>
    </>
  );
}
