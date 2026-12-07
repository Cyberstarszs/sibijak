"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarRange, ChevronLeft, ChevronRight, ClipboardList, FileCheck2, FolderKanban, ListChecks, MapPin, Pencil, Plus, RotateCcw, Search, Send, Target, Users, Wallet } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { CurrencyInput } from "@/components/CurrencyInput";
import { HeroModal } from "@/components/HeroModal";
import { SumberDanaField } from "@/components/SumberDanaField";
import { YearSelect } from "@/components/YearSelect";
import { PerencanaanRekapPanel } from "@/components/PerencanaanRekapPanel";
import { SimakDynamicFields, SimakFieldDef, validateRequiredSimakFields } from "@/components/SimakDynamicFields";
import { CompactCell } from "@/components/TableDetail";
import {
  EmptyState,
  FileUploadInput,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { apiFetch, uploadFile, useTabQueryState } from "@/lib/api-client";
import { swalConfirm, swalError, swalPrompt, swalSuccess } from "@/lib/swal";

const TERTIB_MAP: Record<
  string,
  { enumVal: "USAHA" | "PENYELENGGARAAN" | "PEMANFAATAN"; title: string; codes: string[] }
> = {
  usaha: {
    enumVal: "USAHA",
    title: "Tertib Usaha Jasa Konstruksi",
    codes: ["1.a.1", "1.a.2", "1.a.3", "1.a.4", "1.a.5", "1.a.6", "1.b.1", "1.b.2", "1.c", "1.d", "1.e", "1.f"],
  },
  penyelenggaraan: {
    enumVal: "PENYELENGGARAAN",
    title: "Tertib Penyelenggaraan Jasa Konstruksi",
    codes: ["2.a", "2.b", "2.c", "2.d"],
  },
  pemanfaatan: {
    enumVal: "PEMANFAATAN",
    title: "Tertib Pemanfaatan Jasa Konstruksi",
    codes: ["3"],
  },
};

const SASARAN_LABELS: Record<string, string> = {
  PEMILIK: "Pemilik / Pengelola",
  PPK: "PPK (Pejabat Pembuat Komitmen)",
  PENYEDIA_BUJK: "Penyedia Jasa (BUJK)",
};

export default function AdminPengawasanTertibPage() {
  const params = useParams<{ tertib: string }>();
  const cfg = TERTIB_MAP[params.tertib] ?? TERTIB_MAP.usaha;

  const [tab, setTab] = useTabQueryState(
    "perencanaan",
    ["perencanaan", "simak", "rekomendasi", "pelaporan"] as const
  );

  // Shared master lists
  const [objekVerified, setObjekVerified] = useState<
    Array<{ id: string; nama: string; tipe: string; dalam_kewenangan: boolean; status_verifikasi?: string }>
  >([]);
  const [petugasList, setPetugasList] = useState<
    Array<{ id: string; nama: string; jabatan: string }>
  >([]);
  const [simakDefs, setSimakDefs] = useState<
    Array<{
      id: string;
      kode: string;
      judul: string;
      fields: SimakFieldDef[];
      butir: Array<{ id: string; kode_butir: string; uraian_butir: string; bobot_skor: number }>;
    }>
  >([]);

  // Tab Perencanaan
  const [rencanaList, setRencanaList] = useState<
    Array<{
      id: string;
      tahun: number;
      judul: string;
      anggaran_pagu: string;
      anggaran_realisasi: string;
      sumber_dana_id: string | null;
      sumber_dana_nama: string | null;
      catatan_target: string | null;
      status: string;
      jumlah_objek: number;
      jumlah_penugasan: number;
    }>
  >([]);
  const [sumberDanaList, setSumberDanaList] = useState<Array<{ id: string; nama: string }>>([]);
  const [planMode, setPlanMode] = useState<"rencana" | "rekap">("rencana");
  const [rekapModul, setRekapModul] = useState<"SDM" | "TIMELINE" | "ANGGARAN" | "PEMETAAN" | "TARGET">("SDM");
  const [planSection, setPlanSection] = useState<
    "menu" | "personalia" | "penjadwalan" | "finansial" | "objek" | "target"
  >("menu");
  const [showCreateRencana, setShowCreateRencana] = useState(false);
  const [showPlanListModal, setShowPlanListModal] = useState(false);
  const [showAssignPetugasModal, setShowAssignPetugasModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showFinansialModal, setShowFinansialModal] = useState(false);
  const [showAddObjekModal, setShowAddObjekModal] = useState(false);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [renTahun, setRenTahun] = useState(2026);
  const [renJudul, setRenJudul] = useState("");
  const [renPagu, setRenPagu] = useState("0");
  const [renSumberDanaId, setRenSumberDanaId] = useState("");
  const [renCatatanTarget, setRenCatatanTarget] = useState("");
  const [selectedRencanaId, setSelectedRencanaId] = useState("");
  const selectedRencanaIdRef = useRef("");
  selectedRencanaIdRef.current = selectedRencanaId;
  const [rencanaDetail, setRencanaDetail] = useState<{
    rencana: {
      id: string;
      tahun: number;
      judul: string;
      anggaran_pagu: string;
      anggaran_realisasi: string;
      sumber_dana_id: string | null;
      catatan_target: string | null;
      status: string;
    };
    objek: Array<{
      id: string;
      objek_id: string;
      nama: string;
      tipe: string;
      lokasi: string | null;
      koordinat: string | null;
      dalam_kewenangan: boolean;
      jadwal_mulai: string | null;
      jadwal_selesai: string | null;
    }>;
    penugasan: Array<{
      id: string;
      no_sk: string;
      tanggal_sk: string;
      petugas_id: string;
      nama: string;
      nip: string;
      jabatan: string;
      peran: string;
    }>;
  } | null>(null);
  const [assignObjekId, setAssignObjekId] = useState("");
  const [assignJadwalMulai, setAssignJadwalMulai] = useState(() => `${new Date().getFullYear()}-02-01`);
  const [assignJadwalSelesai, setAssignJadwalSelesai] = useState(() => `${new Date().getFullYear()}-11-30`);
  const [editScheduleRowId, setEditScheduleRowId] = useState("");
  const [editJadwalMulai, setEditJadwalMulai] = useState(() => `${new Date().getFullYear()}-02-01`);
  const [editJadwalSelesai, setEditJadwalSelesai] = useState(() => `${new Date().getFullYear()}-11-30`);
  const [editPagu, setEditPagu] = useState("0");
  const [editRealisasi, setEditRealisasi] = useState("0");
  const [editSumberDanaId, setEditSumberDanaId] = useState("");
  const [editCatatanTarget, setEditCatatanTarget] = useState("");
  const [assignPetugasId, setAssignPetugasId] = useState("");
  const [assignNoSk, setAssignNoSk] = useState("");
  const [assignTglSk, setAssignTglSk] = useState(() => new Date().toISOString().slice(0, 10));

  // Tab Simak (FR-SIM-06)
  const [simakData, setSimakData] = useState<{
    kartu: { total: number; antrean_verifikasi: number; terverifikasi: number; ditolak: number };
    total?: number;
    page?: number;
    pageSize?: number;
    items: Array<{
      id: string;
      jenis_pengawasan: string;
      kode_simak: string;
      judul_simak: string;
      objek_nama: string;
      sasaran_peran: string;
      tenggat: string;
      status_permintaan: string;
      isian_id: string | null;
      versi: number | null;
      status_verifikasi: string | null;
      skor_total?: string | number | null;
      alasan_tolak?: string | null;
      tanggal_pengawasan?: string | null;
      jawaban?: Record<string, unknown> | null;
    }>;
  } | null>(null);
  const [filterTahun, setFilterTahun] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [activeKode, setActiveKode] = useState<string>("");
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Buat Permintaan Simak
  const [showCreateSimakModal, setShowCreateSimakModal] = useState(false);
  const [showSendPermintaanModal, setShowSendPermintaanModal] = useState(false);
  const [sendRencanaId, setSendRencanaId] = useState("");
  const [sendObjekId, setSendObjekId] = useState("");
  const [sendSimakDefId, setSendSimakDefId] = useState("");
  const [sendSasaranPeran, setSendSasaranPeran] = useState<"PEMILIK" | "PPK" | "PENYEDIA_BUJK">("PEMILIK");
  const [sendRencanaObjekList, setSendRencanaObjekList] = useState<
    Array<{
      id: string;
      objek_id: string;
      nama: string;
      tipe: string;
      has_portal_akun?: boolean;
      has_portal_pemilik?: boolean;
      has_portal_ppk?: boolean;
      has_portal_penyedia?: boolean;
    }>
  >([]);
  const [sendBusy, setSendBusy] = useState(false);
  const [showSimakDocsModal, setShowSimakDocsModal] = useState(false);
  const [reqRencanaId, setReqRencanaId] = useState("");
  const [reqJenisPengawasan, setReqJenisPengawasan] = useState<"RUTIN" | "INSIDENTAL">("RUTIN");
  const [reqPemicuInsidental, setReqPemicuInsidental] = useState<
    "REKOMENDASI_RUTIN" | "KECELAKAAN" | "KEGAGALAN_BANGUNAN" | "SOSIAL_LINGKUNGAN" | "PENGADUAN"
  >("REKOMENDASI_RUTIN");
  const [reqJudulInsidental, setReqJudulInsidental] = useState("");
  const [reqObjekId, setReqObjekId] = useState("");
  const [reqSimakDefId, setReqSimakDefId] = useState("");
  const [reqSasaranPeran, setReqSasaranPeran] = useState<"PEMILIK" | "PPK" | "PENYEDIA_BUJK">("PEMILIK");

  // Verifikasi Simak & Input Luring Admin (FR-SIM-03)
  const [verifyTarget, setVerifyTarget] = useState<{
    permintaanId: string;
    isianId: string;
    kode: string;
    objekNama: string;
  } | null>(null);
  const [verifyDetail, setVerifyDetail] = useState<{
    id: string;
    versi: number;
    tanggal_pengawasan: string | null;
    jawaban: Record<string, unknown> | null;
    status_verifikasi: string;
    alasan_tolak: string | null;
    skor_total: string | number | null;
    kesimpulan: string | null;
    lampiran: Array<{ id: string; file_id: string; jenis: string; nama_asli: string }>;
    penilaian: Array<{ simak_butir_id: string; hasil: "SESUAI" | "TIDAK" | "NA"; temuan: string | null; skor: string | number }>;
  } | null>(null);
  const [loadingVerifyDetail, setLoadingVerifyDetail] = useState(false);
  const [verifyPenilaian, setVerifyPenilaian] = useState<
    Record<string, { hasil: "SESUAI" | "TIDAK" | "NA"; temuan: string; skor: number }>
  >({});
  const [verifyDecision, setVerifyDecision] = useState<"TERVERIFIKASI" | "DITOLAK" | "BATAL_VERIFIKASI">("TERVERIFIKASI");
  const [verifyReason, setVerifyReason] = useState("");
  const [verifyKesimpulan, setVerifyKesimpulan] = useState("Memenuhi syarat kepatuhan");
  const [luringTarget, setLuringTarget] = useState<{ permintaanId: string; kode: string; objekNama: string } | null>(null);
  const [luringTgl, setLuringTgl] = useState(() => new Date().toISOString().slice(0, 10));
  const [luringJawaban, setLuringJawaban] = useState<Record<string, unknown>>({});
  const [luringSurat, setLuringSurat] = useState<{ id: string; nama_asli: string } | null>(null);
  const [luringBukti, setLuringBukti] = useState<{ id: string; nama_asli: string } | null>(null);
  const [luringRevisi, setLuringRevisi] = useState(false);

  // Tab Pelaporan
  const [renTahunFilter, setRenTahunFilter] = useState("");
  const [lapTahunFilter, setLapTahunFilter] = useState("");
  const [showCreateLapModal, setShowCreateLapModal] = useState(false);
  const [lapJenis, setLapJenis] = useState<"RUTIN" | "INSIDENTAL" | "TAHUNAN">("RUTIN");
  const [editLapTarget, setEditLapTarget] = useState<{
    id: string;
    judul: string;
    jenis: "RUTIN" | "INSIDENTAL" | "TAHUNAN";
    catatan: string;
    file: { id: string; nama_asli: string } | null;
  } | null>(null);
  const [selectedLapIds, setSelectedLapIds] = useState<string[]>([]);
  const [editPenugasanTarget, setEditPenugasanTarget] = useState<{
    id: string;
    no_sk: string;
    tanggal_sk: string;
  } | null>(null);
  const simakStripRef = useRef<HTMLDivElement | null>(null);
  const [reqFillNow, setReqFillNow] = useState(true);
  const [reqTglPengawasan, setReqTglPengawasan] = useState(() => new Date().toISOString().slice(0, 10));
  const [reqJawaban, setReqJawaban] = useState<Record<string, unknown>>({});
  const [editSimakTarget, setEditSimakTarget] = useState<{
    id: string;
    objek_nama: string;
    tenggat: string;
    sasaran_peran: "PEMILIK" | "PPK" | "PENYEDIA_BUJK";
    jenis_pengawasan: "RUTIN" | "INSIDENTAL";
  } | null>(null);
  const [simakHistoryTarget, setSimakHistoryTarget] = useState<{
    kode: string;
    objek_nama: string;
    versions: Array<{
      id: string;
      versi: number;
      status_verifikasi: string;
      tanggal_pengawasan: string | null;
      skor_total: string | number | null;
      kesimpulan: string | null;
      alasan_tolak: string | null;
    }>;
  } | null>(null);
  const [editRekTarget, setEditRekTarget] = useState<{
    id: string;
    objek_nama: string;
    uraian: string;
    tindakan: string;
    tenggat: string;
  } | null>(null);
  const [rekTahunFilter, setRekTahunFilter] = useState("");
  const [lapData, setLapData] = useState<{
    kartu: { semua: number; rutin: number; tahunan: number; uji_petik: number };
    items: Array<{ id: string; jenis: string; jenis_tertib: string | null; tahun: number; periode: string | null; judul: string; status: string; alasan_tolak?: string | null; file_id?: string | null; dihasilkan_otomatis: boolean }>;
  } | null>(null);
  const [lapTab, setLapTab] = useState<"SEMUA" | "RUTIN" | "TAHUNAN" | "UJI_PETIK">("SEMUA");
  const [lapJudul, setLapJudul] = useState("");
  const [lapCatatan, setLapCatatan] = useState("");
  const [lapTahun, setLapTahun] = useState(2026);
  const [lapPeriode, setLapPeriode] = useState("TW-1");
  const [lapFile, setLapFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [lapDetail, setLapDetail] = useState<{ id: string; judul: string; ringkasan: unknown; file_id: string | null } | null>(null);

  // Tab Rekomendasi & Tindak Lanjut
  const [showCreateRekModal, setShowCreateRekModal] = useState(false);
  const [extendRekTarget, setExtendRekTarget] = useState<{ id: string; objek_nama: string; tenggat: string } | null>(null);
  const [extendRekDate, setExtendRekDate] = useState("");
  const [rekData, setRekData] = useState<{
    kartu: {
      total: number;
      menunggu: number;
      selesai: number;
      lewat_tenggat: number;
      pending_bukti: number;
    };
    items: Array<{
      id: string;
      simak_isian_id: string;
      objek_id: string;
      objek_nama: string;
      pemohon_nama: string | null;
      kode_simak: string;
      uraian: string;
      tindakan: string;
      tenggat: string;
      status: string;
      tindak_lanjut: Array<{
        id: string;
        versi: number;
        uraian: string;
        file_id: string | null;
        file_nama: string | null;
        status_verifikasi: string;
        alasan_tolak: string | null;
        created_at: string;
      }>;
    }>;
  } | null>(null);
  const [verifiedSimakList, setVerifiedSimakList] = useState<
    Array<{ id: string; isian_id: string; kode_simak: string; objek_nama: string; tahun_rencana?: number }>
  >([]);
  const [rekStatusFilter, setRekStatusFilter] = useState("");
  const [rekSimakIsianId, setRekSimakIsianId] = useState("");
  const [rekUraian, setRekUraian] = useState("");
  const [rekTindakan, setRekTindakan] = useState("");
  const [rekTenggat, setRekTenggat] = useState(() => {
    const d = new Date(Date.now() + 14 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [rekKirimLangsung, setRekKirimLangsung] = useState(true);
  const [selectedRekId, setSelectedRekId] = useState<string | null>(null);
  const [admTlUraian, setAdmTlUraian] = useState("");
  const [admTlFile, setAdmTlFile] = useState<{ id: string; nama_asli: string } | null>(null);

  const loadRekomendasi = useCallback(async () => {
    const qs = new URLSearchParams({ jenis_tertib: cfg.enumVal });
    if (rekStatusFilter) qs.set("status", rekStatusFilter);
    if (rekTahunFilter) qs.set("tahun", rekTahunFilter);
    const [res, verRes] = await Promise.all([
      apiFetch<NonNullable<typeof rekData>>(`/api/rekomendasi?${qs.toString()}`),
      apiFetch<{
        items: Array<{ id: string; isian_id: string | null; kode_simak: string; objek_nama: string }>;
      }>(`/api/simak/permintaan?jenis_tertib=${cfg.enumVal}&status=TERVERIFIKASI&page=1&pageSize=500`).catch(() => ({ items: [] })),
    ]);
    setRekData(res);
    const opts: Array<{ id: string; isian_id: string; kode_simak: string; objek_nama: string }> =
      verRes.items
        .filter((x) => typeof x.isian_id === "string" && x.isian_id.length > 0)
        .map((x) => ({
          id: x.id,
          isian_id: x.isian_id as string,
          kode_simak: x.kode_simak,
          objek_nama: x.objek_nama,
        }));
    setVerifiedSimakList(opts);
    if (opts[0]) {
      setRekSimakIsianId((prev) => (prev && opts.some((o) => o.isian_id === prev) ? prev : opts[0].isian_id));
    } else {
      setRekSimakIsianId("");
    }
  }, [cfg.enumVal, rekStatusFilter, rekTahunFilter]);

  const loadSimak = useCallback(async () => {
    const qs = new URLSearchParams({
      jenis_tertib: cfg.enumVal,
      page: String(page),
      pageSize: String(pageSize),
    });
    if (filterTahun) qs.set("tahun", filterTahun);
    if (filterStatus) qs.set("status", filterStatus);
    if (activeKode) qs.set("kode_simak", activeKode);
    if (searchText.trim()) qs.set("search", searchText.trim());
    const res = await apiFetch<typeof simakData>(`/api/simak/permintaan?${qs.toString()}`);
    setSimakData(res);
  }, [cfg.enumVal, page, pageSize, filterTahun, filterStatus, activeKode, searchText]);

  const loadRencanaDetail = useCallback(async (id: string) => {
    if (!id) {
      setRencanaDetail(null);
      return;
    }
    try {
      const det = await apiFetch<NonNullable<typeof rencanaDetail>>(`/api/rencana/${id}`);
      setRencanaDetail(det);
      setEditPagu(String(Number(det.rencana.anggaran_pagu ?? 0)));
      setEditRealisasi(String(Number(det.rencana.anggaran_realisasi ?? 0)));
      setEditSumberDanaId(det.rencana.sumber_dana_id ?? "");
      setEditCatatanTarget(det.rencana.catatan_target ?? "");
      if (det.objek[0]) {
        setEditScheduleRowId(det.objek[0].id);
        setEditJadwalMulai(det.objek[0].jadwal_mulai?.slice(0, 10) ?? `${det.rencana.tahun}-02-01`);
        setEditJadwalSelesai(det.objek[0].jadwal_selesai?.slice(0, 10) ?? `${det.rencana.tahun}-11-30`);
      } else {
        setEditScheduleRowId("");
      }
    } catch {
      setRencanaDetail(null);
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const renQs = new URLSearchParams({ jenis_tertib: cfg.enumVal });
      if (renTahunFilter) renQs.set("tahun", renTahunFilter);
      const lapQs = new URLSearchParams({ tab: lapTab, jenis_tertib: cfg.enumVal });
      if (lapTahunFilter) lapQs.set("tahun", lapTahunFilter);

      const expectedTipe =
        cfg.enumVal === "USAHA"
          ? "USAHA"
          : cfg.enumVal === "PENYELENGGARAAN"
            ? "PAKET"
            : "BANGUNAN";
      const [ren, obj, pet, defs, lap, master] = await Promise.all([
        apiFetch<{ items: typeof rencanaList }>(`/api/rencana?${renQs.toString()}`),
        apiFetch<{ items: typeof objekVerified }>(`/api/objek?tipe=${expectedTipe}&page=1&pageSize=500`),
        apiFetch<{ items: typeof petugasList }>("/api/admin/personalia"),
        apiFetch<{ items: typeof simakDefs }>(`/api/simak/definisi?jenis_tertib=${cfg.enumVal}`),
        apiFetch<typeof lapData>(`/api/laporan-pengawasan?${lapQs.toString()}`),
        apiFetch<{ sumber_dana: Array<{ id: string; nama: string }> }>("/api/admin/master").catch(() => ({ sumber_dana: [] })),
      ]);
      setRencanaList(ren.items);
      setObjekVerified(
        obj.items.filter(
          (o) => o.dalam_kewenangan && o.status_verifikasi === "TERVERIFIKASI" && o.tipe === expectedTipe
        )
      );
      setPetugasList(pet.items);
      setSimakDefs(defs.items);
      setLapData(lap);
      setSumberDanaList(master.sumber_dana);
      if (master.sumber_dana[0]) {
        setRenSumberDanaId((prev) => prev || master.sumber_dana[0].id);
      }
      if (defs.items[0]) {
        setReqSimakDefId((prev) => prev || defs.items[0].id);
      }
      const prevSelected = selectedRencanaIdRef.current;
      const nextSelected =
        prevSelected && ren.items.some((x) => x.id === prevSelected)
          ? prevSelected
          : ren.items[0]?.id || "";
      if (nextSelected !== prevSelected) {
        setSelectedRencanaId(nextSelected);
      }
      if (nextSelected) {
        setReqRencanaId((prev) => (prev && ren.items.some((x) => x.id === prev) ? prev : nextSelected));
        await loadRencanaDetail(nextSelected);
      } else {
        setRencanaDetail(null);
      }
      await Promise.all([loadSimak(), loadRekomendasi()]);
    } catch (e) {
      swalError((e as Error).message);
    }
  }, [cfg.enumVal, lapTab, lapTahunFilter, loadRekomendasi, loadRencanaDetail, loadSimak, renTahunFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (selectedRencanaId) {
      loadRencanaDetail(selectedRencanaId);
    }
  }, [selectedRencanaId, loadRencanaDetail]);

  async function createRencana(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<{ id: string }>("/api/rencana", {
        method: "POST",
        body: {
          tahun: renTahun,
          jenis_tertib: cfg.enumVal,
          judul: renJudul,
          anggaran_pagu: Number(renPagu),
          ...(renSumberDanaId ? { sumber_dana_id: renSumberDanaId } : {}),
          ...(renCatatanTarget.trim() ? { catatan_target: renCatatanTarget.trim() } : {}),
        },
      });
      setRenJudul("");
      setRenCatatanTarget("");
      setShowCreateRencana(false);
      setSelectedRencanaId(created.id);
      await loadAll();
      await swalSuccess("Rencana pengawasan dibuat (Draf).");
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function addObjekToRencana(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedRencanaId || !assignObjekId) return;
    try {
      await apiFetch(`/api/rencana/${selectedRencanaId}/objek`, {
        method: "POST",
        body: {
          objek_id: assignObjekId,
          ...(assignJadwalMulai ? { jadwal_mulai: assignJadwalMulai } : {}),
          ...(assignJadwalSelesai ? { jadwal_selesai: assignJadwalSelesai } : {}),
        },
      });
      setAssignObjekId("");
      setShowAddObjekModal(false);
      await loadAll();
      await swalSuccess("Objek dalam kewenangan ditambahkan ke rencana beserta jadwalnya.");
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  async function updateObjekSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRencanaId || !editScheduleRowId) return;
    try {
      await apiFetch(`/api/rencana/${selectedRencanaId}/objek`, {
        method: "PATCH",
        body: {
          rencana_objek_id: editScheduleRowId,
          jadwal_mulai: editJadwalMulai || null,
          jadwal_selesai: editJadwalSelesai || null,
        },
      });
      setShowScheduleModal(false);
      await loadRencanaDetail(selectedRencanaId);
      await swalSuccess("Jadwal pelaksanaan objek diperbarui.");
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  async function updateRencanaFinansial(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRencanaId) return;
    try {
      await apiFetch(`/api/rencana/${selectedRencanaId}`, {
        method: "PATCH",
        body: {
          anggaran_pagu: Number(editPagu),
          anggaran_realisasi: Number(editRealisasi),
          sumber_dana_id: editSumberDanaId || null,
        },
      });
      setShowFinansialModal(false);
      await loadAll();
      await swalSuccess("Data anggaran & realisasi pengawasan diperbarui.");
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  async function updateRencanaTarget(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRencanaId) return;
    try {
      await apiFetch(`/api/rencana/${selectedRencanaId}`, {
        method: "PATCH",
        body: {
          catatan_target: editCatatanTarget.trim() || null,
        },
      });
      setShowTargetModal(false);
      await loadAll();
      await swalSuccess("Target kualitatif pengawasan diperbarui.");
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  async function assignPetugasRencana(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedRencanaId || !assignPetugasId || !assignNoSk) return;
    try {
      await apiFetch(`/api/rencana/${selectedRencanaId}/penugasan`, {
        method: "POST",
        body: {
          petugas_ditugaskan_id: assignPetugasId,
          no_sk: assignNoSk,
          tanggal_sk: assignTglSk,
        },
      });
      setShowAssignPetugasModal(false);
      await loadAll();
      await swalSuccess("Petugas pengawas ditugaskan ke rencana.");
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  async function sahkanRencana(id: string, status: "AKTIF_DISAHKAN" | "SELESAI" | "DRAFT" = "AKTIF_DISAHKAN") {
    const msg =
      status === "AKTIF_DISAHKAN"
        ? "Sahkan rencana pengawasan ini menjadi AKTIF_DISAHKAN?"
        : status === "SELESAI"
          ? "Tandai rencana pengawasan ini sebagai SELESAI?"
          : "Batalkan pengesahan dan kembalikan rencana ke status DRAFT?";
    const ok = await swalConfirm(msg, {
      title:
        status === "AKTIF_DISAHKAN"
          ? "Sahkan Rencana"
          : status === "SELESAI"
            ? "Selesaikan Rencana"
            : "Batal Pengesahan",
      confirmText: status === "DRAFT" ? "Ya, Batalkan" : "Ya, Lanjutkan",
      danger: status === "DRAFT",
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/rencana/${id}/sahkan`, {
        method: "POST",
        body: { status },
      });
      await loadAll();
      await swalSuccess(
        status === "SELESAI"
          ? "Rencana ditandai selesai."
          : status === "DRAFT"
            ? "Pengesahan rencana dibatalkan."
            : "Rencana disahkan."
      );
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function renameRencana(id: string, curJudul: string) {
    const baru = await swalPrompt({
      title: "Ubah Judul Rencana",
      inputLabel: "Judul baru rencana",
      initialValue: curJudul,
      minLength: 3,
      required: true,
      confirmText: "Simpan",
    });
    if (!baru || baru.trim() === curJudul) return;
    try {
      await apiFetch(`/api/rencana/${id}`, {
        method: "PATCH",
        body: { judul: baru.trim() },
      });
      await loadAll();
      await swalSuccess("Judul rencana diperbarui.");
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  function openTambahSimakModal(kode?: string) {
    const targetKode = kode || activeKode;
    if (targetKode) {
      const found = simakDefs.find((d) => d.kode === targetKode);
      if (found) setReqSimakDefId(found.id);
    } else if (simakDefs[0] && !reqSimakDefId) {
      setReqSimakDefId(simakDefs[0].id);
    }
    setReqJawaban({});
    setReqTglPengawasan(new Date().toISOString().slice(0, 10));
    setShowCreateSimakModal(true);
  }

  function extractNamaObjekFromJawaban(jawaban: Record<string, unknown>, fallbackKode?: string): string {
    const candidateKeys = [
      "nama_produsen",
      "nama_distributor",
      "nama_pemilik_alat",
      "nama_pemilik_peralatan",
      "nama_usaha_sewa",
      "nama_usaha",
      "nama_badan_usaha",
      "nama_proyek",
      "nama_bangunan",
    ];
    for (const key of candidateKeys) {
      const val = jawaban[key];
      if (typeof val === "string" && val.trim().length > 0) {
        return val.trim();
      }
    }
    return fallbackKode ? `Objek Simak ${fallbackKode}` : "Objek Simak";
  }

  async function openSendPermintaanModal(defaultKode?: string) {
    const aktifRencana = rencanaList.filter((r) => r.status === "AKTIF_DISAHKAN");
    const chosenRencanaId =
      aktifRencana.find((r) => r.id === selectedRencanaId)?.id ?? aktifRencana[0]?.id ?? "";
    const def =
      (defaultKode ? simakDefs.find((d) => d.kode === defaultKode) : undefined) ?? simakDefs[0];
    setSendRencanaId(chosenRencanaId);
    setSendSimakDefId(def?.id ?? "");
    setSendSasaranPeran(cfg.enumVal === "PENYELENGGARAAN" ? "PENYEDIA_BUJK" : "PEMILIK");
    setSendObjekId("");
    setSendRencanaObjekList([]);
    setShowSendPermintaanModal(true);
    if (chosenRencanaId) {
      await loadSendRencanaObjek(chosenRencanaId);
    }
  }

  function syncSasaranForObjek(
    obj?: {
      has_portal_pemilik?: boolean;
      has_portal_ppk?: boolean;
      has_portal_penyedia?: boolean;
    } | null
  ) {
    if (cfg.enumVal === "PENYELENGGARAAN") {
      if (obj?.has_portal_penyedia) {
        setSendSasaranPeran("PENYEDIA_BUJK");
      } else if (obj?.has_portal_ppk) {
        setSendSasaranPeran("PPK");
      } else {
        setSendSasaranPeran("PENYEDIA_BUJK");
      }
    } else {
      setSendSasaranPeran("PEMILIK");
    }
  }

  async function loadSendRencanaObjek(rencanaId: string) {
    if (!rencanaId) {
      setSendRencanaObjekList([]);
      setSendObjekId("");
      return;
    }
    try {
      const res = await apiFetch<{
        objek: Array<{
          id: string;
          objek_id: string;
          nama: string;
          tipe: string;
          has_portal_akun?: boolean;
          has_portal_pemilik?: boolean;
          has_portal_ppk?: boolean;
          has_portal_penyedia?: boolean;
        }>;
      }>(`/api/rencana/${rencanaId}`);
      const portalEligible = res.objek.filter((o) => o.has_portal_akun);
      setSendRencanaObjekList(portalEligible);
      setSendObjekId(portalEligible[0]?.objek_id ?? "");
      syncSasaranForObjek(portalEligible[0] ?? null);
    } catch {
      setSendRencanaObjekList([]);
      setSendObjekId("");
    }
  }

  async function submitSendPermintaan(e: React.FormEvent) {
    e.preventDefault();
    if (sendBusy) return;
    if (!sendRencanaId || !sendObjekId || !sendSimakDefId) {
      await swalError("Rencana, Objek, dan Kode Simak wajib dipilih.");
      return;
    }
    setSendBusy(true);
    try {
      await apiFetch("/api/simak/permintaan", {
        method: "POST",
        body: {
          jenis_pengawasan: "RUTIN",
          rencana_id: sendRencanaId,
          objek_id: sendObjekId,
          simak_definisi_id: sendSimakDefId,
          sasaran_peran: sendSasaranPeran,
          kirim_ke_portal: true,
        },
      });
      setShowSendPermintaanModal(false);
      await loadAll();
      await swalSuccess("Permintaan Simak berhasil dikirim ke Portal perusahaan.");
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setSendBusy(false);
    }
  }

  async function createPermintaan(e: React.FormEvent, submitIsian = true) {
    e.preventDefault();
    if (!reqSimakDefId) {
      await swalError("Kode Simak wajib dipilih.");
      return;
    }
    if (!reqTglPengawasan) {
      await swalError("Tanggal pengawasan wajib diisi.");
      return;
    }
    const def = simakDefs.find((d) => d.id === reqSimakDefId);
    if (submitIsian && def) {
      const errMsg = validateRequiredSimakFields(def.fields, reqJawaban);
      if (errMsg) {
        await swalError(errMsg);
        return;
      }
    }
    const namaObjek = extractNamaObjekFromJawaban(reqJawaban, def?.kode);
    try {
      const created = await apiFetch<{ id: string }>("/api/simak/permintaan", {
        method: "POST",
        body: {
          jenis_pengawasan: "RUTIN",
          nama_objek: namaObjek,
          simak_definisi_id: reqSimakDefId,
          sasaran_peran: "PEMILIK",
        },
      });
      if (created?.id) {
        try {
          await apiFetch("/api/simak/isian", {
            method: "POST",
            body: {
              permintaan_id: created.id,
              tanggal_pengawasan: reqTglPengawasan,
              jawaban: reqJawaban,
              submit: submitIsian,
            },
          });
        } catch (isianErr) {
          // Rollback permintaan agar tidak meninggalkan permintaan yatim jika isian gagal disimpan
          await apiFetch(`/api/simak/permintaan/${created.id}`, { method: "DELETE" }).catch(() => undefined);
          throw isianErr;
        }
      }
      setShowCreateSimakModal(false);
      setReqJawaban({});
      await loadAll();
      await swalSuccess(
        submitIsian
          ? `Simak ${def?.kode ?? ""} berhasil disimpan dan dikirim.`
          : `Draf simak ${def?.kode ?? ""} berhasil disimpan.`
      );
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function openVerifySimak(row: {
    id: string;
    isian_id: string | null;
    kode_simak: string;
    objek_nama: string;
  }) {
    if (!row.isian_id) return;
    setVerifyTarget({
      permintaanId: row.id,
      isianId: row.isian_id,
      kode: row.kode_simak,
      objekNama: row.objek_nama,
    });
    setVerifyDetail(null);
    setVerifyDecision("TERVERIFIKASI");
    setVerifyReason("");
    setVerifyKesimpulan("Memenuhi syarat kepatuhan");

    const def = simakDefs.find((d) => d.kode === row.kode_simak);
    const initialPenilaian: Record<string, { hasil: "SESUAI" | "TIDAK" | "NA"; temuan: string; skor: number }> = {};
    for (const b of def?.butir ?? []) {
      initialPenilaian[b.id] = {
        hasil: "SESUAI",
        temuan: "",
        skor: Number(b.bobot_skor),
      };
    }
    setVerifyPenilaian(initialPenilaian);

    setLoadingVerifyDetail(true);
    try {
      const res = await apiFetch<{ items: NonNullable<typeof verifyDetail>[] }>(
        `/api/simak/isian?permintaan_id=${row.id}`
      );
      const found = res.items.find((x) => x.id === row.isian_id) ?? res.items[0] ?? null;
      setVerifyDetail(found);
      if (found?.kesimpulan) setVerifyKesimpulan(found.kesimpulan);
      if (found?.penilaian?.length) {
        const merged = { ...initialPenilaian };
        for (const p of found.penilaian) {
          merged[p.simak_butir_id] = {
            hasil: p.hasil,
            temuan: p.temuan ?? "",
            skor: Number(p.skor),
          };
        }
        setVerifyPenilaian(merged);
      }
    } catch (e) {
      swalError((e as Error).message);
    } finally {
      setLoadingVerifyDetail(false);
    }
  }

  async function submitVerifySimak(e: React.FormEvent) {
    e.preventDefault();
    if (!verifyTarget) return;
    if (verifyDecision === "BATAL_VERIFIKASI") {
      const ok = await swalConfirm(`Batalkan verifikasi simak ${verifyTarget.kode}?`, {
        title: "Batal Verifikasi",
        confirmText: "Ya, Batalkan",
        danger: true,
      });
      if (!ok) return;
    }
    const kodeSimak = verifyTarget.kode;
    try {
      const def = simakDefs.find((d) => d.kode === verifyTarget.kode);
      const penilaian =
        def?.butir.map((b) => {
          const item = verifyPenilaian[b.id];
          if (item) {
            return {
              simak_butir_id: b.id,
              hasil: item.hasil,
              temuan: item.temuan.trim() ? item.temuan.trim() : null,
              skor: Number(item.skor),
            };
          }
          return {
            simak_butir_id: b.id,
            hasil: verifyDecision === "TERVERIFIKASI" ? ("SESUAI" as const) : ("TIDAK" as const),
            skor: verifyDecision === "TERVERIFIKASI" ? Number(b.bobot_skor) : 0,
          };
        }) ?? [];

      await apiFetch(`/api/simak/isian/${verifyTarget.isianId}/verify`, {
        method: "POST",
        body: {
          keputusan: verifyDecision,
          alasan: verifyReason,
          ...(verifyDecision === "TERVERIFIKASI" ? { kesimpulan: verifyKesimpulan } : {}),
          penilaian,
        },
      });
      setVerifyTarget(null);
      setVerifyDetail(null);
      setVerifyReason("");
      setVerifyPenilaian({});
      await loadAll();
      await swalSuccess(`Simak ${kodeSimak} diproses (${verifyDecision}).`);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function createLap(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/laporan-pengawasan", {
        method: "POST",
        body: {
          jenis: lapJenis,
          jenis_tertib: cfg.enumVal,
          tahun: lapTahun,
          periode: lapPeriode,
          judul: lapJudul,
          ...(lapCatatan.trim() ? { ringkasan: { catatan: lapCatatan.trim() } } : {}),
          ...(lapFile ? { file_id: lapFile.id } : {}),
        },
      });
      setLapJenis("RUTIN");
      setLapJudul("");
      setLapCatatan("");
      setLapFile(null);
      setShowCreateLapModal(false);
      await loadAll();
      await swalSuccess("Draf laporan pengawasan dibuat.");
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function openLapDetail(id: string) {
    try {
      const det = await apiFetch<NonNullable<typeof lapDetail>>(`/api/laporan-pengawasan/${id}`);
      setLapDetail(det);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function deleteLap(id: string, judul?: string) {
    const ok = await swalConfirm(
      judul ? `Hapus laporan "${judul}"?` : "Hapus laporan pengawasan ini?",
      {
        title: "Hapus Laporan",
        confirmText: "Ya, Hapus",
        danger: true,
      }
    );
    if (!ok) return;
    try {
      await apiFetch(`/api/laporan-pengawasan/${id}`, { method: "DELETE" });
      if (lapDetail?.id === id) setLapDetail(null);
      await loadAll();
      await swalSuccess("Laporan dihapus.");
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  async function generateTahunan() {
    const targetTahun = lapTahunFilter ? Number(lapTahunFilter) : lapTahun;
    try {
      const res = await apiFetch<{ judul: string }>("/api/laporan-pengawasan/generate-tahunan", {
        method: "POST",
        body: { tahun: targetTahun, jenis_tertib: cfg.enumVal },
      });
      await loadAll();
      await swalSuccess(`Laporan tahunan dibuat: ${res.judul}`);
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Tahapan Pengawasan">
        {[
          { key: "perencanaan" as const, label: "Perencanaan Pengawasan" },
          { key: "simak" as const, label: "Pelaksanaan Pengawasan" },
          { key: "rekomendasi" as const, label: "Rekomendasi dan Tindak Lanjut" },
          { key: "pelaporan" as const, label: "Pelaporan" },
        ].map((st) => (
          <button
            key={st.key}
            type="button"
            role="tab"
            aria-selected={tab === st.key}
            className={`tab-btn ${tab === st.key ? "active" : ""}`}
            onClick={() => setTab(st.key)}
          >
            {st.label}
          </button>
        ))}
      </div>

      {tab === "perencanaan" && (() => {
        const activePlan = rencanaList.find((r) => r.id === selectedRencanaId) ?? null;
        const paguNum = Number(activePlan?.anggaran_pagu ?? 0);
        const realisasiNum = Number(activePlan?.anggaran_realisasi ?? 0);
        const serapanPct = paguNum > 0 ? Math.min(100, Math.round((realisasiNum / paguNum) * 100)) : 0;
        const scheduledCount = rencanaDetail?.objek.filter((o) => o.jadwal_mulai && o.jadwal_selesai).length ?? 0;
        const mappedCount = rencanaDetail?.objek.length ?? activePlan?.jumlah_objek ?? 0;
        const teamCount = rencanaDetail?.penugasan.length ?? activePlan?.jumlah_penugasan ?? 0;

        const planModules = [
          {
            key: "personalia" as const,
            category: "Personalia",
            title: "SDM Pengawas (Personalia)",
            desc: "Penugasan personil pengawas beserta nomor dan tanggal SK.",
            meta: `${teamCount} personil`,
            Icon: Users,
          },
          {
            key: "penjadwalan" as const,
            category: "Penjadwalan",
            title: "Jadwal Pelaksanaan",
            desc: "Penjadwalan waktu pengawasan untuk setiap objek terpetakan.",
            meta: `${scheduledCount}/${mappedCount} terjadwal`,
            Icon: CalendarRange,
          },
          {
            key: "finansial" as const,
            category: "Finansial",
            title: "Pagu & Realisasi Anggaran",
            desc: "Pengaturan sumber dana, pagu, dan realisasi serapan anggaran.",
            meta: paguNum > 0 ? `Serapan ${serapanPct}%` : "Belum diatur",
            Icon: Wallet,
          },
          {
            key: "objek" as const,
            category: "Objek",
            title: "Pemetaan Objek Pengawasan",
            desc: "Daftar objek konstruksi dalam kewenangan yang masuk rencana.",
            meta: `${mappedCount} objek`,
            Icon: MapPin,
          },
          {
            key: "target" as const,
            category: "Target",
            title: "Target & Sasaran Pengawasan",
            desc: "Catatan target kualitatif dan sasaran kinerja pengawasan.",
            meta: activePlan?.catatan_target ? "Target tercatat" : `${mappedCount} sasaran`,
            Icon: Target,
          },
        ];

        const monthLabels = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agt", "Sep", "Okt", "Nov", "Des"];

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="filter-toolbar">
              <div className="filter-toolbar-controls">
                <div className="tabs" style={{ borderBottom: "none" }}>
                  <button
                    type="button"
                    className={`tab-btn ${planMode === "rencana" ? "active" : ""}`}
                    onClick={() => setPlanMode("rencana")}
                  >
                    Rencana Kerja Aktif
                  </button>
                  <button
                    type="button"
                    className={`tab-btn ${planMode === "rekap" ? "active" : ""}`}
                    onClick={() => setPlanMode("rekap")}
                  >
                    Rekap Tahunan Kabupaten
                  </button>
                </div>
              </div>
              {planMode === "rencana" && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowPlanListModal(true)}
                  >
                    <ListChecks size={15} strokeWidth={1.7} />
                    <span>Kelola Rencana ({rencanaList.length})</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setShowCreateRencana(true)}
                  >
                    <Plus size={15} strokeWidth={1.75} />
                    <span>Buat Rencana</span>
                  </button>
                </div>
              )}
            </div>

            {planMode === "rekap" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div className="tabs">
                  {(
                    [
                      { key: "SDM", label: "SDM" },
                      { key: "TIMELINE", label: "Jadwal" },
                      { key: "ANGGARAN", label: "Anggaran" },
                      { key: "PEMETAAN", label: "Pemetaan" },
                      { key: "TARGET", label: "Target" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      className={`tab-btn ${rekapModul === m.key ? "active" : ""}`}
                      onClick={() => setRekapModul(m.key)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <PerencanaanRekapPanel
                  key={rekapModul}
                  modul={rekapModul}
                  defaultYear={activePlan?.tahun ?? renTahun}
                  suggestedSdmCount={rekapModul === "SDM" ? teamCount || petugasList.length : undefined}
                  suggestedAnggaran={rekapModul === "ANGGARAN" ? paguNum || undefined : undefined}
                />
              </div>
            ) : planSection === "menu" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {activePlan ? (
                  <div
                    className="card card-pad"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "12px",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span className="mono" style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--accent)" }}>
                          {activePlan.tahun}
                        </span>
                        <span style={{ fontSize: "15px", fontWeight: 600, color: "var(--ink)" }}>
                          {activePlan.judul}
                        </span>
                        <StatusBadge status={activePlan.status} />
                      </div>
                      <span className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                        {mappedCount} objek · {teamCount} personil · Pagu Rp {paguNum.toLocaleString("id-ID")}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      {activePlan.status === "DRAFT" && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => sahkanRencana(activePlan.id, "AKTIF_DISAHKAN")}
                        >
                          Sahkan Rencana
                        </button>
                      )}
                      {activePlan.status === "AKTIF_DISAHKAN" && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => sahkanRencana(activePlan.id, "SELESAI")}
                          >
                            Tandai Selesai
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => sahkanRencana(activePlan.id, "DRAFT")}
                          >
                            Batal Pengesahan
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setShowPlanListModal(true)}
                      >
                        Ganti Rencana
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="card card-pad"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "12px",
                      flexWrap: "wrap",
                      background: "var(--surface-hover)",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--ink)" }}>Belum ada rencana</div>
                      <div style={{ fontSize: "13px", color: "var(--ink-muted)" }}>
                        Buat rencana untuk memulai perencanaan pengawasan.
                      </div>
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreateRencana(true)}>
                      <Plus size={15} strokeWidth={1.75} />
                      <span>Buat Rencana</span>
                    </button>
                  </div>
                )}

                <div className="plan-menu-grid">
                  {planModules.map((mod) => {
                    const Icon = mod.Icon;
                    return (
                      <button
                        key={mod.key}
                        type="button"
                        onClick={() => setPlanSection(mod.key)}
                        className="plan-menu-card"
                      >
                        <div className="plan-menu-pill">{mod.category}</div>
                        <div className="plan-menu-icon">
                          <Icon size={22} strokeWidth={1.75} />
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                          <div style={{ fontSize: "16.5px", fontWeight: 700, color: "#0f294a", lineHeight: 1.25 }}>
                            {mod.title}
                          </div>
                          <div style={{ fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.5 }}>
                            {mod.desc}
                          </div>
                        </div>
                        <div
                          style={{
                            width: "100%",
                            paddingTop: "10px",
                            borderTop: "1px solid #f1f5f9",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "8px",
                            fontSize: "12.5px",
                          }}
                        >
                          <span className="mono" style={{ color: "var(--ink-muted)" }}>{mod.meta}</span>
                          <span style={{ color: "var(--accent)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            Buka <ChevronRight size={14} strokeWidth={2} />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div
                  className="card card-pad"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPlanSection("menu")}
                  >
                    <ArrowLeft size={15} strokeWidth={1.75} />
                    <span>Kembali</span>
                  </button>

                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowPlanListModal(true)}
                      title={activePlan ? `${activePlan.tahun} - ${activePlan.judul}` : "Pilih rencana"}
                    >
                      <ListChecks size={14} strokeWidth={1.7} />
                      <span>{activePlan ? `${activePlan.tahun} · Ganti Rencana` : "Pilih Rencana"}</span>
                    </button>
                    {activePlan && (
                      <>
                        {planSection === "personalia" && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAssignPetugasModal(true)}>
                            <Plus size={15} strokeWidth={1.75} />
                            <span>Tugaskan Personil</span>
                          </button>
                        )}
                        {planSection === "penjadwalan" && rencanaDetail && rencanaDetail.objek.length > 0 && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowScheduleModal(true)}>
                            <Pencil size={14} strokeWidth={1.75} />
                            <span>Atur Jadwal</span>
                          </button>
                        )}
                        {planSection === "finansial" && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowFinansialModal(true)}>
                            <Pencil size={14} strokeWidth={1.75} />
                            <span>Atur Anggaran</span>
                          </button>
                        )}
                        {planSection === "objek" && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddObjekModal(true)}>
                            <Plus size={15} strokeWidth={1.75} />
                            <span>Petakan Objek</span>
                          </button>
                        )}
                        {planSection === "target" && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowTargetModal(true)}>
                            <Pencil size={14} strokeWidth={1.75} />
                            <span>Ubah Target</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {planSection === "personalia" && (
                    <>
                      {activePlan ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>
                              Personil Rencana
                            </h3>
                            <span className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                              {teamCount} personil
                            </span>
                          </div>
                          <div className="table-wrap">
                            {!rencanaDetail || rencanaDetail.penugasan.length === 0 ? (
                              <EmptyState text="Belum ada personil." />
                            ) : (
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th>Nama</th>
                                    <th>NIP</th>
                                    <th>Jabatan</th>
                                    <th>No. SK</th>
                                    <th>Tanggal</th>
                                    <th>Aksi</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {rencanaDetail.penugasan.map((pg) => (
                                    <tr key={pg.id}>
                                      <td><CompactCell text={pg.nama} bold title="Personil" /></td>
                                      <td className="mono">{pg.nip}</td>
                                      <td>
                                        <CompactCell
                                          text={pg.jabatan}
                                          title="Detail Penugasan"
                                          details={[
                                            { label: "Nama", value: pg.nama },
                                            { label: "Jabatan", value: pg.jabatan },
                                            { label: "Peran", value: pg.peran },
                                            { label: "No. SK", value: pg.no_sk, mono: true },
                                          ]}
                                        />
                                      </td>
                                      <td className="mono">{pg.no_sk}</td>
                                      <td className="mono">{String(pg.tanggal_sk).slice(0, 10)}</td>
                                      <td>
                                        <div className="table-actions">
                                          <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={() =>
                                              setEditPenugasanTarget({
                                                id: pg.id,
                                                no_sk: pg.no_sk,
                                                tanggal_sk: String(pg.tanggal_sk).slice(0, 10),
                                              })
                                            }
                                          >
                                            Ubah SK
                                          </button>
                                          <button
                                            type="button"
                                            className="btn btn-danger btn-sm"
                                            onClick={async () => {
                                              const ok = await swalConfirm("Lepas personil ini dari rencana?", {
                                                title: "Lepas Personil",
                                                confirmText: "Ya, Lepas",
                                                danger: true,
                                              });
                                              if (!ok) return;
                                              try {
                                                await apiFetch(`/api/rencana/${selectedRencanaId}/penugasan?penugasan_id=${pg.id}`, {
                                                  method: "DELETE",
                                                });
                                                await loadAll();
                                                await swalSuccess("Personil dilepas dari rencana.");
                                              } catch (e) {
                                                swalError((e as Error).message);
                                              }
                                            }}
                                          >
                                            Lepas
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
                      ) : (
                        <EmptyState text="Pilih rencana terlebih dahulu." />
                      )}
                    </>
                  )}

                  {planSection === "penjadwalan" && (
                    <>
                      {activePlan ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                          <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>
                            Jadwal ({activePlan.tahun})
                          </h3>
                          {rencanaDetail && rencanaDetail.objek.length > 0 ? (
                            <div className="table-wrap">
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th style={{ minWidth: "200px" }}>Objek</th>
                                    <th style={{ minWidth: "150px" }}>Periode</th>
                                    <th style={{ minWidth: "320px" }}>
                                      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", textAlign: "center", fontSize: "11px" }}>
                                        {monthLabels.map((m) => (
                                          <span key={m}>{m}</span>
                                        ))}
                                      </div>
                                    </th>
                                    <th>Aksi</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {rencanaDetail.objek.map((o) => {
                                    const startStr = o.jadwal_mulai?.slice(0, 10) ?? null;
                                    const endStr = o.jadwal_selesai?.slice(0, 10) ?? null;
                                    const startM = startStr ? Math.max(0, Math.min(11, Number(startStr.slice(5, 7)) - 1)) : 0;
                                    const endM = endStr ? Math.max(startM, Math.min(11, Number(endStr.slice(5, 7)) - 1)) : startM;
                                    const leftPct = (startM / 12) * 100;
                                    const widthPct = ((endM - startM + 1) / 12) * 100;
                                    return (
                                      <tr key={o.id}>
                                        <td>
                                          <CompactCell
                                            text={o.nama}
                                            bold
                                            title="Detail Objek"
                                            details={[
                                              { label: "Nama", value: o.nama },
                                              { label: "Tipe", value: o.tipe, mono: true },
                                              { label: "Lokasi", value: o.lokasi },
                                              { label: "Periode", value: startStr && endStr ? `${startStr} s.d. ${endStr}` : "-" },
                                            ]}
                                          />
                                        </td>
                                        <td className="mono" style={{ fontSize: "12px" }}>
                                          {startStr && endStr ? `${startStr} s.d. ${endStr}` : "-"}
                                        </td>
                                        <td>
                                          <div style={{ position: "relative", height: "16px", background: "var(--bg)", borderRadius: "4px", border: "1px solid var(--border)" }}>
                                            {startStr && endStr && (
                                              <div
                                                title={`${startStr} — ${endStr}`}
                                                style={{
                                                  position: "absolute",
                                                  top: "3px",
                                                  bottom: "3px",
                                                  left: `${leftPct}%`,
                                                  width: `${widthPct}%`,
                                                  background: "var(--accent)",
                                                  borderRadius: "3px",
                                                }}
                                              />
                                            )}
                                          </div>
                                        </td>
                                        <td>
                                          <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={() => {
                                              setEditScheduleRowId(o.id);
                                              setEditJadwalMulai(o.jadwal_mulai?.slice(0, 10) ?? `${activePlan.tahun}-02-01`);
                                              setEditJadwalSelesai(o.jadwal_selesai?.slice(0, 10) ?? `${activePlan.tahun}-11-30`);
                                              setShowScheduleModal(true);
                                            }}
                                          >
                                            Atur Jadwal
                                          </button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <EmptyState text="Belum ada objek." />
                          )}
                        </div>
                      ) : (
                        <EmptyState text="Pilih rencana terlebih dahulu." />
                      )}
                    </>
                  )}

                  {planSection === "finansial" && (
                    <>
                      {activePlan ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                          <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Anggaran Rencana</h3>
                          <div className="grid-cards">
                            <StatCard label="Pagu" value={`Rp ${paguNum.toLocaleString("id-ID")}`} meta={activePlan.sumber_dana_nama ?? "Belum diatur"} />
                            <StatCard label="Realisasi" value={`Rp ${realisasiNum.toLocaleString("id-ID")}`} meta={`Sisa Rp ${Math.max(0, paguNum - realisasiNum).toLocaleString("id-ID")}`} />
                            <StatCard label="Serapan" value={`${serapanPct}%`} />
                          </div>
                          <div style={{ height: "8px", background: "var(--bg)", borderRadius: "999px", overflow: "hidden", border: "1px solid var(--border)" }}>
                            <div style={{ width: `${serapanPct}%`, height: "100%", background: "var(--accent)", transition: "width 320ms var(--ease)" }} />
                          </div>
                        </div>
                      ) : (
                        <EmptyState text="Pilih rencana terlebih dahulu." />
                      )}
                    </>
                  )}

                  {planSection === "objek" && (
                    <>
                      {activePlan ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Objek Dipetakan</h3>
                            <span className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{mappedCount} objek</span>
                          </div>
                          <div className="table-wrap">
                            {!rencanaDetail || rencanaDetail.objek.length === 0 ? (
                              <EmptyState text="Belum ada objek." />
                            ) : (
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th>Nama</th>
                                    <th>Tipe</th>
                                    <th>Lokasi</th>
                                    <th>Koordinat</th>
                                    <th>Jadwal</th>
                                    <th>Aksi</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {rencanaDetail.objek.map((o) => (
                                    <tr key={o.id}>
                                      <td><CompactCell text={o.nama} bold title="Objek" /></td>
                                      <td className="mono">{o.tipe}</td>
                                      <td><CompactCell text={o.lokasi} maxWidth="180px" title="Lokasi" /></td>
                                      <td className="mono">{o.koordinat ?? "-"}</td>
                                      <td className="mono" style={{ fontSize: "12px" }}>
                                        {o.jadwal_mulai && o.jadwal_selesai
                                          ? `${o.jadwal_mulai.slice(0, 10)} s.d. ${o.jadwal_selesai.slice(0, 10)}`
                                          : "-"}
                                      </td>
                                      <td>
                                        <div className="table-actions">
                                          <button
                                            type="button"
                                            className="btn btn-danger btn-sm"
                                            onClick={async () => {
                                              const ok = await swalConfirm(`Hapus objek "${o.nama}" dari rencana ini?`, {
                                                title: "Hapus Pemetaan Objek",
                                                confirmText: "Ya, Hapus",
                                                danger: true,
                                              });
                                              if (!ok) return;
                                              try {
                                                await apiFetch(`/api/rencana/${selectedRencanaId}/objek?rencana_objek_id=${o.id}`, {
                                                  method: "DELETE",
                                                });
                                                await loadAll();
                                                await swalSuccess("Objek dihapus dari rencana.");
                                              } catch (e) {
                                                swalError((e as Error).message);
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
                      ) : (
                        <EmptyState text="Pilih rencana terlebih dahulu." />
                      )}
                    </>
                  )}

                  {planSection === "target" && (
                    <>
                      {activePlan && (
                        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                          <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Target Rencana</h3>
                          <div className="grid-cards">
                            <StatCard label="Objek" value={mappedCount} />
                            <StatCard label="Personil" value={teamCount} />
                            <StatCard label="Status" value={activePlan.status === "DRAFT" ? "Draf" : activePlan.status === "AKTIF_DISAHKAN" ? "Disahkan" : "Selesai"} />
                          </div>
                          <div
                            style={{
                              padding: "12px 14px",
                              borderRadius: "10px",
                              background: "#f8fafc",
                              border: "1px solid var(--border)",
                            }}
                          >
                            <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink-muted)", marginBottom: "4px" }}>
                              Catatan Target
                            </div>
                            <div style={{ fontSize: "14px", color: "var(--ink)" }}>
                              {activePlan.catatan_target?.trim() ? activePlan.catatan_target : "Belum ada catatan."}
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* 1. Modal HeroUI: Buat Rencana */}
            <HeroModal
              isOpen={showCreateRencana}
              onOpenChange={setShowCreateRencana}
              title="Buat Rencana"
              icon={<FolderKanban size={18} strokeWidth={1.75} />}
              size="lg"
              maxWidth="620px"
            >
              <form onSubmit={createRencana} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div>
                  <label className="label" htmlFor="r-judul">Judul *</label>
                  <input
                    id="r-judul"
                    className="input"
                    placeholder="Judul"
                    value={renJudul}
                    onChange={(e) => setRenJudul(e.target.value)}
                    required
                  />
                </div>
                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="r-tahun">Tahun *</label>
                    <YearSelect
                      id="r-tahun"
                      value={renTahun}
                      onChangeYear={(y) => setRenTahun(Number(y))}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="r-sumber">Sumber Dana</label>
                    <SumberDanaField
                      id="r-sumber"
                      value={renSumberDanaId}
                      onChange={setRenSumberDanaId}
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
                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="r-pagu">Pagu (Rp) *</label>
                    <CurrencyInput
                      id="r-pagu"
                      value={renPagu}
                      onValueChange={setRenPagu}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="r-target">Catatan Target &amp; Sasaran</label>
                    <input
                      id="r-target"
                      className="input"
                      placeholder="Sasaran"
                      value={renCatatanTarget}
                      onChange={(e) => setRenCatatanTarget(e.target.value)}
                    />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowCreateRencana(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Simpan Draf
                  </button>
                </div>
              </form>
            </HeroModal>

            {/* 2. Modal HeroUI: Daftar Rencana */}
            <HeroModal
              isOpen={showPlanListModal}
              onOpenChange={setShowPlanListModal}
              title="Daftar Rencana"
              icon={<ListChecks size={18} strokeWidth={1.75} />}
              size="lg"
              maxWidth="920px"
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
                  <div style={{ width: "160px" }}>
                    <AppSelect aria-label="Filter Tahun Rencana" value={renTahunFilter} onChange={(e) => setRenTahunFilter(e.target.value)}>
                      <option value="">Semua Tahun</option>
                      <option value="2026">2026</option>
                      <option value="2025">2025</option>
                      <option value="2024">2024</option>
                    </AppSelect>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setShowPlanListModal(false);
                      setShowCreateRencana(true);
                    }}
                  >
                    <Plus size={15} strokeWidth={1.75} />
                    <span>Buat Rencana</span>
                  </button>
                </div>
                <div className="table-wrap">
                {rencanaList.length === 0 ? (
                  <EmptyState text="Belum ada rencana." />
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Tahun</th>
                        <th>Judul</th>
                        <th>Dana & Pagu</th>
                        <th>Objek / Tim</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rencanaList.map((r) => (
                        <tr key={r.id}>
                          <td className="mono">{r.tahun}</td>
                          <td>
                            <CompactCell
                              text={r.judul}
                              bold
                              title="Detail Rencana"
                              details={[
                                { label: "Judul", value: r.judul },
                                { label: "Target", value: r.catatan_target },
                                { label: "Sumber Dana", value: r.sumber_dana_nama ?? "-" },
                                { label: "Pagu", value: `Rp ${Number(r.anggaran_pagu).toLocaleString("id-ID")}`, mono: true },
                                { label: "Realisasi", value: `Rp ${Number(r.anggaran_realisasi ?? 0).toLocaleString("id-ID")}`, mono: true },
                              ]}
                            />
                          </td>
                          <td className="mono">
                            Rp {Number(r.anggaran_pagu).toLocaleString("id-ID")}
                          </td>
                          <td className="mono">{r.jumlah_objek} / {r.jumlah_penugasan ?? 0}</td>
                          <td><StatusBadge status={r.status} /></td>
                          <td>
                            <div className="table-actions">
                            <button
                              type="button"
                              className={`btn btn-sm ${selectedRencanaId === r.id ? "btn-primary" : "btn-secondary"}`}
                              onClick={() => {
                                setSelectedRencanaId(r.id);
                                setShowPlanListModal(false);
                              }}
                            >
                              {selectedRencanaId === r.id ? "Aktif" : "Pilih"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => renameRencana(r.id, r.judul)}
                            >
                              Ubah Judul
                            </button>
                            {r.status === "DRAFT" && (
                              <>
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => sahkanRencana(r.id, "AKTIF_DISAHKAN")}>
                                  Sahkan
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={async () => {
                                    const ok = await swalConfirm(`Hapus rencana draf "${r.judul}"?`, {
                                      title: "Hapus Rencana",
                                      confirmText: "Ya, Hapus",
                                      danger: true,
                                    });
                                    if (!ok) return;
                                    try {
                                      await apiFetch(`/api/rencana/${r.id}`, { method: "DELETE" });
                                      if (selectedRencanaId === r.id) setSelectedRencanaId("");
                                      await loadAll();
                                      await swalSuccess("Rencana dihapus.");
                                    } catch (e) {
                                      swalError((e as Error).message);
                                    }
                                  }}
                                >
                                  Hapus
                                </button>
                              </>
                            )}
                            {r.status === "AKTIF_DISAHKAN" && (
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => sahkanRencana(r.id, "SELESAI")}>
                                Selesai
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
            </HeroModal>

            {/* 3. Modal HeroUI: Tugaskan Personil */}
            <HeroModal
              isOpen={showAssignPetugasModal}
              onOpenChange={setShowAssignPetugasModal}
              title="Tugaskan Personil"
              icon={<Users size={18} strokeWidth={1.75} />}
              size="md"
              maxWidth="540px"
            >
              <form onSubmit={assignPetugasRencana} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div>
                  <label className="label" htmlFor="map-pet">Petugas *</label>
                  <AppSelect id="map-pet" value={assignPetugasId} onChange={(e) => setAssignPetugasId(e.target.value)} required>
                    <option value="">Pilih</option>
                    {petugasList.map((p) => (
                      <option key={p.id} value={p.id}>{p.nama} — {p.jabatan}</option>
                    ))}
                  </AppSelect>
                </div>
                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="map-sk">No. SK *</label>
                    <input
                      id="map-sk"
                      className="input mono"
                      placeholder="Nomor"
                      value={assignNoSk}
                      onChange={(e) => setAssignNoSk(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="map-tgl">Tanggal *</label>
                    <input
                      id="map-tgl"
                      type="date"
                      className="input mono"
                      value={assignTglSk}
                      onChange={(e) => setAssignTglSk(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowAssignPetugasModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Tugaskan
                  </button>
                </div>
              </form>
            </HeroModal>

            {/* 4. Modal HeroUI: Atur Jadwal */}
            <HeroModal
              isOpen={showScheduleModal}
              onOpenChange={setShowScheduleModal}
              title="Atur Jadwal"
              icon={<CalendarRange size={18} strokeWidth={1.75} />}
              size="md"
              maxWidth="540px"
            >
              <form onSubmit={updateObjekSchedule} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div>
                  <label className="label" htmlFor="sch-obj">Objek *</label>
                  <AppSelect
                    id="sch-obj"
                    value={editScheduleRowId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setEditScheduleRowId(id);
                      const found = rencanaDetail?.objek.find((o) => o.id === id);
                      if (found && activePlan) {
                        setEditJadwalMulai(found.jadwal_mulai?.slice(0, 10) ?? `${activePlan.tahun}-02-01`);
                        setEditJadwalSelesai(found.jadwal_selesai?.slice(0, 10) ?? `${activePlan.tahun}-11-30`);
                      }
                    }}
                    required
                  >
                    {(rencanaDetail?.objek ?? []).map((o) => (
                      <option key={o.id} value={o.id}>[{o.tipe}] {o.nama}</option>
                    ))}
                  </AppSelect>
                </div>
                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="sch-start">Tanggal Mulai *</label>
                    <input
                      id="sch-start"
                      type="date"
                      className="input mono"
                      value={editJadwalMulai}
                      onChange={(e) => setEditJadwalMulai(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="sch-end">Tanggal Selesai *</label>
                    <input
                      id="sch-end"
                      type="date"
                      className="input mono"
                      value={editJadwalSelesai}
                      onChange={(e) => setEditJadwalSelesai(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowScheduleModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Simpan
                  </button>
                </div>
              </form>
            </HeroModal>

            {/* 5. Modal HeroUI: Atur Anggaran */}
            <HeroModal
              isOpen={showFinansialModal}
              onOpenChange={setShowFinansialModal}
              title="Atur Anggaran"
              icon={<Wallet size={18} strokeWidth={1.75} />}
              size="md"
              maxWidth="540px"
            >
              <form onSubmit={updateRencanaFinansial} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div>
                  <label className="label" htmlFor="fin-sd">Sumber Dana</label>
                  <SumberDanaField
                    id="fin-sd"
                    value={editSumberDanaId}
                    onChange={setEditSumberDanaId}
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
                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="fin-pagu">Pagu (Rp) *</label>
                    <CurrencyInput id="fin-pagu" value={editPagu} onValueChange={setEditPagu} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="fin-real">Realisasi (Rp) *</label>
                    <CurrencyInput id="fin-real" value={editRealisasi} onValueChange={setEditRealisasi} required />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowFinansialModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Simpan
                  </button>
                </div>
              </form>
            </HeroModal>

            {/* 6. Modal HeroUI: Petakan Objek */}
            <HeroModal
              isOpen={showAddObjekModal}
              onOpenChange={setShowAddObjekModal}
              title="Petakan Objek"
              icon={<MapPin size={18} strokeWidth={1.75} />}
              size="md"
              maxWidth="540px"
            >
              <form onSubmit={addObjekToRencana} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div>
                  <label className="label" htmlFor="map-obj">Objek *</label>
                  <AppSelect id="map-obj" value={assignObjekId} onChange={(e) => setAssignObjekId(e.target.value)} required>
                    <option value="">Pilih</option>
                    {objekVerified.map((o) => (
                      <option key={o.id} value={o.id}>[{o.tipe}] {o.nama}</option>
                    ))}
                  </AppSelect>
                </div>
                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="map-jm">Mulai</label>
                    <input id="map-jm" type="date" className="input mono" value={assignJadwalMulai} onChange={(e) => setAssignJadwalMulai(e.target.value)} />
                  </div>
                  <div>
                    <label className="label" htmlFor="map-js">Selesai</label>
                    <input id="map-js" type="date" className="input mono" value={assignJadwalSelesai} onChange={(e) => setAssignJadwalSelesai(e.target.value)} />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowAddObjekModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Tambah
                  </button>
                </div>
              </form>
            </HeroModal>

            {/* 7. Modal HeroUI: Target */}
            <HeroModal
              isOpen={showTargetModal}
              onOpenChange={setShowTargetModal}
              title="Catatan Target & Sasaran"
              icon={<Target size={18} strokeWidth={1.75} />}
              size="md"
              maxWidth="540px"
            >
              <form onSubmit={updateRencanaTarget} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div>
                  <label className="label" htmlFor="tgt-catatan">Catatan Target &amp; Sasaran</label>
                  <textarea
                    id="tgt-catatan"
                    className="textarea"
                    placeholder="Sasaran"
                    value={editCatatanTarget}
                    onChange={(e) => setEditCatatanTarget(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowTargetModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Simpan
                  </button>
                </div>
              </form>
            </HeroModal>
          </div>
        );
      })()}

      {tab === "simak" && (() => {
        const totalRows = simakData?.total ?? simakData?.items.length ?? 0;
        const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
        const verifyDef = verifyTarget ? simakDefs.find((d) => d.kode === verifyTarget.kode) ?? null : null;
        const luringDef = luringTarget ? simakDefs.find((d) => d.kode === luringTarget.kode) ?? null : null;
        const fieldLabels: Record<string, string> = {};
        for (const f of verifyDef?.fields ?? []) fieldLabels[f.kunci] = f.label;
        const mappedPlanObjek =
          reqRencanaId && reqRencanaId === selectedRencanaId && (rencanaDetail?.objek.length ?? 0) > 0
            ? rencanaDetail!.objek.map((o) => ({ id: o.objek_id, nama: o.nama }))
            : objekVerified;

        return (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {simakData && (
            <div className="grid-cards">
              <StatCard label="Total Dokumen" value={simakData.kartu.total} />
              <StatCard label="Antrean Verifikasi" value={simakData.kartu.antrean_verifikasi} />
              <StatCard label="Terverifikasi" value={simakData.kartu.terverifikasi} />
              <StatCard label="Ditolak" value={simakData.kartu.ditolak} />
            </div>
          )}

          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari"
                  aria-label="Cari daftar simak"
                  value={searchText}
                  onChange={(e) => { setSearchText(e.target.value); setPage(1); }}
                />
              </div>
              <AppSelect compact style={{ width: "178px" }} aria-label="Filter status simak" value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}>
                <option value="">Semua Status</option>
                <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
                <option value="TERVERIFIKASI">Verified</option>
                <option value="DITOLAK">Rejected</option>
                <option value="DRAFT">Draf</option>
                <option value="DIMINTA">Diminta</option>
                <option value="TIDAK_MENYAMPAIKAN">Tidak Menyampaikan</option>
                <option value="LEWAT_TENGGAT_PERBAIKAN">Lewat Tenggat Perbaikan</option>
              </AppSelect>
              <YearSelect compact emptyLabel="Semua Tahun" style={{ width: "134px" }} aria-label="Filter tahun simak" value={filterTahun} onChangeYear={(y) => { setFilterTahun(y); setPage(1); }} />
              <AppSelect compact style={{ width: "106px" }} aria-label="Jumlah baris" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
                <option value={10}>10 / hal</option>
                <option value={25}>25 / hal</option>
                <option value={50}>50 / hal</option>
                <option value={100}>100 / hal</option>
              </AppSelect>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearchText("");
                  setFilterStatus("");
                  setFilterTahun("");
                  setActiveKode("");
                  setPage(1);
                }}
              >
                <RotateCcw size={13} strokeWidth={1.75} />
                <span>Reset</span>
              </button>
              <a
                href={`/api/export?table=simak&format=xlsx&jenis_tertib=${cfg.enumVal}${filterTahun ? `&tahun=${filterTahun}` : ""}`}
                className="btn btn-secondary btn-sm"
              >
                XLSX
              </a>
              <a
                href={`/api/export?table=simak&format=csv&jenis_tertib=${cfg.enumVal}${filterTahun ? `&tahun=${filterTahun}` : ""}`}
                className="btn btn-secondary btn-sm"
              >
                CSV
              </a>
            </div>
          </div>

          {/* Strip Tab Horizontal Kode Simak (menyamping seperti referensi SIPJAKI) */}
          <div className="card" style={{ padding: "10px 12px", display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label="Geser tab simak ke kiri"
              onClick={() => simakStripRef.current?.scrollBy({ left: -240, behavior: "smooth" })}
              style={{ flexShrink: 0, paddingInline: "8px" }}
            >
              <ChevronLeft size={15} strokeWidth={1.75} />
            </button>
            <div
              ref={simakStripRef}
              role="tablist"
              aria-label="Pilih Daftar Simak"
              style={{
                display: "flex",
                gap: "6px",
                overflowX: "auto",
                flex: 1,
                scrollbarWidth: "none",
                paddingBottom: "2px",
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeKode === ""}
                className={`btn btn-sm ${activeKode === "" ? "btn-primary" : "btn-secondary"}`}
                style={{ whiteSpace: "nowrap", flexShrink: 0 }}
                onClick={() => { setActiveKode(""); setPage(1); }}
              >
                Semua Simak
              </button>
              {cfg.codes.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={activeKode === c}
                  className={`btn btn-sm ${activeKode === c ? "btn-primary" : "btn-secondary"}`}
                  style={{ whiteSpace: "nowrap", flexShrink: 0 }}
                  onClick={() => { setActiveKode(c); setPage(1); }}
                >
                  Daftar Simak {c}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label="Geser tab simak ke kanan"
              onClick={() => simakStripRef.current?.scrollBy({ left: 240, behavior: "smooth" })}
              style={{ flexShrink: 0, paddingInline: "8px" }}
            >
              <ChevronRight size={15} strokeWidth={1.75} />
            </button>
          </div>

          {/* Header Daftar Simak Aktif + Tombol + Tambah Simak */}
          {(() => {
            const curDef = activeKode ? simakDefs.find((d) => d.kode === activeKode) : null;
            return (
              <div
                className="card card-pad"
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>
                    {curDef ? `Daftar Simak ${curDef.kode}` : `Semua Daftar Simak (${cfg.title})`}
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: "13px", color: "var(--ink-muted)" }}>
                    {curDef ? curDef.judul : "Pilih tab Daftar Simak di atas atau klik Tambah Simak untuk mengisi formulir pengawasan."}
                  </p>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {cfg.enumVal === "USAHA" && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowSimakDocsModal(true)}
                    >
                      <FileCheck2 size={15} strokeWidth={1.75} />
                      <span>Lihat Dokumen</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openSendPermintaanModal(activeKode || cfg.codes[0])}
                  >
                    <Send size={15} strokeWidth={1.75} />
                    <span>Kirim Permintaan</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openTambahSimakModal(activeKode || cfg.codes[0])}
                  >
                    <Plus size={15} strokeWidth={1.75} />
                    <span>{activeKode ? `Tambah Simak ${activeKode.toUpperCase()}` : "Tambah Simak"}</span>
                  </button>
                </div>
              </div>
            );
          })()}

          <HeroModal
            isOpen={showSimakDocsModal}
            onOpenChange={setShowSimakDocsModal}
            title={`Dokumen Pelaksanaan Pengawasan (${cfg.title})`}
            size="lg"
            maxWidth="760px"
          >
            {(() => {
              const itemsWithIsian = (simakData?.items ?? []).filter((r) => Boolean(r.isian_id));
              if (itemsWithIsian.length === 0) {
                return <EmptyState text="Belum ada dokumen isian Simak yang tersedia." />;
              }
              return (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Kode</th>
                        <th>Objek</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {itemsWithIsian.map((r) => (
                        <tr key={r.id}>
                          <td className="mono">{r.kode_simak}</td>
                          <td>{r.objek_nama}</td>
                          <td><StatusBadge status={r.status_verifikasi ?? r.status_permintaan} /></td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setShowSimakDocsModal(false);
                                void openVerifySimak(r);
                              }}
                            >
                              Lihat Detail &amp; Berkas
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </HeroModal>

          {(() => {
            const activeSimakDef = activeKode ? simakDefs.find((d) => d.kode === activeKode) : null;
            const dynamicScalarCols = activeSimakDef
              ? activeSimakDef.fields.filter((f) => f.tipe !== "TABLE" && f.tipe !== "TEXTAREA")
              : [];
            const colCount = dynamicScalarCols.length > 0 ? dynamicScalarCols.length + 5 : 6;
            return (
              <div className="table-wrap" style={{ overflowX: "auto" }}>
                <table className="table">
                  <thead>
                    <tr>
                      {dynamicScalarCols.length > 0 ? (
                        <>
                          <th>No</th>
                          <th>Objek</th>
                          {dynamicScalarCols.map((col) => (
                            <th key={col.kunci}>{col.label}</th>
                          ))}
                          <th>Tanggal</th>
                          <th>Status</th>
                          <th>Aksi</th>
                        </>
                      ) : (
                        <>
                          <th>Kode</th>
                          <th>Objek &amp; Sasaran</th>
                          <th>Tenggat</th>
                          <th>Permintaan</th>
                          <th>Isian</th>
                          <th>Aksi</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {!simakData || simakData.items.length === 0 ? (
                      <tr>
                        <td colSpan={colCount} style={{ textAlign: "center", padding: "20px", color: "var(--ink-muted)", fontSize: "13px" }}>
                          Tidak ada data yang tersedia pada tabel ini.
                        </td>
                      </tr>
                    ) : (
                      simakData.items.map((r, rIdx) => (
                        <tr key={r.id}>
                          {dynamicScalarCols.length > 0 ? (
                            <>
                              <td className="mono">{(page - 1) * pageSize + rIdx + 1}</td>
                              <td>
                                <CompactCell
                                  text={r.objek_nama}
                                  bold
                                  title={`Detail Simak ${r.kode_simak}`}
                                  details={[
                                    { label: "Kode Simak", value: r.kode_simak, mono: true },
                                    { label: "Objek", value: r.objek_nama },
                                    { label: "Judul Simak", value: r.judul_simak },
                                    { label: "Sasaran", value: SASARAN_LABELS[r.sasaran_peran] ?? r.sasaran_peran },
                                    { label: "Jenis", value: r.jenis_pengawasan },
                                    { label: "Versi", value: r.versi ? `v${r.versi}` : null, mono: true },
                                    { label: "Alasan Tolak", value: r.alasan_tolak },
                                  ]}
                                />
                              </td>
                              {dynamicScalarCols.map((col) => {
                                const v = r.jawaban?.[col.kunci];
                                const txt = typeof v === "boolean" ? (v ? "Ya" : "Tidak") : v != null && String(v).trim() !== "" ? String(v) : "-";
                                return <td key={col.kunci}><CompactCell text={txt} maxWidth="160px" title={col.label} /></td>;
                              })}
                              <td className="mono">{r.tanggal_pengawasan ? String(r.tanggal_pengawasan).slice(0, 10) : r.tenggat.slice(0, 10)}</td>
                              <td><StatusBadge status={r.status_verifikasi ?? r.status_permintaan} /></td>
                            </>
                          ) : (
                            <>
                              <td className="mono">{r.kode_simak}</td>
                              <td>
                                <CompactCell
                                  text={r.objek_nama}
                                  bold
                                  title="Detail Simak"
                                  details={[
                                    { label: "Objek", value: r.objek_nama },
                                    { label: "Judul Simak", value: r.judul_simak },
                                    { label: "Sasaran", value: SASARAN_LABELS[r.sasaran_peran] ?? r.sasaran_peran },
                                    { label: "Jenis", value: r.jenis_pengawasan },
                                    { label: "Versi", value: r.versi ? `v${r.versi}` : null, mono: true },
                                    { label: "Skor", value: r.skor_total != null ? String(r.skor_total) : null, mono: true },
                                    { label: "Alasan Tolak", value: r.alasan_tolak },
                                  ]}
                                />
                              </td>
                              <td className="mono">{r.tenggat.slice(0, 10)}</td>
                              <td><StatusBadge status={r.status_permintaan} /></td>
                              <td><StatusBadge status={r.status_verifikasi ?? "DRAFT"} /></td>
                            </>
                          )}
                      <td>
                        <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            try {
                              setLuringTarget({
                                permintaanId: r.id,
                                kode: r.kode_simak,
                                objekNama: r.objek_nama,
                              });
                              setLuringJawaban({});
                              setLuringTgl(new Date().toISOString().slice(0, 10));
                              setLuringSurat(null);
                              setLuringBukti(null);
                              setLuringRevisi(r.status_verifikasi === "TERVERIFIKASI");
                              if (r.isian_id) {
                                const det = await apiFetch<{
                                  items: Array<{
                                    tanggal_pengawasan: string | null;
                                    jawaban: Record<string, unknown> | null;
                                    lampiran?: Array<{ file_id: string; jenis: string; nama_asli: string }>;
                                  }>;
                                }>(`/api/simak/isian?permintaan_id=${r.id}`).catch(() => ({ items: [] }));
                                const latest = det.items[0];
                                if (latest?.jawaban) setLuringJawaban(latest.jawaban);
                                if (latest?.tanggal_pengawasan) {
                                  setLuringTgl(String(latest.tanggal_pengawasan).slice(0, 10));
                                }
                                if (latest?.lampiran?.length) {
                                  const surat = latest.lampiran.find((l) => l.jenis === "SURAT_PERNYATAAN");
                                  const bukti = latest.lampiran.find((l) => l.jenis === "BUKTI");
                                  if (surat) setLuringSurat({ id: surat.file_id, nama_asli: surat.nama_asli });
                                  if (bukti) setLuringBukti({ id: bukti.file_id, nama_asli: bukti.nama_asli });
                                }
                              }
                            } catch (e2) {
                              await swalError((e2 as Error).message);
                            }
                          }}
                        >
                          {r.status_verifikasi === "TERVERIFIKASI" ? "Revisi Luring" : "Input Luring"}
                        </button>
                        {r.isian_id && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openVerifySimak(r)}
                          >
                            Periksa
                          </button>
                        )}
                        {r.isian_id && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              try {
                                const det = await apiFetch<{
                                  items: Array<{
                                    id: string;
                                    versi: number;
                                    status_verifikasi: string;
                                    tanggal_pengawasan: string | null;
                                    skor_total: string | number | null;
                                    kesimpulan: string | null;
                                    alasan_tolak: string | null;
                                  }>;
                                }>(`/api/simak/isian?permintaan_id=${r.id}`);
                                setSimakHistoryTarget({
                                  kode: r.kode_simak,
                                  objek_nama: r.objek_nama,
                                  versions: det.items,
                                });
                              } catch (err) {
                                await swalError((err as Error).message);
                              }
                            }}
                          >
                            Riwayat
                          </button>
                        )}
                        {r.isian_id && r.status_verifikasi === "TERVERIFIKASI" && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              const alasan = await swalPrompt({
                                title: "Batal Verifikasi",
                                inputLabel: `Masukkan alasan pembatalan verifikasi simak ${r.kode_simak} (${r.objek_nama}) (minimal 10 karakter):`,
                                placeholder: "Alasan",
                                minLength: 10,
                                input: "textarea",
                              });
                              if (!alasan) return;
                              try {
                                await apiFetch(`/api/simak/isian/${r.isian_id}/verify`, {
                                  method: "POST",
                                  body: { keputusan: "BATAL_VERIFIKASI", alasan },
                                });
                                await loadAll();
                                await swalSuccess("Verifikasi simak dibatalkan.");
                              } catch (err) {
                                await swalError((err as Error).message);
                              }
                            }}
                          >
                            Batal Verifikasi
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setEditSimakTarget({
                              id: r.id,
                              objek_nama: r.objek_nama,
                              tenggat: r.tenggat.slice(0, 10),
                              sasaran_peran: (r.sasaran_peran as "PEMILIK" | "PPK" | "PENYEDIA_BUJK") || "PEMILIK",
                              jenis_pengawasan: (r.jenis_pengawasan as "RUTIN" | "INSIDENTAL") || "RUTIN",
                            })
                          }
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={async () => {
                            const ok = await swalConfirm(`Hapus permintaan simak ${r.kode_simak} untuk "${r.objek_nama}"?`, {
                              title: "Hapus Permintaan Simak",
                              confirmText: "Ya, Hapus",
                              danger: true,
                            });
                            if (!ok) return;
                            try {
                              await apiFetch(`/api/simak/permintaan/${r.id}`, { method: "DELETE" });
                              await loadAll();
                              await swalSuccess("Permintaan simak dihapus.");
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
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            );
          })()}

          {totalRows > 0 && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "12.5px", color: "var(--ink-muted)" }}>
              <span className="mono">
                Hal {page}/{totalPages} ({totalRows} data)
              </span>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} strokeWidth={1.5} />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <span>Berikutnya</span>
                  <ChevronRight size={14} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}

            <HeroModal
              isOpen={showSendPermintaanModal}
              onOpenChange={setShowSendPermintaanModal}
              title="Kirim Permintaan Simak"
              subtitle="Kirim daftar simak ke perusahaan di Portal (tenggat 14 hari kerja)"
              icon={<Send size={18} strokeWidth={1.75} />}
              size="md"
              maxWidth="560px"
            >
              <form onSubmit={submitSendPermintaan} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div>
                  <label className="label" htmlFor="sp-ren">Rencana Disahkan *</label>
                  <AppSelect
                    id="sp-ren"
                    required
                    value={sendRencanaId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSendRencanaId(nextId);
                      void loadSendRencanaObjek(nextId);
                    }}
                  >
                    <option value="">Pilih</option>
                    {rencanaList
                      .filter((r) => r.status === "AKTIF_DISAHKAN")
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.tahun} — {r.judul}
                        </option>
                      ))}
                  </AppSelect>
                  {rencanaList.filter((r) => r.status === "AKTIF_DISAHKAN").length === 0 && (
                    <p style={{ margin: "4px 0 0", fontSize: "12px", color: "var(--warn-fg)" }}>
                      Belum ada rencana berstatus Disahkan. Sahkan rencana di tab Perencanaan terlebih dahulu.
                    </p>
                  )}
                </div>

                <div>
                  <label className="label" htmlFor="sp-obj">Objek Pengawasan *</label>
                  <AppSelect
                    id="sp-obj"
                    required
                    value={sendObjekId}
                    onChange={(e) => {
                      const nextObjId = e.target.value;
                      setSendObjekId(nextObjId);
                      const chosen = sendRencanaObjekList.find((o) => o.objek_id === nextObjId);
                      syncSasaranForObjek(chosen ?? null);
                    }}
                  >
                    <option value="">Pilih</option>
                    {sendRencanaObjekList.map((o) => (
                      <option key={o.objek_id} value={o.objek_id}>
                        [{o.tipe}] {o.nama}
                      </option>
                    ))}
                  </AppSelect>
                  {sendRencanaId && sendRencanaObjekList.length === 0 && (
                    <p style={{ margin: "4px 0 0", fontSize: "12px", color: "var(--warn-fg)" }}>
                      Tidak ada objek dengan akun Portal perusahaan pada rencana ini (objek didaftarkan manual oleh Admin — gunakan Tambah Simak).
                    </p>
                  )}
                </div>

                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="sp-def">Kode Simak *</label>
                    <AppSelect
                      id="sp-def"
                      required
                      value={sendSimakDefId}
                      onChange={(e) => setSendSimakDefId(e.target.value)}
                    >
                      <option value="">Pilih</option>
                      {simakDefs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.kode} — {d.judul.slice(0, 42)}
                        </option>
                      ))}
                    </AppSelect>
                  </div>
                  <div>
                    <label className="label" htmlFor="sp-sas">Sasaran *</label>
                    <AppSelect
                      id="sp-sas"
                      required
                      value={sendSasaranPeran}
                      onChange={(e) =>
                        setSendSasaranPeran(e.target.value as "PEMILIK" | "PPK" | "PENYEDIA_BUJK")
                      }
                    >
                      {cfg.enumVal === "PENYELENGGARAAN" ? (() => {
                        const chosen = sendRencanaObjekList.find((o) => o.objek_id === sendObjekId);
                        const allowPenyedia = !chosen || Boolean(chosen.has_portal_penyedia);
                        const allowPpk = !chosen || Boolean(chosen.has_portal_ppk);
                        return (
                          <>
                            {allowPenyedia && <option value="PENYEDIA_BUJK">Penyedia / BUJK</option>}
                            {allowPpk && <option value="PPK">PPK / Pengguna Jasa</option>}
                          </>
                        );
                      })() : (
                        <option value="PEMILIK">Pemilik / Perusahaan</option>
                      )}
                    </AppSelect>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowSendPermintaanModal(false)}
                    disabled={sendBusy}
                  >
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={sendBusy || !sendRencanaId || !sendObjekId}>
                    {sendBusy ? "Mengirim..." : "Kirim Permintaan"}
                  </button>
                </div>
              </form>
            </HeroModal>

            {(() => {
            const createDef = simakDefs.find((d) => d.id === reqSimakDefId);
            return (
              <HeroModal
                isOpen={showCreateSimakModal}
                onOpenChange={setShowCreateSimakModal}
                title={createDef ? `Tambah Simak ${createDef.kode.toUpperCase()}` : "Tambah Simak"}
                subtitle={createDef?.judul}
                icon={<ClipboardList size={18} strokeWidth={1.75} />}
                size="lg"
                maxWidth="960px"
              >
                <form onSubmit={(e) => createPermintaan(e, true)} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <div className="grid-2">
                    <div>
                      <label className="label" htmlFor="ps-def">Kode Simak *</label>
                      <AppSelect
                        id="ps-def"
                        required
                        value={reqSimakDefId}
                        onChange={(e) => {
                          setReqSimakDefId(e.target.value);
                          setReqJawaban({});
                        }}
                      >
                        {simakDefs.map((d) => (
                          <option key={d.id} value={d.id}>{d.kode} — {d.judul.slice(0, 48)}</option>
                        ))}
                      </AppSelect>
                    </div>
                    <div>
                      <label className="label" htmlFor="ps-tgl">Tanggal Pengawasan *</label>
                      <input
                        id="ps-tgl"
                        type="date"
                        className="input mono"
                        required
                        value={reqTglPengawasan}
                        onChange={(e) => setReqTglPengawasan(e.target.value)}
                      />
                    </div>
                  </div>

                  {createDef && (
                    <SimakDynamicFields
                      fields={createDef.fields}
                      value={reqJawaban}
                      onChange={setReqJawaban}
                      idPrefix="add-simak"
                    />
                  )}

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreateSimakModal(false)}>
                      Batal
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={(e) => createPermintaan(e, false)}>
                      Simpan Draf
                    </button>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Simpan
                    </button>
                  </div>
                </form>
              </HeroModal>
            );
          })()}

          <HeroModal
            isOpen={Boolean(verifyTarget)}
            onOpenChange={(open) => {
              if (!open) {
                setVerifyTarget(null);
                setVerifyDetail(null);
              }
            }}
            title={verifyTarget ? `[${verifyTarget.kode}] ${verifyTarget.objekNama}` : "Periksa Daftar Simak"}
            subtitle={verifyDetail ? `v${verifyDetail.versi} · ${verifyDetail.tanggal_pengawasan?.slice(0, 10) ?? "-"}` : undefined}
            icon={<ClipboardList size={18} strokeWidth={1.75} />}
            size="lg"
            maxWidth="880px"
          >
            {verifyTarget && (
              <form onSubmit={submitVerifySimak} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                {loadingVerifyDetail ? (
                  <div style={{ fontSize: "13px", color: "var(--ink-muted)" }}>Memuat isian...</div>
                ) : verifyDetail && (
                  <>
                    {verifyDetail.jawaban && Object.keys(verifyDetail.jawaban).length > 0 && (
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                          gap: "10px",
                          padding: "12px",
                          background: "var(--surface-subtle)",
                          borderRadius: "var(--radius-control)",
                        }}
                      >
                        {Object.entries(verifyDetail.jawaban).map(([k, val]) => {
                          if (Array.isArray(val)) {
                            const rows = val as Array<Record<string, unknown>>;
                            const colKeys = Array.from(
                              new Set(rows.flatMap((row) => Object.keys(row ?? {})))
                            );
                            return (
                              <div key={k} style={{ gridColumn: "1 / -1", fontSize: "12.5px" }}>
                                <div style={{ color: "var(--ink-muted)", fontSize: "11px", marginBottom: "4px" }}>
                                  {fieldLabels[k] ?? k} ({rows.length} baris)
                                </div>
                                {rows.length === 0 ? (
                                  <div>-</div>
                                ) : (
                                  <div className="table-wrap" style={{ overflowX: "auto" }}>
                                    <table className="table" style={{ fontSize: "12px" }}>
                                      <thead>
                                        <tr>
                                          <th>No</th>
                                          {colKeys.map((ck) => (
                                            <th key={ck} style={{ textTransform: "capitalize" }}>{ck.replace(/_/g, " ")}</th>
                                          ))}
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {rows.map((row, rIdx) => (
                                          <tr key={rIdx}>
                                            <td className="mono">{rIdx + 1}</td>
                                            {colKeys.map((ck) => {
                                              const cv = row[ck];
                                              if (cv && typeof cv === "object") {
                                                const doc = cv as { file_id?: string; file_nama?: string; tautan?: string };
                                                return (
                                                  <td key={ck}>
                                                    <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                                                      {doc.file_id && (
                                                        <a href={`/api/files/${doc.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                                                          {doc.file_nama || "Berkas"}
                                                        </a>
                                                      )}
                                                      {doc.tautan && /^https?:\/\//i.test(doc.tautan) && (
                                                        <a href={doc.tautan} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                                                          Tautan
                                                        </a>
                                                      )}
                                                      {!doc.file_id && !doc.tautan && "-"}
                                                    </div>
                                                  </td>
                                                );
                                              }
                                              return <td key={ck}>{String(cv ?? "-")}</td>;
                                            })}
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            );
                          }
                          return (
                            <div key={k} style={{ fontSize: "12.5px" }}>
                              <div style={{ color: "var(--ink-muted)", fontSize: "11px" }}>{fieldLabels[k] ?? k}</div>
                              <div style={{ fontWeight: 500, wordBreak: "break-word" }}>
                                {typeof val === "boolean"
                                  ? val ? "Ya" : "Tidak"
                                  : val && typeof val === "object"
                                    ? JSON.stringify(val)
                                    : String(val ?? "-")}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {verifyDetail.lampiran?.length > 0 && (
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                        <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>Lampiran:</span>
                        {verifyDetail.lampiran.map((l) => (
                          <a
                            key={l.id}
                            href={`/api/files/${l.file_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary btn-sm"
                          >
                            {l.jenis === "SURAT_PERNYATAAN" ? "Surat" : "Bukti"}: {l.nama_asli}
                          </a>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {verifyDef && verifyDef.butir.length > 0 && (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th style={{ width: "80px" }}>Butir</th>
                          <th>Uraian</th>
                          <th style={{ width: "130px" }}>Hasil</th>
                          <th style={{ width: "85px" }}>Skor</th>
                          <th style={{ width: "210px" }}>Temuan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {verifyDef.butir.map((b) => {
                          const row = verifyPenilaian[b.id] ?? {
                            hasil: "SESUAI" as const,
                            temuan: "",
                            skor: Number(b.bobot_skor),
                          };
                          return (
                            <tr key={b.id}>
                              <td className="mono">{b.kode_butir}</td>
                              <td><CompactCell text={b.uraian_butir} maxWidth="240px" title={`Butir ${b.kode_butir}`} /></td>
                              <td>
                                <AppSelect
                                  value={row.hasil}
                                  onChange={(e) => {
                                    const hasil = e.target.value as "SESUAI" | "TIDAK" | "NA";
                                    setVerifyPenilaian((prev) => ({
                                      ...prev,
                                      [b.id]: {
                                        ...row,
                                        hasil,
                                        skor: hasil === "SESUAI" ? Number(b.bobot_skor) : 0,
                                      },
                                    }));
                                  }}
                                >
                                  <option value="SESUAI">Sesuai</option>
                                  <option value="TIDAK">Tidak</option>
                                  <option value="NA">N/A</option>
                                </AppSelect>
                              </td>
                              <td>
                                <input
                                  type="number"
                                  min={0}
                                  max={Number(b.bobot_skor)}
                                  step="0.5"
                                  className="input mono"
                                  aria-label={`Skor butir ${b.kode_butir}`}
                                  value={row.skor}
                                  onChange={(e) =>
                                    setVerifyPenilaian((prev) => ({
                                      ...prev,
                                      [b.id]: { ...row, skor: Number(e.target.value) },
                                    }))
                                  }
                                />
                              </td>
                              <td>
                                <input
                                  className="input"
                                  placeholder="Temuan"
                                  aria-label={`Temuan butir ${b.kode_butir}`}
                                  value={row.temuan}
                                  onChange={(e) =>
                                    setVerifyPenilaian((prev) => ({
                                      ...prev,
                                      [b.id]: { ...row, temuan: e.target.value },
                                    }))
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="v-kep">Keputusan</label>
                    <AppSelect id="v-kep" value={verifyDecision} onChange={(e) => setVerifyDecision(e.target.value as "TERVERIFIKASI" | "DITOLAK" | "BATAL_VERIFIKASI")}>
                      <option value="TERVERIFIKASI">Terverifikasi</option>
                      <option value="DITOLAK">Ditolak (5 HK)</option>
                      <option value="BATAL_VERIFIKASI">Batal Verifikasi</option>
                    </AppSelect>
                  </div>
                  <div>
                    <label className="label" htmlFor="v-kes">Kesimpulan</label>
                    <input id="v-kes" className="input" value={verifyKesimpulan} onChange={(e) => setVerifyKesimpulan(e.target.value)} />
                  </div>
                </div>
                {verifyDecision !== "TERVERIFIKASI" && (
                  <div>
                    <label className="label" htmlFor="v-als">Alasan *</label>
                    <textarea id="v-als" className="textarea" required minLength={10} value={verifyReason} onChange={(e) => setVerifyReason(e.target.value)} />
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setVerifyTarget(null);
                      setVerifyDetail(null);
                    }}
                  >
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">Simpan Keputusan</button>
                </div>
              </form>
            )}
          </HeroModal>

          <HeroModal
            isOpen={Boolean(luringTarget)}
            onOpenChange={(open) => {
              if (!open) {
                setLuringTarget(null);
                setLuringJawaban({});
                setLuringSurat(null);
                setLuringBukti(null);
                setLuringRevisi(false);
              }
            }}
            title={luringTarget ? `Input Luring: ${luringTarget.kode}` : "Input Luring"}
            subtitle={luringTarget?.objekNama}
            icon={<ClipboardList size={18} strokeWidth={1.75} />}
            size="lg"
            maxWidth="760px"
          >
            {luringTarget && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ maxWidth: "220px" }}>
                  <label className="label" htmlFor="luring-tgl">Tanggal Pengawasan</label>
                  <input id="luring-tgl" type="date" className="input mono" value={luringTgl} onChange={(e) => setLuringTgl(e.target.value)} required />
                </div>
                <SimakDynamicFields
                  fields={luringDef?.fields ?? []}
                  value={luringJawaban}
                  onChange={setLuringJawaban}
                  idPrefix="luring-sf"
                />
                <div className="grid-2">
                  <FileUploadInput
                    label="Surat Pernyataan"
                    uploadedFile={luringSurat}
                    onUploaded={setLuringSurat}
                    onUploadFn={uploadFile}
                  />
                  <FileUploadInput
                    label="Bukti Dukung"
                    uploadedFile={luringBukti}
                    onUploaded={setLuringBukti}
                    onUploadFn={uploadFile}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", flexWrap: "wrap", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLuringTarget(null)}>Batal</button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      if (!luringTgl) {
                        await swalError("Tanggal pengawasan wajib diisi.");
                        return;
                      }
                      const kodeLuring = luringTarget.kode;
                      try {
                        const lampiran: Array<{ file_id: string; jenis: "SURAT_PERNYATAAN" | "BUKTI" }> = [];
                        if (luringSurat) lampiran.push({ file_id: luringSurat.id, jenis: "SURAT_PERNYATAAN" });
                        if (luringBukti) lampiran.push({ file_id: luringBukti.id, jenis: "BUKTI" });
                        await apiFetch("/api/simak/isian", {
                          method: "POST",
                          body: {
                            permintaan_id: luringTarget.permintaanId,
                            tanggal_pengawasan: luringTgl,
                            jawaban: luringJawaban,
                            submit: false,
                            createRevisionIfVerified: luringRevisi,
                            lampiran,
                          },
                        });
                        setLuringTarget(null);
                        setLuringJawaban({});
                        setLuringSurat(null);
                        setLuringBukti(null);
                        setLuringRevisi(false);
                        await loadAll();
                        await swalSuccess(`Draf luring ${kodeLuring} tersimpan.`);
                      } catch (e2) {
                        await swalError((e2 as Error).message);
                      }
                    }}
                  >
                    Simpan Draf
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={async () => {
                      if (!luringTgl) {
                        await swalError("Tanggal pengawasan wajib diisi.");
                        return;
                      }
                      const errMsg = validateRequiredSimakFields(luringDef?.fields ?? [], luringJawaban);
                      if (errMsg) {
                        await swalError(errMsg, "Isian Belum Lengkap");
                        return;
                      }
                      const kodeLuring = luringTarget.kode;
                      try {
                        const lampiran: Array<{ file_id: string; jenis: "SURAT_PERNYATAAN" | "BUKTI" }> = [];
                        if (luringSurat) lampiran.push({ file_id: luringSurat.id, jenis: "SURAT_PERNYATAAN" });
                        if (luringBukti) lampiran.push({ file_id: luringBukti.id, jenis: "BUKTI" });
                        await apiFetch("/api/simak/isian", {
                          method: "POST",
                          body: {
                            permintaan_id: luringTarget.permintaanId,
                            tanggal_pengawasan: luringTgl,
                            jawaban: luringJawaban,
                            submit: true,
                            createRevisionIfVerified: luringRevisi,
                            lampiran,
                          },
                        });
                        setLuringTarget(null);
                        setLuringJawaban({});
                        await loadAll();
                        await swalSuccess(`Simak luring ${kodeLuring} tersimpan.`);
                      } catch (e2) {
                        await swalError((e2 as Error).message);
                      }
                    }}
                  >
                    Simpan & Kirim
                  </button>
                </div>
              </div>
            )}
          </HeroModal>
        </div>
        );
      })()}

      {tab === "rekomendasi" && (() => {
        const selectedRek = selectedRekId
          ? rekData?.items.find((r) => r.id === selectedRekId) ?? null
          : null;
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {rekData && (
              <div className="grid-cards">
                <StatCard label="Total" value={rekData.kartu.total} />
                <StatCard label="Menunggu" value={rekData.kartu.menunggu} />
                <StatCard label="Perlu Verifikasi" value={rekData.kartu.pending_bukti} />
                <StatCard label="Lewat Tenggat" value={rekData.kartu.lewat_tenggat} />
              </div>
            )}

            <div className="filter-toolbar">
              <div className="filter-toolbar-controls">
                <AppSelect
                  compact
                  style={{ width: "215px" }}
                  aria-label="Filter status rekomendasi"
                  value={rekStatusFilter}
                  onChange={(e) => setRekStatusFilter(e.target.value)}
                >
                  <option value="">Semua Status</option>
                  <option value="DRAFT">Draf</option>
                  <option value="MENUNGGU_TINDAK_LANJUT">Menunggu Tindak Lanjut</option>
                  <option value="LEWAT_TENGGAT">Lewat Tenggat</option>
                  <option value="SELESAI">Selesai</option>
                </AppSelect>
                <YearSelect
                  compact
                  emptyLabel="Semua Tahun"
                  style={{ width: "134px" }}
                  aria-label="Filter tahun rekomendasi"
                  value={rekTahunFilter}
                  onChangeYear={setRekTahunFilter}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setRekStatusFilter("");
                    setRekTahunFilter("");
                  }}
                >
                  Reset
                </button>
                <span className="mono" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
                  {rekData?.items.length ?? 0} rekomendasi
                </span>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <a
                  href={`/api/export?table=rekomendasi&format=xlsx&jenis_tertib=${cfg.enumVal}${rekTahunFilter ? `&tahun=${rekTahunFilter}` : ""}`}
                  className="btn btn-secondary btn-sm"
                >
                  XLSX
                </a>
                <a
                  href={`/api/export?table=rekomendasi&format=csv&jenis_tertib=${cfg.enumVal}${rekTahunFilter ? `&tahun=${rekTahunFilter}` : ""}`}
                  className="btn btn-secondary btn-sm"
                >
                  CSV
                </a>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setShowCreateRekModal(true)}
                >
                  <Plus size={15} strokeWidth={1.75} />
                  <span>Tambah Rekomendasi</span>
                </button>
              </div>
            </div>

            <div className="table-wrap">
              {!rekData || rekData.items.length === 0 ? (
                <EmptyState text="Belum ada rekomendasi." />
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>Simak</th>
                      <th>Objek</th>
                      <th>Tindakan</th>
                      <th>Tenggat</th>
                      <th>Bukti</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rekData.items.map((r, rIdx) => {
                      const hasVerifiedTl = r.tindak_lanjut.some((t) => t.status_verifikasi === "TERVERIFIKASI");
                      const hasPendingTl = r.tindak_lanjut.some((t) => t.status_verifikasi === "MENUNGGU_VERIFIKASI");
                      return (
                        <tr key={r.id}>
                          <td className="mono">{rIdx + 1}</td>
                          <td className="mono">{r.kode_simak}</td>
                          <td>
                            <CompactCell
                              text={r.objek_nama}
                              bold
                              maxWidth="180px"
                              title="Objek & Pemohon"
                              details={[
                                { label: "Objek", value: r.objek_nama },
                                { label: "Pemohon", value: r.pemohon_nama },
                              ]}
                            />
                          </td>
                          <td>
                            <CompactCell
                              text={r.tindakan}
                              maxWidth="220px"
                              title="Detail Rekomendasi"
                              details={[
                                { label: "Uraian Temuan", value: r.uraian },
                                { label: "Tindakan", value: r.tindakan },
                              ]}
                            />
                          </td>
                          <td className="mono">{r.tenggat.slice(0, 10)}</td>
                          <td className="mono">
                            {r.tindak_lanjut.length} ({hasPendingTl ? "Antrean" : hasVerifiedTl ? "Terverifikasi" : "-"})
                          </td>
                          <td><StatusBadge status={r.status} /></td>
                          <td>
                            <div className="table-actions">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setSelectedRekId(r.id)}
                              >
                                Bukti ({r.tindak_lanjut.length})
                              </button>
                              {r.status !== "SELESAI" && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() =>
                                    setEditRekTarget({
                                      id: r.id,
                                      objek_nama: r.objek_nama,
                                      uraian: r.uraian,
                                      tindakan: r.tindakan,
                                      tenggat: r.tenggat.slice(0, 10),
                                    })
                                  }
                                >
                                  Ubah
                                </button>
                              )}
                              {r.status === "DRAFT" && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={async () => {
                                    const ok = await swalConfirm(`Sampaikan rekomendasi untuk "${r.objek_nama}" ke pihak diawasi?`, {
                                      title: "Sampaikan Rekomendasi",
                                      confirmText: "Ya, Sampaikan",
                                    });
                                    if (!ok) return;
                                    try {
                                      await apiFetch(`/api/rekomendasi/${r.id}`, {
                                        method: "PATCH",
                                        body: { aksi: "SAMPAIKAN" },
                                      });
                                      await loadRekomendasi();
                                      await swalSuccess("Rekomendasi disampaikan ke pihak diawasi.");
                                    } catch (err) {
                                      await swalError((err as Error).message);
                                    }
                                  }}
                                >
                                  Sampaikan
                                </button>
                              )}
                              {["MENUNGGU_TINDAK_LANJUT", "LEWAT_TENGGAT"].includes(r.status) && hasVerifiedTl && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={async () => {
                                    const ok = await swalConfirm(`Tandai rekomendasi untuk "${r.objek_nama}" sebagai SELESAI?`, {
                                      title: "Selesaikan Rekomendasi",
                                      confirmText: "Ya, Selesaikan",
                                    });
                                    if (!ok) return;
                                    try {
                                      await apiFetch(`/api/rekomendasi/${r.id}`, {
                                        method: "PATCH",
                                        body: { aksi: "SELESAI" },
                                      });
                                      await loadRekomendasi();
                                      await swalSuccess("Rekomendasi ditandai selesai.");
                                    } catch (err) {
                                      await swalError((err as Error).message);
                                    }
                                  }}
                                >
                                  Selesaikan
                                </button>
                              )}
                              {["MENUNGGU_TINDAK_LANJUT", "LEWAT_TENGGAT"].includes(r.status) && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setExtendRekTarget({ id: r.id, objek_nama: r.objek_nama, tenggat: r.tenggat.slice(0, 10) });
                                    setExtendRekDate(r.tenggat.slice(0, 10));
                                  }}
                                >
                                  Perpanjang
                                </button>
                              )}
                              {r.status !== "SELESAI" && (
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={async () => {
                                    const ok = await swalConfirm("Hapus rekomendasi ini?", { danger: true, confirmText: "Hapus" });
                                    if (!ok) return;
                                    try {
                                      await apiFetch(`/api/rekomendasi/${r.id}`, { method: "DELETE" });
                                      if (selectedRekId === r.id) setSelectedRekId(null);
                                      await loadRekomendasi();
                                      await swalSuccess("Rekomendasi dihapus.");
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
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <HeroModal
              isOpen={showCreateRekModal}
              onOpenChange={setShowCreateRekModal}
              title="Terbitkan Rekomendasi"
              icon={<ListChecks size={18} strokeWidth={1.75} />}
              size="lg"
              maxWidth="700px"
            >
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch("/api/rekomendasi", {
                      method: "POST",
                      body: {
                        simak_isian_id: rekSimakIsianId,
                        uraian: rekUraian,
                        tindakan: rekTindakan,
                        tenggat: rekTenggat,
                        sampaikan_langsung: rekKirimLangsung,
                      },
                    });
                    setRekUraian("");
                    setRekTindakan("");
                    setRekTenggat(new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10));
                    setRekKirimLangsung(true);
                    setShowCreateRekModal(false);
                    await loadRekomendasi();
                    await swalSuccess("Rekomendasi perbaikan diterbitkan.");
                  } catch (err) {
                    await swalError((err as Error).message);
                  }
                }}
                style={{ display: "flex", flexDirection: "column", gap: "14px" }}
              >
                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="rek-simak">Daftar Simak *</label>
                    <AppSelect id="rek-simak" required value={rekSimakIsianId} onChange={(e) => setRekSimakIsianId(e.target.value)}>
                      <option value="">Pilih daftar simak</option>
                      {verifiedSimakList.map((s) => (
                        <option key={s.isian_id} value={s.isian_id}>
                          [{s.kode_simak}] {s.objek_nama}
                        </option>
                      ))}
                    </AppSelect>
                  </div>
                  <div>
                    <label className="label" htmlFor="rek-tenggat">Tenggat *</label>
                    <input
                      id="rek-tenggat"
                      type="date"
                      className="input mono"
                      required
                      value={rekTenggat}
                      onChange={(e) => setRekTenggat(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="rek-uraian">Temuan *</label>
                    <textarea
                      id="rek-uraian"
                      className="textarea"
                      placeholder="Temuan"
                      required
                      minLength={10}
                      value={rekUraian}
                      onChange={(e) => setRekUraian(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="rek-tindakan">Tindakan Perbaikan *</label>
                    <textarea
                      id="rek-tindakan"
                      className="textarea"
                      placeholder="Tindakan"
                      required
                      minLength={10}
                      value={rekTindakan}
                      onChange={(e) => setRekTindakan(e.target.value)}
                    />
                  </div>
                </div>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={rekKirimLangsung}
                    onChange={(e) => setRekKirimLangsung(e.target.checked)}
                  />
                  <span>Langsung sampaikan ke pelaku usaha</span>
                </label>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCreateRekModal(false)}>
                    Batal
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={verifiedSimakList.length === 0}>
                    Simpan
                  </button>
                </div>
              </form>
            </HeroModal>

            <HeroModal
              isOpen={Boolean(extendRekTarget)}
              onOpenChange={(open) => {
                if (!open) setExtendRekTarget(null);
              }}
              title="Perpanjang Tenggat"
              subtitle={extendRekTarget?.objek_nama}
              icon={<CalendarRange size={18} strokeWidth={1.75} />}
              size="sm"
              maxWidth="440px"
            >
              {extendRekTarget && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiFetch(`/api/rekomendasi/${extendRekTarget.id}`, {
                        method: "PATCH",
                        body: { aksi: "PERPANJANG_TENGGAT", tenggat: extendRekDate },
                      });
                      setExtendRekTarget(null);
                      await loadRekomendasi();
                      await swalSuccess("Tenggat diperpanjang.");
                    } catch (err) {
                      await swalError((err as Error).message);
                    }
                  }}
                  style={{ display: "flex", flexDirection: "column", gap: "14px" }}
                >
                  <div>
                    <label className="label" htmlFor="rek-ext-date">Tenggat Baru *</label>
                    <input
                      id="rek-ext-date"
                      type="date"
                      className="input mono"
                      required
                      value={extendRekDate}
                      onChange={(e) => setExtendRekDate(e.target.value)}
                    />
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setExtendRekTarget(null)}>
                      Batal
                    </button>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Simpan
                    </button>
                  </div>
                </form>
              )}
            </HeroModal>

            <HeroModal
              isOpen={Boolean(selectedRek)}
              onOpenChange={(open) => {
                if (!open) setSelectedRekId(null);
              }}
              title={selectedRek ? selectedRek.objek_nama : "Bukti Tindak Lanjut"}
              subtitle={selectedRek ? `${selectedRek.kode_simak} · Tenggat ${selectedRek.tenggat.slice(0, 10)}` : undefined}
              icon={<ListChecks size={18} strokeWidth={1.75} />}
              size="lg"
              maxWidth="840px"
            >
              {selectedRek && (
                <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <StatusBadge status={selectedRek.status} />
                  </div>

                  <div className="grid-2" style={{ gap: "12px" }}>
                    <div style={{ padding: "12px", borderRadius: "var(--radius-control)", background: "var(--surface-subtle)" }}>
                      <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink-muted)" }}>Temuan</div>
                      <div style={{ fontSize: "13px", marginTop: "4px", whiteSpace: "pre-wrap" }}>{selectedRek.uraian}</div>
                    </div>
                    <div style={{ padding: "12px", borderRadius: "var(--radius-control)", background: "var(--surface-subtle)" }}>
                      <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--ink-muted)" }}>Tindakan Perbaikan</div>
                      <div style={{ fontSize: "13px", marginTop: "4px", whiteSpace: "pre-wrap" }}>{selectedRek.tindakan}</div>
                    </div>
                  </div>

                  {["MENUNGGU_TINDAK_LANJUT", "LEWAT_TENGGAT"].includes(selectedRek.status) && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await apiFetch(`/api/rekomendasi/${selectedRek.id}/tindak-lanjut`, {
                            method: "POST",
                            body: {
                              uraian: admTlUraian,
                              file_id: admTlFile?.id ?? null,
                            },
                          });
                          setAdmTlUraian("");
                          setAdmTlFile(null);
                          await loadRekomendasi();
                          await swalSuccess("Bukti tindak lanjut luring dicatat & terverifikasi.");
                        } catch (err) {
                          await swalError((err as Error).message);
                        }
                      }}
                      style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "12px", border: "1px solid var(--border)", borderRadius: "var(--radius-control)" }}
                    >
                      <div style={{ fontSize: "13px", fontWeight: 600 }}>Catat Bukti Luring</div>
                      <div className="grid-2" style={{ alignItems: "end" }}>
                        <div>
                          <label className="label" htmlFor="adm-tl-ur">Uraian Tindak Lanjut *</label>
                          <input
                            id="adm-tl-ur"
                            className="input"
                            placeholder="Catatan"
                            required
                            minLength={10}
                            value={admTlUraian}
                            onChange={(e) => setAdmTlUraian(e.target.value)}
                          />
                        </div>
                        <FileUploadInput label="Berkas (Opsional)" uploadedFile={admTlFile} onUploaded={setAdmTlFile} onUploadFn={uploadFile} />
                      </div>
                      <div>
                        <button type="submit" className="btn btn-secondary btn-sm">Simpan Bukti Luring</button>
                      </div>
                    </form>
                  )}

                  <div>
                    <div style={{ fontSize: "13px", fontWeight: 600, marginBottom: "8px" }}>
                      Riwayat Bukti ({selectedRek.tindak_lanjut.length})
                    </div>
                    {selectedRek.tindak_lanjut.length === 0 ? (
                      <EmptyState text="Belum ada bukti tindak lanjut." />
                    ) : (
                      <div className="table-wrap">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Versi</th>
                              <th>Uraian</th>
                              <th>Berkas</th>
                              <th>Status</th>
                              <th>Aksi</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedRek.tindak_lanjut.map((tl) => (
                              <tr key={tl.id}>
                                <td className="mono">v{tl.versi}</td>
                                <td>
                                  <CompactCell
                                    text={tl.uraian}
                                    title={`Bukti v${tl.versi}`}
                                    details={[
                                      { label: "Uraian", value: tl.uraian },
                                      { label: "Dikirim", value: tl.created_at.slice(0, 10), mono: true },
                                      ...(tl.alasan_tolak ? [{ label: "Alasan Tolak", value: tl.alasan_tolak }] : []),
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
                                <td><StatusBadge status={tl.status_verifikasi} /></td>
                                <td>
                                  <div className="table-actions">
                                    {tl.status_verifikasi === "MENUNGGU_VERIFIKASI" ? (
                                      <>
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-sm"
                                          onClick={async () => {
                                            try {
                                              await apiFetch(`/api/rekomendasi/tindak-lanjut/${tl.id}/verify`, {
                                                method: "POST",
                                                body: { keputusan: "TERVERIFIKASI", tutup_selesai: true },
                                              });
                                              await loadRekomendasi();
                                              await swalSuccess("Bukti diverifikasi & rekomendasi selesai.");
                                            } catch (err) {
                                              await swalError((err as Error).message);
                                            }
                                          }}
                                        >
                                          Terima &amp; Selesai
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-sm"
                                          onClick={async () => {
                                            try {
                                              await apiFetch(`/api/rekomendasi/tindak-lanjut/${tl.id}/verify`, {
                                                method: "POST",
                                                body: { keputusan: "TERVERIFIKASI", tutup_selesai: false },
                                              });
                                              await loadRekomendasi();
                                              await swalSuccess("Bukti diverifikasi.");
                                            } catch (err) {
                                              await swalError((err as Error).message);
                                            }
                                          }}
                                        >
                                          Terima Bukti
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-danger btn-sm"
                                          onClick={async () => {
                                            const alasan = await swalPrompt({
                                              title: "Tolak Bukti Tindak Lanjut",
                                              inputLabel: "Alasan",
                                              input: "textarea",
                                              minLength: 10,
                                              required: true,
                                              confirmText: "Tolak",
                                            });
                                            if (!alasan) return;
                                            try {
                                              await apiFetch(`/api/rekomendasi/tindak-lanjut/${tl.id}/verify`, {
                                                method: "POST",
                                                body: { keputusan: "DITOLAK", alasan },
                                              });
                                              await loadRekomendasi();
                                              await swalSuccess("Bukti ditolak agar diperbaiki ulang.");
                                            } catch (err) {
                                              await swalError((err as Error).message);
                                            }
                                          }}
                                        >
                                          Tolak
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-sm"
                                          onClick={async () => {
                                            const ok = await swalConfirm(`Batalkan verifikasi bukti v${tl.versi}?`, {
                                              title: "Batal Verifikasi Bukti",
                                              confirmText: "Ya, Batalkan",
                                              danger: true,
                                            });
                                            if (!ok) return;
                                            try {
                                              await apiFetch(`/api/rekomendasi/tindak-lanjut/${tl.id}/verify`, {
                                                method: "POST",
                                                body: { keputusan: "BATAL_VERIFIKASI" },
                                              });
                                              await loadRekomendasi();
                                              await swalSuccess("Verifikasi bukti dibatalkan.");
                                            } catch (err) {
                                              await swalError((err as Error).message);
                                            }
                                          }}
                                        >
                                          Batal Verifikasi
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-danger btn-sm"
                                          onClick={async () => {
                                            const ok = await swalConfirm(`Hapus bukti tindak lanjut v${tl.versi}?`, {
                                              title: "Hapus Bukti",
                                              confirmText: "Ya, Hapus",
                                              danger: true,
                                            });
                                            if (!ok) return;
                                            try {
                                              await apiFetch(`/api/rekomendasi/tindak-lanjut/${tl.id}`, { method: "DELETE" });
                                              await loadRekomendasi();
                                              await swalSuccess("Bukti tindak lanjut dihapus.");
                                            } catch (err) {
                                              await swalError((err as Error).message);
                                            }
                                          }}
                                        >
                                          Hapus
                                        </button>
                                      </>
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
      })()}

      {tab === "pelaporan" && (() => {
        const lapItems = lapData?.items.filter((l) => !l.jenis_tertib || l.jenis_tertib === cfg.enumVal) ?? [];
        const activeLapTahun = lapTahunFilter ? Number(lapTahunFilter) : lapTahun;
        const lapCounts = {
          semua: lapData?.kartu?.semua ?? lapItems.length,
          rutin: lapData?.kartu?.rutin ?? lapItems.filter((l) => l.jenis === "RUTIN").length,
          tahunan: lapData?.kartu?.tahunan ?? lapItems.filter((l) => l.jenis === "TAHUNAN").length,
          ujiPetik: lapData?.kartu?.uji_petik ?? lapItems.filter((l) => l.jenis === "INSIDENTAL").length,
        };
        const ringkasanEntries =
          lapDetail?.ringkasan && typeof lapDetail.ringkasan === "object"
            ? Object.entries(lapDetail.ringkasan as Record<string, unknown>)
            : [];

        return (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="grid-cards">
            <StatCard label="Semua" value={lapCounts.semua} />
            <StatCard label="Rutin" value={lapCounts.rutin} />
            <StatCard label="Tahunan" value={lapCounts.tahunan} />
            <StatCard label="Uji Petik" value={lapCounts.ujiPetik} />
          </div>

          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="tabs" style={{ borderBottom: "none" }}>
                {(["SEMUA", "RUTIN", "TAHUNAN", "UJI_PETIK"] as const).map((t) => (
                  <button key={t} type="button" className={`tab-btn ${lapTab === t ? "active" : ""}`} onClick={() => { setLapTab(t); setSelectedLapIds([]); }}>
                    {t === "UJI_PETIK" ? "Uji Petik" : t.charAt(0) + t.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
              <YearSelect compact emptyLabel="Semua Tahun" style={{ width: "134px" }} aria-label="Filter tahun laporan" value={lapTahunFilter} onChangeYear={setLapTahunFilter} />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setLapTab("SEMUA");
                  setLapTahunFilter("");
                  setSelectedLapIds([]);
                }}
              >
                Reset
              </button>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {selectedLapIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    const ok = await swalConfirm(`Hapus ${selectedLapIds.length} laporan pengawasan terpilih?`, {
                      title: "Hapus Laporan Terpilih",
                      confirmText: "Ya, Hapus",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await Promise.all(selectedLapIds.map((id) => apiFetch(`/api/laporan-pengawasan/${id}`, { method: "DELETE" })));
                      const count = selectedLapIds.length;
                      setSelectedLapIds([]);
                      await loadAll();
                      await swalSuccess(`${count} laporan dihapus.`);
                    } catch (e) {
                      await swalError((e as Error).message);
                    }
                  }}
                >
                  Hapus Terpilih ({selectedLapIds.length})
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const outline = [
                    `OUTLINE LAPORAN PENGAWASAN JASA KONSTRUKSI (${cfg.title.toUpperCase()})`,
                    "Pemerintah Kabupaten Pamekasan",
                    "",
                    "1. Pendahuluan (Dasar Hukum, Tujuan, Ruang Lingkup Pengawasan)",
                    "2. Profil Objek & Jadwal Pelaksanaan Pengawasan",
                    "3. Hasil Pelaksanaan Pengawasan (Rekapitulasi Daftar Simak)",
                    "4. Temuan, Rekomendasi, dan Tindak Lanjut",
                    "5. Penutup & Lampiran Bukti Dukung",
                  ].join("\n");
                  const blob = new Blob([outline], { type: "text/plain;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `outline-pelaporan-${cfg.enumVal.toLowerCase()}.txt`;
                  a.click();
                  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                Download Outline
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={generateTahunan}>
                Buat Tahunan ({activeLapTahun})
              </button>
              <a
                href={`/api/laporan-pengawasan/export-lampiran-iv?tahun=${activeLapTahun}&jenis_tertib=${cfg.enumVal}`}
                className="btn btn-secondary btn-sm"
              >
                Ekspor Lampiran IV
              </a>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreateLapModal(true)}>
                <Plus size={15} strokeWidth={1.75} />
                <span>Tambah Laporan</span>
              </button>
            </div>
          </div>

          <div className="table-wrap">
            {lapItems.length === 0 ? (
              <EmptyState text="Belum ada laporan." />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua laporan"
                        checked={lapItems.length > 0 && lapItems.every((l) => selectedLapIds.includes(l.id))}
                        onChange={(e) => setSelectedLapIds(e.target.checked ? lapItems.map((l) => l.id) : [])}
                      />
                    </th>
                    <th>No</th>
                    <th>Jenis Laporan</th>
                    <th>Nama Laporan</th>
                    <th>Tahun</th>
                    <th>Dokumen</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {lapItems.map((l, lIdx) => (
                    <tr key={l.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${l.judul}`}
                          checked={selectedLapIds.includes(l.id)}
                          onChange={(e) =>
                            setSelectedLapIds((prev) =>
                              e.target.checked ? [...prev, l.id] : prev.filter((x) => x !== l.id)
                            )
                          }
                        />
                      </td>
                      <td className="mono">{lIdx + 1}</td>
                      <td className="mono">{l.jenis}</td>
                      <td>
                        <CompactCell
                          text={l.judul}
                          title="Detail Laporan"
                          details={[
                            { label: "Judul", value: l.judul },
                            { label: "Periode", value: l.periode },
                            { label: "Sumber", value: l.dihasilkan_otomatis ? "Otomatis" : "Manual" },
                            { label: "Alasan Tolak", value: l.alasan_tolak },
                          ]}
                        />
                      </td>
                      <td className="mono">{l.tahun}</td>
                      <td>
                        {l.file_id ? (
                          <a href={`/api/files/${l.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                            Lihat
                          </a>
                        ) : "-"}
                      </td>
                      <td><StatusBadge status={l.status} /></td>
                      <td>
                        <div className="table-actions">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openLapDetail(l.id)}>
                            Detail
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => deleteLap(l.id, l.judul)}
                          >
                            Hapus
                          </button>
                          {l.status !== "TERVERIFIKASI" && (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() =>
                                  setEditLapTarget({
                                    id: l.id,
                                    judul: l.judul,
                                    jenis: (l.jenis as "RUTIN" | "INSIDENTAL" | "TAHUNAN") || "RUTIN",
                                    catatan: String((l as { ringkasan?: { catatan?: unknown } | null }).ringkasan?.catatan ?? ""),
                                    file: l.file_id ? { id: l.file_id, nama_asli: "Berkas Terlampir" } : null,
                                  })
                                }
                              >
                                Ubah
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={async () => {
                                  const ok = await swalConfirm(`Verifikasi laporan "${l.judul}" menjadi TERVERIFIKASI?`, {
                                    title: "Verifikasi Laporan",
                                    confirmText: "Ya, Verifikasi",
                                  });
                                  if (!ok) return;
                                  try {
                                    await apiFetch(`/api/laporan-pengawasan/${l.id}/verify`, {
                                      method: "POST",
                                      body: { keputusan: "TERVERIFIKASI" },
                                    });
                                    await loadAll();
                                    await swalSuccess("Laporan pengawasan terverifikasi.");
                                  } catch (e) {
                                    await swalError((e as Error).message);
                                  }
                                }}
                              >
                                Verifikasi
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={async () => {
                                  const alasan = await swalPrompt({
                                    title: "Tolak Laporan",
                                    inputLabel: "Alasan",
                                    input: "textarea",
                                    minLength: 10,
                                    required: true,
                                    confirmText: "Tolak",
                                  });
                                  if (!alasan) return;
                                  try {
                                    await apiFetch(`/api/laporan-pengawasan/${l.id}/verify`, {
                                      method: "POST",
                                      body: { keputusan: "DITOLAK", alasan },
                                    });
                                    await loadAll();
                                    await swalSuccess("Laporan pengawasan ditolak.");
                                  } catch (e) {
                                    await swalError((e as Error).message);
                                  }
                                }}
                              >
                                Tolak
                              </button>
                            </>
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
            isOpen={showCreateLapModal}
            onOpenChange={(open) => {
              setShowCreateLapModal(open);
              if (!open) {
                setLapJenis("RUTIN");
                setLapJudul("");
                setLapCatatan("");
                setLapFile(null);
              }
            }}
            title="Buat Draf Laporan"
            icon={<FileCheck2 size={18} strokeWidth={1.75} />}
            size="lg"
            maxWidth="620px"
          >
            <form onSubmit={createLap} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <label className="label" htmlFor="lp-jns">Jenis Laporan *</label>
                <AppSelect id="lp-jns" value={lapJenis} onChange={(e) => setLapJenis(e.target.value as "RUTIN" | "INSIDENTAL")}>
                  <option value="RUTIN">Rutin</option>
                  <option value="INSIDENTAL">Insidental / Uji Petik</option>
                </AppSelect>
              </div>
              <div className="grid-2">
                <div>
                  <label className="label" htmlFor="lp-thn">Tahun *</label>
                  <YearSelect id="lp-thn" required value={lapTahun} onChangeYear={(y) => setLapTahun(Number(y))} />
                </div>
                <div>
                  <label className="label" htmlFor="lp-per2">Periode *</label>
                  <input id="lp-per2" className="input mono" required value={lapPeriode} onChange={(e) => setLapPeriode(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="lp-jdl">Judul Laporan *</label>
                <input id="lp-jdl" className="input" placeholder="Judul" required value={lapJudul} onChange={(e) => setLapJudul(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="lp-cat">Catatan</label>
                <input id="lp-cat" className="input" placeholder="Ringkasan" value={lapCatatan} onChange={(e) => setLapCatatan(e.target.value)} />
              </div>
              <FileUploadInput
                label="Berkas Laporan"
                uploadedFile={lapFile}
                onUploaded={setLapFile}
                onUploadFn={uploadFile}
              />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setShowCreateLapModal(false); setLapJudul(""); setLapCatatan(""); setLapFile(null); }}>
                  Batal
                </button>
                <button type="submit" className="btn btn-primary btn-sm">Simpan Draf</button>
              </div>
            </form>
          </HeroModal>

          <HeroModal
            isOpen={Boolean(lapDetail)}
            onOpenChange={(open) => {
              if (!open) setLapDetail(null);
            }}
            title={lapDetail?.judul ?? "Detail Laporan"}
            icon={<FileCheck2 size={18} strokeWidth={1.75} />}
            size="lg"
            maxWidth="680px"
          >
            {lapDetail && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <a href={`/api/laporan-pengawasan/${lapDetail.id}/outline?format=docx`} className="btn btn-secondary btn-sm">
                    Unduh DOCX
                  </a>
                  <a href={`/api/laporan-pengawasan/${lapDetail.id}/outline?format=pdf`} className="btn btn-secondary btn-sm">
                    Unduh PDF
                  </a>
                  {lapDetail.file_id && (
                    <a href={`/api/files/${lapDetail.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                      Unduh Berkas Lampiran
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => deleteLap(lapDetail.id, lapDetail.judul)}
                  >
                    Hapus Laporan
                  </button>
                </div>

                {ringkasanEntries.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid var(--border)" }}>
                    {ringkasanEntries.map(([k, v]) => (
                      <div
                        key={k}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                          gap: "12px",
                          padding: "10px 0",
                          borderBottom: "1px solid var(--border)",
                          fontSize: "13px",
                        }}
                      >
                        <span style={{ color: "var(--ink-secondary)", textTransform: "capitalize" }}>
                          {k.replace(/_/g, " ")}
                        </span>
                        <span className="mono tabular" style={{ fontWeight: 500, color: "var(--ink)", textAlign: "right" }}>
                          {typeof v === "object" && v !== null ? JSON.stringify(v) : String(v ?? "-")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </HeroModal>
        </div>
        );
      })()}

      {/* Modal Ubah SK Penugasan */}
      <HeroModal
        isOpen={Boolean(editPenugasanTarget)}
        onOpenChange={(open) => { if (!open) setEditPenugasanTarget(null); }}
        title="Ubah Penugasan Personil"
        size="sm"
        maxWidth="440px"
      >
        {editPenugasanTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/rencana/${selectedRencanaId}/penugasan`, {
                  method: "PATCH",
                  body: {
                    penugasan_id: editPenugasanTarget.id,
                    no_sk: editPenugasanTarget.no_sk,
                    tanggal_sk: editPenugasanTarget.tanggal_sk,
                  },
                });
                setEditPenugasanTarget(null);
                await loadAll();
                await swalSuccess("Penugasan diperbarui.");
              } catch (err) {
                await swalError((err as Error).message);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div>
              <label className="label">Nomor SK *</label>
              <input className="input mono" required value={editPenugasanTarget.no_sk} onChange={(e) => setEditPenugasanTarget({ ...editPenugasanTarget, no_sk: e.target.value })} />
            </div>
            <div>
              <label className="label">Tanggal SK *</label>
              <input type="date" className="input mono" required value={editPenugasanTarget.tanggal_sk} onChange={(e) => setEditPenugasanTarget({ ...editPenugasanTarget, tanggal_sk: e.target.value })} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditPenugasanTarget(null)}>Batal</button>
              <button type="submit" className="btn btn-primary btn-sm">Simpan</button>
            </div>
          </form>
        )}
      </HeroModal>

      {/* Modal Ubah Permintaan Simak */}
      <HeroModal
        isOpen={Boolean(editSimakTarget)}
        onOpenChange={(open) => { if (!open) setEditSimakTarget(null); }}
        title="Ubah Permintaan Simak"
        subtitle={editSimakTarget?.objek_nama}
        size="sm"
        maxWidth="460px"
      >
        {editSimakTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/simak/permintaan/${editSimakTarget.id}`, {
                  method: "PATCH",
                  body: {
                    tenggat: editSimakTarget.tenggat,
                    sasaran_peran: editSimakTarget.sasaran_peran,
                    jenis_pengawasan: editSimakTarget.jenis_pengawasan,
                  },
                });
                setEditSimakTarget(null);
                await loadAll();
                await swalSuccess("Permintaan simak diperbarui.");
              } catch (err) {
                await swalError((err as Error).message);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div>
              <label className="label">Tenggat *</label>
              <input type="date" className="input mono" required value={editSimakTarget.tenggat} onChange={(e) => setEditSimakTarget({ ...editSimakTarget, tenggat: e.target.value })} />
            </div>
            <div>
              <label className="label">Sasaran *</label>
              <AppSelect value={editSimakTarget.sasaran_peran} onChange={(e) => setEditSimakTarget({ ...editSimakTarget, sasaran_peran: e.target.value as "PEMILIK" | "PPK" | "PENYEDIA_BUJK" })}>
                <option value="PEMILIK">Pemilik</option>
                <option value="PPK">PPK</option>
                <option value="PENYEDIA_BUJK">Penyedia BUJK</option>
              </AppSelect>
            </div>
            <div>
              <label className="label">Jenis Pengawasan *</label>
              <AppSelect value={editSimakTarget.jenis_pengawasan} onChange={(e) => setEditSimakTarget({ ...editSimakTarget, jenis_pengawasan: e.target.value as "RUTIN" | "INSIDENTAL" })}>
                <option value="RUTIN">Rutin</option>
                <option value="INSIDENTAL">Insidental</option>
              </AppSelect>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditSimakTarget(null)}>Batal</button>
              <button type="submit" className="btn btn-primary btn-sm">Simpan</button>
            </div>
          </form>
        )}
      </HeroModal>

      {/* Modal Riwayat Versi Simak */}
      <HeroModal
        isOpen={Boolean(simakHistoryTarget)}
        onOpenChange={(open) => { if (!open) setSimakHistoryTarget(null); }}
        title={`Riwayat Isian ${simakHistoryTarget?.kode ?? ""}`}
        subtitle={simakHistoryTarget?.objek_nama}
        size="lg"
        maxWidth="640px"
      >
        {simakHistoryTarget && (
          <div className="table-wrap">
            {simakHistoryTarget.versions.length === 0 ? (
              <EmptyState text="Belum ada riwayat isian." />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Versi</th>
                    <th>Tanggal</th>
                    <th>Skor</th>
                    <th>Status</th>
                    <th>Kesimpulan / Alasan</th>
                  </tr>
                </thead>
                <tbody>
                  {simakHistoryTarget.versions.map((v) => (
                    <tr key={v.id}>
                      <td className="mono">v{v.versi}</td>
                      <td className="mono">{v.tanggal_pengawasan ? String(v.tanggal_pengawasan).slice(0, 10) : "-"}</td>
                      <td className="mono">{v.skor_total ?? "-"}</td>
                      <td><StatusBadge status={v.status_verifikasi} /></td>
                      <td>{v.alasan_tolak || v.kesimpulan || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </HeroModal>

      {/* Modal Ubah Rekomendasi */}
      <HeroModal
        isOpen={Boolean(editRekTarget)}
        onOpenChange={(open) => { if (!open) setEditRekTarget(null); }}
        title="Ubah Rekomendasi"
        subtitle={editRekTarget?.objek_nama}
        size="md"
        maxWidth="540px"
      >
        {editRekTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/rekomendasi/${editRekTarget.id}`, {
                  method: "PATCH",
                  body: {
                    aksi: "EDIT",
                    uraian: editRekTarget.uraian,
                    tindakan: editRekTarget.tindakan,
                    tenggat: editRekTarget.tenggat,
                  },
                });
                setEditRekTarget(null);
                await loadRekomendasi();
                await swalSuccess("Rekomendasi diperbarui.");
              } catch (err) {
                await swalError((err as Error).message);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div>
              <label className="label">Uraian Temuan *</label>
              <textarea className="textarea" rows={3} required minLength={10} value={editRekTarget.uraian} onChange={(e) => setEditRekTarget({ ...editRekTarget, uraian: e.target.value })} />
            </div>
            <div>
              <label className="label">Tindakan Perbaikan *</label>
              <textarea className="textarea" rows={3} required minLength={10} value={editRekTarget.tindakan} onChange={(e) => setEditRekTarget({ ...editRekTarget, tindakan: e.target.value })} />
            </div>
            <div>
              <label className="label">Tenggat *</label>
              <input type="date" className="input mono" required value={editRekTarget.tenggat} onChange={(e) => setEditRekTarget({ ...editRekTarget, tenggat: e.target.value })} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditRekTarget(null)}>Batal</button>
              <button type="submit" className="btn btn-primary btn-sm">Simpan Perubahan</button>
            </div>
          </form>
        )}
      </HeroModal>

      {/* Modal Ubah Laporan Pengawasan */}
      <HeroModal
        isOpen={Boolean(editLapTarget)}
        onOpenChange={(open) => { if (!open) setEditLapTarget(null); }}
        title="Ubah Laporan Pengawasan"
        size="md"
        maxWidth="540px"
      >
        {editLapTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/laporan-pengawasan/${editLapTarget.id}`, {
                  method: "PATCH",
                  body: {
                    judul: editLapTarget.judul,
                    jenis: editLapTarget.jenis,
                    ringkasan_json: { catatan: editLapTarget.catatan.trim() },
                    file_id: editLapTarget.file ? editLapTarget.file.id : null,
                  },
                });
                setEditLapTarget(null);
                await loadAll();
                await swalSuccess("Laporan pengawasan diperbarui.");
              } catch (err) {
                await swalError((err as Error).message);
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: "12px" }}
          >
            <div>
              <label className="label">Jenis *</label>
              <AppSelect value={editLapTarget.jenis} onChange={(e) => setEditLapTarget({ ...editLapTarget, jenis: e.target.value as "RUTIN" | "INSIDENTAL" | "TAHUNAN" })}>
                <option value="RUTIN">Rutin</option>
                <option value="INSIDENTAL">Insidental / Uji Petik</option>
                <option value="TAHUNAN">Tahunan</option>
              </AppSelect>
            </div>
            <div>
              <label className="label">Judul *</label>
              <input className="input" required minLength={5} value={editLapTarget.judul} onChange={(e) => setEditLapTarget({ ...editLapTarget, judul: e.target.value })} />
            </div>
            <div>
              <label className="label">Catatan Tambahan</label>
              <input className="input" value={editLapTarget.catatan} onChange={(e) => setEditLapTarget({ ...editLapTarget, catatan: e.target.value })} />
            </div>
            <FileUploadInput
              label="Berkas Laporan"
              uploadedFile={editLapTarget.file}
              onUploaded={(f) => setEditLapTarget({ ...editLapTarget, file: f })}
              onUploadFn={uploadFile}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditLapTarget(null)}>Batal</button>
              <button type="submit" className="btn btn-primary btn-sm">Simpan Perubahan</button>
            </div>
          </form>
        )}
      </HeroModal>
    </>
  );
}
