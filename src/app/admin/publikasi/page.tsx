"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Plus, Search } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { HeroModal } from "@/components/HeroModal";
import { YearSelect } from "@/components/YearSelect";
import { CompactCell } from "@/components/TableDetail";
import { EmptyState, FileUploadInput, StatusBadge } from "@/components/ui";
import { apiFetch, safeExternalHref, uploadFile, useTabQueryState } from "@/lib/api-client";
import {
  DEFAULT_FAQ_TEXT,
  DEFAULT_HERO_JUDUL,
  DEFAULT_HERO_SUBJUDUL,
  DEFAULT_PUBLIC_VIDEOS,
  DEFAULT_REGISTRASI_SUBJUDUL,
  DEFAULT_RENSTRA_TEXT,
  DEFAULT_SEKILAS_TEXT,
  DEFAULT_SMAP_ANTISUAP_TEXT,
  DEFAULT_SMAP_ETIK_TEXT,
  DEFAULT_SMAP_INTEGRITAS_TEXT,
  DEFAULT_STRUKTUR_TEXT,
  DEFAULT_TUPOKSI_TEXT,
  resolveHeroJudul,
  resolveHeroSubjudul,
} from "@/lib/public-defaults";
import { swalConfirm, swalError, swalSuccess } from "@/lib/swal";

interface ProfilOpdRow {
  id: string;
  tahun: number;
  tipe_opd: string;
  kategori: string;
  bidang: string;
  seksi: string;
  level_suburusan: string;
  alamat: string;
  telepon: string;
  email: string;
  website: string | null;
  jumlah_pns: number;
  pejabat_manajerial: number;
  pejabat_fungsional: number;
  jumlah_p3k: number;
  jumlah_non_asn: number;
  data_pendukung?: Record<string, unknown> | null;
  pelaksanaan_pengawasan?: Record<string, unknown> | null;
}

interface BeritaRow {
  id: string;
  judul: string;
  isi?: string;
  status: string;
  dilihat: number;
  tgl_publish?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  file_id?: string | null;
  file_nama?: string | null;
  file_mime?: string | null;
}

interface PeraturanRow {
  id: string;
  kategori: string;
  nomor: string;
  tahun: number;
  judul: string;
  status: string;
  file_id: string | null;
  file_nama?: string | null;
  tautan_eksternal: string | null;
}

export default function AdminPublikasiPage() {
  const [tab, setTab] = useTabQueryState("opd", ["opd", "berita", "peraturan", "halaman"] as const);
  const [selectedBerIds, setSelectedBerIds] = useState<string[]>([]);
  const [selectedPerIds, setSelectedPerIds] = useState<string[]>([]);
  const [perTahunFilter, setPerTahunFilter] = useState("");

  // Profil OPD
  const [opdHistory, setOpdHistory] = useState<ProfilOpdRow[]>([]);
  const [isOpdDirty, setIsOpdDirty] = useState(false);
  const [opdTahun, setOpdTahun] = useState(2026);
  const [opdTipe, setOpdTipe] = useState("Dinas");
  const [opdKategori, setOpdKategori] = useState("Perumahan Rakyat & Kawasan Permukiman");
  const [opdBidang, setOpdBidang] = useState("Perumahan Prasarana Sarana Utilitas Umum dan Tata Bangunan");
  const [opdSeksi, setOpdSeksi] = useState("Perencanaan Pengendalian Perumahan dan Bina Konstruksi");
  const [opdLevel, setOpdLevel] = useState("Hanya Tusi");
  const [opdAlamat, setOpdAlamat] = useState("Jl. Kabupaten Pamekasan");
  const [opdTelp, setOpdTelp] = useState("0324-321000");
  const [opdEmail, setOpdEmail] = useState("dprkp@pamekasankab.go.id");
  const [opdWebsite, setOpdWebsite] = useState("");
  const [opdPns, setOpdPns] = useState(12);
  const [opdManajerial, setOpdManajerial] = useState(3);
  const [opdFungsional, setOpdFungsional] = useState(5);
  const [opdP3k, setOpdP3k] = useState(0);
  const [opdNonAsn, setOpdNonAsn] = useState(0);
  const [opdPendukung, setOpdPendukung] = useState("");
  const [opdPelaksanaan, setOpdPelaksanaan] = useState("");
  const [opdHeroJudul, setOpdHeroJudul] = useState(DEFAULT_HERO_JUDUL);
  const [opdHeroSubjudul, setOpdHeroSubjudul] = useState(DEFAULT_HERO_SUBJUDUL);
  const [opdTentangBidang, setOpdTentangBidang] = useState("");
  const [opdBannerFile, setOpdBannerFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdDokumenFile, setOpdDokumenFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdRenstra, setOpdRenstra] = useState("");
  const [opdRenstraFile, setOpdRenstraFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdTupoksi, setOpdTupoksi] = useState("");
  const [opdTupoksiFile, setOpdTupoksiFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdStrukturTeks, setOpdStrukturTeks] = useState("");
  const [opdStrukturFile, setOpdStrukturFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdSkAdminFile, setOpdSkAdminFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdSkKadisFile, setOpdSkKadisFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdSekilas, setOpdSekilas] = useState("");
  const [opdSekilasFile, setOpdSekilasFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdFaq, setOpdFaq] = useState("");
  const [opdFaqFile, setOpdFaqFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdSmapEtikTeks, setOpdSmapEtikTeks] = useState("");
  const [opdSmapEtikFile, setOpdSmapEtikFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdSmapIntegritasTeks, setOpdSmapIntegritasTeks] = useState("");
  const [opdSmapIntegritasFile, setOpdSmapIntegritasFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdSmapAntisuapTeks, setOpdSmapAntisuapTeks] = useState("");
  const [opdSmapAntisuapFile, setOpdSmapAntisuapFile] = useState<{ id: string; nama_asli: string } | null>(null);
  const [opdDataJakonTeks, setOpdDataJakonTeks] = useState("");
  const [opdPelatihanTeks, setOpdPelatihanTeks] = useState("");
  const [opdPengawasanTeks, setOpdPengawasanTeks] = useState("");
  const [opdRegistrasiSubjudul, setOpdRegistrasiSubjudul] = useState("");
  const [opdRegistrasiPanduan, setOpdRegistrasiPanduan] = useState("");
  const [opdVideoFields, setOpdVideoFields] = useState<Array<{ judul: string; subjudul: string; url: string }>>([
    { judul: "", subjudul: "", url: "" },
    { judul: "", subjudul: "", url: "" },
    { judul: "", subjudul: "", url: "" },
  ]);

  // Berita
  const [beritaList, setBeritaList] = useState<BeritaRow[]>([]);
  const [berSearch, setBerSearch] = useState("");
  const [berStatusFilter, setBerStatusFilter] = useState("");
  const [showBerModal, setShowBerModal] = useState(false);
  const [editBerId, setEditBerId] = useState<string | null>(null);
  const [berJudul, setBerJudul] = useState("");
  const [berIsi, setBerIsi] = useState("");
  const [berStatus, setBerStatus] = useState<"DRAFT" | "PUBLISHED">("PUBLISHED");
  const [berFile, setBerFile] = useState<{ id: string; nama_asli: string } | null>(null);

  // Peraturan
  const [peraturanList, setPeraturanList] = useState<PeraturanRow[]>([]);
  const [kategoriPeraturanList, setKategoriPeraturanList] = useState<Array<{ kode: string; nama: string }>>([]);
  const [perSearch, setPerSearch] = useState("");
  const [perKatFilter, setPerKatFilter] = useState("");
  const [perStatusFilter, setPerStatusFilter] = useState("");
  const [showPerModal, setShowPerModal] = useState(false);
  const [editPerId, setEditPerId] = useState<string | null>(null);
  const [perKat, setPerKat] = useState("PERMEN");
  const [perJudul, setPerJudul] = useState("");
  const [perNomor, setPerNomor] = useState("");
  const [perTahun, setPerTahun] = useState(2023);
  const [perStatus, setPerStatus] = useState<"DRAFT" | "PUBLISHED">("PUBLISHED");
  const [perTautan, setPerTautan] = useState("");
  const [perFileId, setPerFileId] = useState<string | null>(null);
  const [perFileName, setPerFileName] = useState<string | null>(null);

  function fillOpdForm(row: ProfilOpdRow) {
    setOpdTahun(row.tahun);
    setOpdTipe(row.tipe_opd);
    setOpdKategori(row.kategori);
    setOpdBidang(row.bidang);
    setOpdSeksi(row.seksi);
    setOpdLevel(row.level_suburusan);
    setOpdAlamat(row.alamat);
    setOpdTelp(row.telepon);
    setOpdEmail(row.email);
    setOpdWebsite(row.website ?? "");
    setOpdPns(row.jumlah_pns);
    setOpdManajerial(row.pejabat_manajerial);
    setOpdFungsional(row.pejabat_fungsional);
    setOpdP3k(row.jumlah_p3k);
    setOpdNonAsn(row.jumlah_non_asn);
    const dp = (row.data_pendukung ?? {}) as Record<string, unknown>;
    const readFileRef = (idKey: string, nameKey: string, fallback: string) =>
      typeof dp[idKey] === "string" && dp[idKey]
        ? {
            id: dp[idKey] as string,
            nama_asli:
              typeof dp[nameKey] === "string" && dp[nameKey]
                ? (dp[nameKey] as string)
                : fallback,
          }
        : null;

    setOpdPendukung(typeof dp.catatan === "string" ? dp.catatan : "");
    setOpdHeroJudul(resolveHeroJudul(dp.hero_judul));
    setOpdHeroSubjudul(resolveHeroSubjudul(dp.hero_subjudul));
    setOpdTentangBidang(typeof dp.tentang_bidang === "string" ? dp.tentang_bidang : "");
    setOpdBannerFile(readFileRef("banner_file_id", "banner_file_nama", "Gambar Utama Beranda"));
    setOpdDokumenFile(readFileRef("dokumen_file_id", "dokumen_file_nama", "Dokumen Pendukung OPD"));
    setOpdRenstra(typeof dp.renstra_teks === "string" ? dp.renstra_teks : "");
    setOpdRenstraFile(readFileRef("renstra_file_id", "renstra_file_nama", "Infografis Rencana Strategis"));
    setOpdTupoksi(typeof dp.tupoksi_teks === "string" ? dp.tupoksi_teks : "");
    setOpdTupoksiFile(readFileRef("tupoksi_file_id", "tupoksi_file_nama", "Infografis Tugas & Fungsi"));
    setOpdStrukturTeks(typeof dp.struktur_teks === "string" ? dp.struktur_teks : "");
    setOpdStrukturFile(readFileRef("struktur_file_id", "struktur_file_nama", "Struktur Organisasi"));
    setOpdSkAdminFile(readFileRef("sk_admin_file_id", "sk_admin_file_nama", "SK Admin SIPJAKI"));
    setOpdSkKadisFile(readFileRef("sk_kadis_file_id", "sk_kadis_file_nama", "SPRINT / SK Kepala Dinas"));
    setOpdSekilas(typeof dp.sekilas_teks === "string" ? dp.sekilas_teks : "");
    setOpdSekilasFile(readFileRef("sekilas_file_id", "sekilas_file_nama", "Infografis Tentang SIBIJAK"));
    setOpdFaq(typeof dp.faq_teks === "string" ? dp.faq_teks : "");
    setOpdFaqFile(readFileRef("faq_file_id", "faq_file_nama", "Infografis Tanya Jawab"));
    setOpdSmapEtikTeks(typeof dp.smap_etik_teks === "string" ? dp.smap_etik_teks : "");
    setOpdSmapEtikFile(readFileRef("smap_etik_file_id", "smap_etik_file_nama", "Infografis Kode Etik"));
    setOpdSmapIntegritasTeks(typeof dp.smap_integritas_teks === "string" ? dp.smap_integritas_teks : "");
    setOpdSmapIntegritasFile(readFileRef("smap_integritas_file_id", "smap_integritas_file_nama", "Infografis Integritas"));
    setOpdSmapAntisuapTeks(typeof dp.smap_antisuap_teks === "string" ? dp.smap_antisuap_teks : "");
    setOpdSmapAntisuapFile(readFileRef("smap_antisuap_file_id", "smap_antisuap_file_nama", "Infografis Anti Penyuapan"));
    setOpdDataJakonTeks(typeof dp.data_jakon_teks === "string" ? dp.data_jakon_teks : "");
    setOpdPelatihanTeks(typeof dp.pelatihan_teks === "string" ? dp.pelatihan_teks : "");
    setOpdPengawasanTeks(typeof dp.pengawasan_teks === "string" ? dp.pengawasan_teks : "");
    setOpdRegistrasiSubjudul(typeof dp.registrasi_subjudul === "string" ? dp.registrasi_subjudul : "");
    setOpdRegistrasiPanduan(typeof dp.registrasi_panduan === "string" ? dp.registrasi_panduan : "");
    setOpdVideoFields(
      [1, 2, 3].map((n) => ({
        judul: typeof dp[`video_${n}_judul`] === "string" ? (dp[`video_${n}_judul`] as string) : "",
        subjudul: typeof dp[`video_${n}_subjudul`] === "string" ? (dp[`video_${n}_subjudul`] as string) : "",
        url: typeof dp[`video_${n}_url`] === "string" ? (dp[`video_${n}_url`] as string) : "",
      }))
    );
    setOpdPelaksanaan(String((row.pelaksanaan_pengawasan as { catatan?: string } | null)?.catatan ?? ""));
    setIsOpdDirty(false);
  }

  function fillDefaultPublicCopy() {
    if (!opdRenstra.trim()) setOpdRenstra(DEFAULT_RENSTRA_TEXT);
    if (!opdTupoksi.trim()) setOpdTupoksi(DEFAULT_TUPOKSI_TEXT);
    if (!opdStrukturTeks.trim()) setOpdStrukturTeks(DEFAULT_STRUKTUR_TEXT);
    if (!opdSekilas.trim()) setOpdSekilas(DEFAULT_SEKILAS_TEXT);
    if (!opdFaq.trim()) setOpdFaq(DEFAULT_FAQ_TEXT);
    if (!opdSmapEtikTeks.trim()) setOpdSmapEtikTeks(DEFAULT_SMAP_ETIK_TEXT);
    if (!opdSmapIntegritasTeks.trim()) setOpdSmapIntegritasTeks(DEFAULT_SMAP_INTEGRITAS_TEXT);
    if (!opdSmapAntisuapTeks.trim()) setOpdSmapAntisuapTeks(DEFAULT_SMAP_ANTISUAP_TEXT);
    if (!opdRegistrasiSubjudul.trim()) setOpdRegistrasiSubjudul(DEFAULT_REGISTRASI_SUBJUDUL);
    setOpdVideoFields((prev) =>
      prev.map((cur, idx) => {
        const def = DEFAULT_PUBLIC_VIDEOS[idx];
        return {
          judul: cur.judul.trim() || def.judul,
          subjudul: cur.subjudul.trim() || def.subjudul,
          url: cur.url.trim() || def.src,
        };
      })
    );
    setIsOpdDirty(true);
  }

  async function load(initialOpd = false) {
    try {
      const [opd, ber, per, ms] = await Promise.all([
        apiFetch<{ items: ProfilOpdRow[] }>("/api/sijaki/profil-opd").catch(() => ({ items: [] })),
        apiFetch<{ items: BeritaRow[] }>("/api/berita"),
        apiFetch<{ items: PeraturanRow[] }>("/api/peraturan"),
        apiFetch<{ kategori_peraturan?: Array<{ kode: string; nama: string; aktif?: boolean }> }>("/api/admin/master"),
      ]);
      setOpdHistory(opd.items);
      if (initialOpd && opd.items[0]) fillOpdForm(opd.items[0]);
      setBeritaList(ber.items);
      setPeraturanList(per.items);
      setKategoriPeraturanList((ms.kategori_peraturan ?? []).filter((k) => k.aktif !== false));
    } catch (e) {
      await swalError((e as Error).message);
    }
  }

  useEffect(() => {
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSwitchOpdYear(row: ProfilOpdRow) {
    if (row.tahun === opdTahun) return;
    if (isOpdDirty) {
      const ok = await swalConfirm(
        `Perubahan pada Profil OPD tahun ${opdTahun} belum disimpan. Lanjut pindah ke tahun ${row.tahun}?`,
        { confirmText: "Pindah Tahun" }
      );
      if (!ok) return;
    }
    fillOpdForm(row);
  }

  async function saveProfilOpd(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ peringatan: string | null }>("/api/sijaki/profil-opd", {
        method: "POST",
        body: {
          tahun: opdTahun,
          tipe_opd: opdTipe,
          kategori: opdKategori,
          bidang: opdBidang,
          seksi: opdSeksi,
          level_suburusan: opdLevel,
          alamat: opdAlamat,
          telepon: opdTelp,
          email: opdEmail,
          website: opdWebsite || null,
          jumlah_pns: opdPns,
          pejabat_manajerial: opdManajerial,
          pejabat_fungsional: opdFungsional,
          jumlah_p3k: opdP3k,
          jumlah_non_asn: opdNonAsn,
          data_pendukung: {
            ...(opdPendukung.trim() ? { catatan: opdPendukung.trim() } : {}),
            ...(opdHeroJudul.trim() ? { hero_judul: opdHeroJudul.trim() } : {}),
            ...(opdHeroSubjudul.trim() ? { hero_subjudul: opdHeroSubjudul.trim() } : {}),
            ...(opdTentangBidang.trim() ? { tentang_bidang: opdTentangBidang.trim() } : {}),
            ...(opdBannerFile
              ? { banner_file_id: opdBannerFile.id, banner_file_nama: opdBannerFile.nama_asli }
              : {}),
            ...(opdDokumenFile
              ? { dokumen_file_id: opdDokumenFile.id, dokumen_file_nama: opdDokumenFile.nama_asli }
              : {}),
            ...(opdRenstra.trim() ? { renstra_teks: opdRenstra.trim() } : {}),
            ...(opdRenstraFile
              ? { renstra_file_id: opdRenstraFile.id, renstra_file_nama: opdRenstraFile.nama_asli }
              : {}),
            ...(opdTupoksi.trim() ? { tupoksi_teks: opdTupoksi.trim() } : {}),
            ...(opdTupoksiFile
              ? { tupoksi_file_id: opdTupoksiFile.id, tupoksi_file_nama: opdTupoksiFile.nama_asli }
              : {}),
            ...(opdStrukturTeks.trim() ? { struktur_teks: opdStrukturTeks.trim() } : {}),
            ...(opdStrukturFile
              ? { struktur_file_id: opdStrukturFile.id, struktur_file_nama: opdStrukturFile.nama_asli }
              : {}),
            ...(opdSkAdminFile
              ? { sk_admin_file_id: opdSkAdminFile.id, sk_admin_file_nama: opdSkAdminFile.nama_asli }
              : {}),
            ...(opdSkKadisFile
              ? { sk_kadis_file_id: opdSkKadisFile.id, sk_kadis_file_nama: opdSkKadisFile.nama_asli }
              : {}),
            ...(opdSekilas.trim() ? { sekilas_teks: opdSekilas.trim() } : {}),
            ...(opdSekilasFile
              ? { sekilas_file_id: opdSekilasFile.id, sekilas_file_nama: opdSekilasFile.nama_asli }
              : {}),
            ...(opdFaq.trim() ? { faq_teks: opdFaq.trim() } : {}),
            ...(opdFaqFile
              ? { faq_file_id: opdFaqFile.id, faq_file_nama: opdFaqFile.nama_asli }
              : {}),
            ...(opdSmapEtikTeks.trim() ? { smap_etik_teks: opdSmapEtikTeks.trim() } : {}),
            ...(opdSmapEtikFile
              ? { smap_etik_file_id: opdSmapEtikFile.id, smap_etik_file_nama: opdSmapEtikFile.nama_asli }
              : {}),
            ...(opdSmapIntegritasTeks.trim() ? { smap_integritas_teks: opdSmapIntegritasTeks.trim() } : {}),
            ...(opdSmapIntegritasFile
              ? { smap_integritas_file_id: opdSmapIntegritasFile.id, smap_integritas_file_nama: opdSmapIntegritasFile.nama_asli }
              : {}),
            ...(opdSmapAntisuapTeks.trim() ? { smap_antisuap_teks: opdSmapAntisuapTeks.trim() } : {}),
            ...(opdSmapAntisuapFile
              ? { smap_antisuap_file_id: opdSmapAntisuapFile.id, smap_antisuap_file_nama: opdSmapAntisuapFile.nama_asli }
              : {}),
            ...(opdDataJakonTeks.trim() ? { data_jakon_teks: opdDataJakonTeks.trim() } : {}),
            ...(opdPelatihanTeks.trim() ? { pelatihan_teks: opdPelatihanTeks.trim() } : {}),
            ...(opdPengawasanTeks.trim() ? { pengawasan_teks: opdPengawasanTeks.trim() } : {}),
            ...(opdRegistrasiSubjudul.trim() ? { registrasi_subjudul: opdRegistrasiSubjudul.trim() } : {}),
            ...(opdRegistrasiPanduan.trim() ? { registrasi_panduan: opdRegistrasiPanduan.trim() } : {}),
            ...Object.fromEntries(
              opdVideoFields.flatMap((v, idx) => {
                const n = idx + 1;
                return [
                  ...(v.judul.trim() ? [[`video_${n}_judul`, v.judul.trim()]] : []),
                  ...(v.subjudul.trim() ? [[`video_${n}_subjudul`, v.subjudul.trim()]] : []),
                  ...(v.url.trim() ? [[`video_${n}_url`, v.url.trim()]] : []),
                ];
              })
            ),
          },
          pelaksanaan_pengawasan: opdPelaksanaan.trim() ? { catatan: opdPelaksanaan.trim() } : {},
        },
      });
      const opd = await apiFetch<{ items: ProfilOpdRow[] }>("/api/sijaki/profil-opd");
      setOpdHistory(opd.items);
      setIsOpdDirty(false);
      await swalSuccess(`Profil OPD ${opdTahun} tersimpan.${res.peringatan ? ` (${res.peringatan})` : ""}`);
    } catch (e2) {
      await swalError((e2 as Error).message);
    }
  }

  function openNewBerita() {
    setEditBerId(null);
    setBerJudul("");
    setBerIsi("");
    setBerStatus("PUBLISHED");
    setBerFile(null);
    setShowBerModal(true);
  }

  function openNewPeraturan() {
    setEditPerId(null);
    setPerKat(kategoriPeraturanList[0]?.kode ?? "PERMEN");
    setPerJudul("");
    setPerNomor("");
    setPerTahun(new Date().getFullYear());
    setPerStatus("PUBLISHED");
    setPerTautan("");
    setPerFileId(null);
    setPerFileName(null);
    setShowPerModal(true);
  }

  const filteredBerita = beritaList.filter((b) => {
    if (berStatusFilter && b.status !== berStatusFilter) return false;
    if (berSearch.trim() && !b.judul.toLowerCase().includes(berSearch.trim().toLowerCase())) return false;
    return true;
  });

  const filteredPeraturan = peraturanList.filter((p) => {
    if (perKatFilter && p.kategori !== perKatFilter) return false;
    if (perStatusFilter && p.status !== perStatusFilter) return false;
    if (perTahunFilter && String(p.tahun) !== perTahunFilter) return false;
    if (perSearch.trim()) {
      const q = perSearch.trim().toLowerCase();
      if (!p.judul.toLowerCase().includes(q) && !p.nomor.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Bagian Publikasi Web">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "opd"}
          className={`tab-btn ${tab === "opd" ? "active" : ""}`}
          onClick={() => setTab("opd")}
        >
          Profil OPD
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "berita"}
          className={`tab-btn ${tab === "berita" ? "active" : ""}`}
          onClick={() => setTab("berita")}
        >
          Berita ({beritaList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "peraturan"}
          className={`tab-btn ${tab === "peraturan" ? "active" : ""}`}
          onClick={() => setTab("peraturan")}
        >
          Data Peraturan ({peraturanList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "halaman"}
          className={`tab-btn ${tab === "halaman" ? "active" : ""}`}
          onClick={() => setTab("halaman")}
        >
          Halaman &amp; SMAP
        </button>
      </div>

      {tab === "opd" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {opdHistory.length > 0 && (
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>Riwayat Tahun:</span>
              {opdHistory.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  className={`btn btn-sm ${opdTahun === row.tahun ? "btn-primary" : "btn-secondary"}`}
                  onClick={() => handleSwitchOpdYear(row)}
                >
                  {row.tahun}
                </button>
              ))}
              {isOpdDirty && (
                <span style={{ fontSize: "12px", color: "var(--warn-fg)", fontWeight: 500 }}>
                  · Ada perubahan belum disimpan
                </span>
              )}
            </div>
          )}

          <form onSubmit={saveProfilOpd} className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Profil OPD, Bidang &amp; Beranda Publik</h2>
                <p style={{ margin: "2px 0 0", fontSize: "13px", color: "var(--ink-muted)" }}>
                  Informasi ini tampil di halaman utama publik SIBIJAK sesuai tahun anggaran aktif.
                </p>
              </div>
              <a href="/" target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                <ExternalLink size={14} strokeWidth={1.75} />
                <span>Lihat Beranda Publik</span>
              </a>
            </div>

            <div className="grid-2">
              <div>
                <label className="label" htmlFor="opd-thn">Tahun Anggaran</label>
                <YearSelect
                  id="opd-thn"
                  value={opdTahun}
                  onChangeYear={(y) => { setOpdTahun(Number(y)); setIsOpdDirty(true); }}
                />
              </div>
              <div>
                <label className="label" htmlFor="opd-tipe">Tipe OPD</label>
                <input id="opd-tipe" className="input" value={opdTipe} onChange={(e) => { setOpdTipe(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-lvl">Level Suburusan Jasa Konstruksi</label>
                <input id="opd-lvl" className="input" value={opdLevel} onChange={(e) => { setOpdLevel(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-kat">Kategori</label>
                <input id="opd-kat" className="input" value={opdKategori} onChange={(e) => { setOpdKategori(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-bid">Nama Bidang</label>
                <input id="opd-bid" className="input" value={opdBidang} onChange={(e) => { setOpdBidang(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-sek">Nama Seksi</label>
                <input id="opd-sek" className="input" value={opdSeksi} onChange={(e) => { setOpdSeksi(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-al">Alamat Kantor</label>
                <input id="opd-al" className="input" value={opdAlamat} onChange={(e) => { setOpdAlamat(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-tlp">Telepon</label>
                <input id="opd-tlp" className="input mono" value={opdTelp} onChange={(e) => { setOpdTelp(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-em">Email Dinas</label>
                <input id="opd-em" type="email" className="input" value={opdEmail} onChange={(e) => { setOpdEmail(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-web">Website Resmi</label>
                <input id="opd-web" className="input" placeholder="https://..." value={opdWebsite} onChange={(e) => { setOpdWebsite(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
                <div>
                  <label className="label" htmlFor="opd-pns">PNS</label>
                  <input id="opd-pns" type="number" min={0} className="input mono" value={opdPns} onChange={(e) => { setOpdPns(Number(e.target.value)); setIsOpdDirty(true); }} />
                </div>
                <div>
                  <label className="label" htmlFor="opd-p3k">P3K</label>
                  <input id="opd-p3k" type="number" min={0} className="input mono" value={opdP3k} onChange={(e) => { setOpdP3k(Number(e.target.value)); setIsOpdDirty(true); }} />
                </div>
                <div>
                  <label className="label" htmlFor="opd-non">Non-ASN</label>
                  <input id="opd-non" type="number" min={0} className="input mono" value={opdNonAsn} onChange={(e) => { setOpdNonAsn(Number(e.target.value)); setIsOpdDirty(true); }} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <div>
                  <label className="label" htmlFor="opd-mnj">Manajerial</label>
                  <input id="opd-mnj" type="number" min={0} className="input mono" value={opdManajerial} onChange={(e) => { setOpdManajerial(Number(e.target.value)); setIsOpdDirty(true); }} />
                </div>
                <div>
                  <label className="label" htmlFor="opd-fng">Fungsional</label>
                  <input id="opd-fng" type="number" min={0} className="input mono" value={opdFungsional} onChange={(e) => { setOpdFungsional(Number(e.target.value)); setIsOpdDirty(true); }} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="opd-pd">Catatan Data Pendukung</label>
                <input id="opd-pd" className="input" placeholder="Ringkasan dokumen pendukung" value={opdPendukung} onChange={(e) => { setOpdPendukung(e.target.value); setIsOpdDirty(true); }} />
              </div>
              <div>
                <label className="label" htmlFor="opd-pl">Catatan Pelaksanaan</label>
                <input id="opd-pl" className="input" placeholder="Catatan pelaksanaan pengawasan" value={opdPelaksanaan} onChange={(e) => { setOpdPelaksanaan(e.target.value); setIsOpdDirty(true); }} />
              </div>
            </div>

            <div style={{ paddingTop: "14px", borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: "12px" }}>
              <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 600 }}>Tampilan Hero &amp; Media Beranda Publik</h3>
              <div className="grid-2">
                <div>
                  <label className="label" htmlFor="opd-hero-judul">Judul Hero Beranda</label>
                  <input
                    id="opd-hero-judul"
                    className="input"
                    value={opdHeroJudul}
                    onChange={(e) => { setOpdHeroJudul(e.target.value); setIsOpdDirty(true); }}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="opd-hero-sub">Subjudul Hero Beranda</label>
                  <input
                    id="opd-hero-sub"
                    className="input"
                    value={opdHeroSubjudul}
                    onChange={(e) => { setOpdHeroSubjudul(e.target.value); setIsOpdDirty(true); }}
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="opd-tentang-bidang">Deskripsi Bidang / Tugas &amp; Fungsi</label>
                <textarea
                  id="opd-tentang-bidang"
                  className="textarea"
                  placeholder="Tugas dan fungsi bidang"
                  value={opdTentangBidang}
                  onChange={(e) => { setOpdTentangBidang(e.target.value); setIsOpdDirty(true); }}
                />
              </div>
              <div className="grid-2">
                <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                  <div style={{ flex: 1 }}>
                    <FileUploadInput
                      label="Banner / Struktur Organisasi (JPG/PNG)"
                      uploadedFile={opdBannerFile}
                      onUploaded={(f) => { setOpdBannerFile(f); setIsOpdDirty(true); }}
                      onUploadFn={uploadFile}
                    />
                  </div>
                  {opdBannerFile && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdBannerFile(null); setIsOpdDirty(true); }}>
                      Hapus
                    </button>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                  <div style={{ flex: 1 }}>
                    <FileUploadInput
                      label="Dokumen Profil / SK Bidang (PDF)"
                      uploadedFile={opdDokumenFile}
                      onUploaded={(f) => { setOpdDokumenFile(f); setIsOpdDirty(true); }}
                      onUploadFn={uploadFile}
                    />
                  </div>
                  {opdDokumenFile && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdDokumenFile(null); setIsOpdDirty(true); }}>
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              <p style={{ margin: 0, fontSize: "12.5px", color: "var(--ink-muted)" }}>
                Kosongkan unggahan gambar bila ingin tetap memakai infografis bawaan standar. Unggah JPG/PNG baru kapan saja untuk menggantinya secara dinamis.
              </p>

              <div className="grid-2" style={{ alignItems: "start" }}>
                <div>
                  <label className="label" htmlFor="opd-renstra">Renstra DUKJK (Halaman Profil)</label>
                  <textarea
                    id="opd-renstra"
                    className="textarea"
                    rows={2}
                    placeholder="Rencana strategis"
                    value={opdRenstra}
                    onChange={(e) => { setOpdRenstra(e.target.value); setIsOpdDirty(true); }}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                  <div style={{ flex: 1 }}>
                    <FileUploadInput
                      label="Banner Renstra DUKJK (JPG/PNG)"
                      uploadedFile={opdRenstraFile}
                      onUploaded={(f) => { setOpdRenstraFile(f); setIsOpdDirty(true); }}
                      onUploadFn={uploadFile}
                    />
                  </div>
                  {opdRenstraFile && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdRenstraFile(null); setIsOpdDirty(true); }}>
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              <div className="grid-2" style={{ alignItems: "start" }}>
                <div>
                  <label className="label" htmlFor="opd-tupoksi">Tupoksi DUKJK (Halaman Profil)</label>
                  <textarea
                    id="opd-tupoksi"
                    className="textarea"
                    rows={2}
                    placeholder="Tugas pokok dan fungsi"
                    value={opdTupoksi}
                    onChange={(e) => { setOpdTupoksi(e.target.value); setIsOpdDirty(true); }}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                  <div style={{ flex: 1 }}>
                    <FileUploadInput
                      label="Banner Tupoksi DUKJK (JPG/PNG)"
                      uploadedFile={opdTupoksiFile}
                      onUploaded={(f) => { setOpdTupoksiFile(f); setIsOpdDirty(true); }}
                      onUploadFn={uploadFile}
                    />
                  </div>
                  {opdTupoksiFile && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdTupoksiFile(null); setIsOpdDirty(true); }}>
                      Hapus
                    </button>
                  )}
                </div>
              </div>

              <div className="grid-2" style={{ alignItems: "start" }}>
                <div>
                  <label className="label" htmlFor="opd-struktur-teks">Keterangan Struktur Organisasi</label>
                  <textarea
                    id="opd-struktur-teks"
                    className="textarea"
                    rows={2}
                    placeholder="Keterangan bagan"
                    value={opdStrukturTeks}
                    onChange={(e) => { setOpdStrukturTeks(e.target.value); setIsOpdDirty(true); }}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                  <div style={{ flex: 1 }}>
                    <FileUploadInput
                      label="Bagan Struktur Organisasi (JPG/PNG)"
                      uploadedFile={opdStrukturFile}
                      onUploaded={(f) => { setOpdStrukturFile(f); setIsOpdDirty(true); }}
                      onUploadFn={uploadFile}
                    />
                  </div>
                  {opdStrukturFile && (
                    <>
                      <a href={`/api/files/${opdStrukturFile.id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">Lihat</a>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdStrukturFile(null); setIsOpdDirty(true); }}>
                        Hapus
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="grid-2">
                <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                  <div style={{ flex: 1 }}>
                    <FileUploadInput
                      label="SK Admin SIPJAKI (PDF/JPG/PNG)"
                      uploadedFile={opdSkAdminFile}
                      onUploaded={(f) => { setOpdSkAdminFile(f); setIsOpdDirty(true); }}
                      onUploadFn={uploadFile}
                    />
                  </div>
                  {opdSkAdminFile && (
                    <>
                      <a href={`/api/files/${opdSkAdminFile.id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">Lihat</a>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdSkAdminFile(null); setIsOpdDirty(true); }}>
                        Hapus
                      </button>
                    </>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                  <div style={{ flex: 1 }}>
                    <FileUploadInput
                      label="SPRINT / SK Kepala Dinas (PDF/JPG/PNG)"
                      uploadedFile={opdSkKadisFile}
                      onUploaded={(f) => { setOpdSkKadisFile(f); setIsOpdDirty(true); }}
                      onUploadFn={uploadFile}
                    />
                  </div>
                  {opdSkKadisFile && (
                    <>
                      <a href={`/api/files/${opdSkKadisFile.id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">Lihat</a>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdSkKadisFile(null); setIsOpdDirty(true); }}>
                        Hapus
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <button type="submit" className="btn btn-primary">Simpan Profil &amp; Beranda</button>
              <button type="button" className="btn btn-secondary" onClick={fillDefaultPublicCopy}>
                Isi Teks Bawaan yang Kosong
              </button>
              {isOpdDirty && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={async () => {
                    const ok = await swalConfirm("Batalkan semua perubahan yang belum disimpan?", {
                      title: "Reset Perubahan",
                      danger: true,
                      confirmText: "Ya, Batalkan",
                    });
                    if (!ok) return;
                    setIsOpdDirty(false);
                    await load(true);
                  }}
                >
                  Batalkan Perubahan
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {(tab as string) === "halaman" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {opdHistory.length > 0 && (
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>Riwayat Tahun:</span>
              {opdHistory.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  className={`btn btn-sm ${opdTahun === row.tahun ? "btn-primary" : "btn-secondary"}`}
                  onClick={() => handleSwitchOpdYear(row)}
                >
                  {row.tahun}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={saveProfilOpd} className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>Konten Halaman Layanan, SMAP &amp; Pengantar Menu</h2>
                <p style={{ margin: "2px 0 0", fontSize: "13px", color: "var(--ink-muted)" }}>
                  Mengisi halaman Layanan, SMAP, pengantar Data Jakon, Pelatihan, Pengawasan, dan Registrasi untuk tahun {opdTahun}.
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={fillDefaultPublicCopy}>
                  Isi Teks Bawaan yang Kosong
                </button>
                <a href="/layanan" target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                  <ExternalLink size={14} strokeWidth={1.75} />
                  <span>Lihat Layanan</span>
                </a>
                <a href="/smap" target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                  <ExternalLink size={14} strokeWidth={1.75} />
                  <span>Lihat SMAP</span>
                </a>
              </div>
            </div>

          <p style={{ margin: 0, fontSize: "12.5px", color: "var(--ink-muted)" }}>
            Unggahan banner bersifat opsional. Bila kosong, halaman publik menampilkan infografis bawaan; unggah JPG/PNG baru untuk menggantinya.
          </p>

          <div className="grid-2" style={{ alignItems: "start" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div>
                <label className="label" htmlFor="hal-sekilas">Sekilas SIBIJAK</label>
                <textarea
                  id="hal-sekilas"
                  className="textarea"
                  rows={4}
                  placeholder="Ringkasan layanan SIBIJAK"
                  value={opdSekilas}
                  onChange={(e) => { setOpdSekilas(e.target.value); setIsOpdDirty(true); }}
                />
              </div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                <div style={{ flex: 1 }}>
                  <FileUploadInput
                    label="Banner Sekilas SIBIJAK (JPG/PNG)"
                    uploadedFile={opdSekilasFile}
                    onUploaded={(f) => { setOpdSekilasFile(f); setIsOpdDirty(true); }}
                    onUploadFn={uploadFile}
                  />
                </div>
                {opdSekilasFile && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdSekilasFile(null); setIsOpdDirty(true); }}>
                    Hapus
                  </button>
                )}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div>
                <label className="label" htmlFor="hal-faq">FAQ (pisahkan tiap tanya-jawab dengan baris kosong)</label>
                <textarea
                  id="hal-faq"
                  className="textarea"
                  rows={4}
                  placeholder={"T: ...\nJ: ..."}
                  value={opdFaq}
                  onChange={(e) => { setOpdFaq(e.target.value); setIsOpdDirty(true); }}
                />
              </div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                <div style={{ flex: 1 }}>
                  <FileUploadInput
                    label="Banner FAQ (JPG/PNG)"
                    uploadedFile={opdFaqFile}
                    onUploaded={(f) => { setOpdFaqFile(f); setIsOpdDirty(true); }}
                    onUploadFn={uploadFile}
                  />
                </div>
                {opdFaqFile && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpdFaqFile(null); setIsOpdDirty(true); }}>
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

          <div style={{ paddingTop: "14px", borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: "14px" }}>
            <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 600 }}>Banner &amp; Pernyataan SMAP</h3>
            {[
              {
                id: "etik",
                title: "Banner Kode Etik dan Kode Perilaku",
                teks: opdSmapEtikTeks,
                setTeks: setOpdSmapEtikTeks,
                file: opdSmapEtikFile,
                setFile: setOpdSmapEtikFile,
              },
              {
                id: "integritas",
                title: "Banner Integritas",
                teks: opdSmapIntegritasTeks,
                setTeks: setOpdSmapIntegritasTeks,
                file: opdSmapIntegritasFile,
                setFile: setOpdSmapIntegritasFile,
              },
              {
                id: "antisuap",
                title: "Banner Anti Suap",
                teks: opdSmapAntisuapTeks,
                setTeks: setOpdSmapAntisuapTeks,
                file: opdSmapAntisuapFile,
                setFile: setOpdSmapAntisuapFile,
              },
            ].map((item) => (
              <div key={item.id} className="grid-2" style={{ alignItems: "start" }}>
                <div>
                  <label className="label" htmlFor={`smap-${item.id}-teks`}>{item.title} — Teks</label>
                  <textarea
                    id={`smap-${item.id}-teks`}
                    className="textarea"
                    rows={2}
                    placeholder={`Uraian ${item.title.toLowerCase()}...`}
                    value={item.teks}
                    onChange={(e) => { item.setTeks(e.target.value); setIsOpdDirty(true); }}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: "8px" }}>
                  <div style={{ flex: 1 }}>
                    <FileUploadInput
                      label={`${item.title} (JPG/PNG/PDF)`}
                      uploadedFile={item.file}
                      onUploaded={(f) => { item.setFile(f); setIsOpdDirty(true); }}
                      onUploadFn={uploadFile}
                    />
                  </div>
                  {item.file && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => { item.setFile(null); setIsOpdDirty(true); }}
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div style={{ paddingTop: "14px", borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: "12px" }}>
            <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 600 }}>Pengantar Halaman Data, Pelatihan, Pengawasan &amp; Registrasi</h3>
            <div className="grid-2">
              <div>
                <label className="label" htmlFor="hal-data-jakon">Pengantar Data Jakon</label>
                <textarea
                  id="hal-data-jakon"
                  className="textarea"
                  rows={2}
                  placeholder="Ringkasan Data Jakon"
                  value={opdDataJakonTeks}
                  onChange={(e) => { setOpdDataJakonTeks(e.target.value); setIsOpdDirty(true); }}
                />
              </div>
              <div>
                <label className="label" htmlFor="hal-pelatihan">Pengantar Pelatihan Publik</label>
                <textarea
                  id="hal-pelatihan"
                  className="textarea"
                  rows={2}
                  placeholder="Ringkasan Pelatihan"
                  value={opdPelatihanTeks}
                  onChange={(e) => { setOpdPelatihanTeks(e.target.value); setIsOpdDirty(true); }}
                />
              </div>
              <div>
                <label className="label" htmlFor="hal-pengawasan">Pengantar Pengawasan / Data Kecelakaan</label>
                <textarea
                  id="hal-pengawasan"
                  className="textarea"
                  rows={2}
                  placeholder="Ringkasan Kecelakaan"
                  value={opdPengawasanTeks}
                  onChange={(e) => { setOpdPengawasanTeks(e.target.value); setIsOpdDirty(true); }}
                />
              </div>
              <div>
                <label className="label" htmlFor="hal-reg-sub">Subjudul Halaman Registrasi Rekanan</label>
                <input
                  id="hal-reg-sub"
                  className="input"
                  placeholder={DEFAULT_REGISTRASI_SUBJUDUL}
                  value={opdRegistrasiSubjudul}
                  onChange={(e) => { setOpdRegistrasiSubjudul(e.target.value); setIsOpdDirty(true); }}
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="hal-reg-panduan">Catatan / Panduan Tambahan Registrasi Rekanan</label>
              <textarea
                id="hal-reg-panduan"
                className="textarea"
                rows={2}
                placeholder="Syarat dokumen NIB, NPWP, SBU/SKK yang tampil sebelum formulir pendaftaran..."
                value={opdRegistrasiPanduan}
                onChange={(e) => { setOpdRegistrasiPanduan(e.target.value); setIsOpdDirty(true); }}
              />
            </div>
          </div>

          <div style={{ paddingTop: "14px", borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: "12px" }}>
            <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 600 }}>Video Pengenalan &amp; Pedoman (Beranda)</h3>
            {DEFAULT_PUBLIC_VIDEOS.map((def, idx) => {
              const cur = opdVideoFields[idx] ?? { judul: "", subjudul: "", url: "" };
              const updateField = (key: "judul" | "subjudul" | "url", val: string) => {
                setOpdVideoFields((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, [key]: val } : item))
                );
                setIsOpdDirty(true);
              };
              return (
                <div key={def.id} className="grid-3" style={{ alignItems: "end" }}>
                  <div>
                    <label className="label" htmlFor={`vid-${idx}-j`}>Judul Video {idx + 1}</label>
                    <input
                      id={`vid-${idx}-j`}
                      className="input"
                      placeholder={def.judul}
                      value={cur.judul}
                      onChange={(e) => updateField("judul", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor={`vid-${idx}-s`}>Deskripsi Video {idx + 1}</label>
                    <input
                      id={`vid-${idx}-s`}
                      className="input"
                      placeholder={def.subjudul}
                      value={cur.subjudul}
                      onChange={(e) => updateField("subjudul", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor={`vid-${idx}-u`}>Path / URL Video {idx + 1}</label>
                    <input
                      id={`vid-${idx}-u`}
                      className="input mono"
                      placeholder={def.src}
                      value={cur.url}
                      onChange={(e) => updateField("url", e.target.value)}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button type="submit" className="btn btn-primary">Simpan Halaman &amp; SMAP</button>
          </div>
        </form>

        <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 600 }}>Peta Pengelolaan Seluruh Menu Publik</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Menu Publik</th>
                  <th>Rute Publik</th>
                  <th>Sumber &amp; Akses Edit Admin</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { menu: "Beranda & Profil DUKJK (Renstra, Tupoksi, Struktur)", pub: "/profil", adminHref: "/admin/publikasi?tab=opd", adminLabel: "Edit di Profil & Beranda" },
                  { menu: "Layanan (Sekilas SIBIJAK, FAQ) & SMAP", pub: "/layanan", adminHref: "/admin/publikasi?tab=halaman", adminLabel: "Formulir di atas" },
                  { menu: "Berita Terbaru", pub: "/berita", adminHref: "/admin/publikasi?tab=berita", adminLabel: "Kelola Berita" },
                  { menu: "Peraturan", pub: "/peraturan", adminHref: "/admin/publikasi?tab=peraturan", adminLabel: "Kelola Peraturan" },
                  { menu: "Data Jakon — Daftar OPD", pub: "/data-jakon?tab=opd", adminHref: "/admin/publikasi?tab=opd", adminLabel: "Edit Profil OPD" },
                  { menu: "Data Jakon — Paket Pekerjaan", pub: "/data-jakon?tab=paket", adminHref: "/admin/sijaki?tab=paket", adminLabel: "Kelola Paket Pekerjaan" },
                  { menu: "Data Jakon — Badan Usaha & TKK", pub: "/data-jakon?tab=badan-usaha", adminHref: "/admin/administrasi?tab=akun", adminLabel: "Kelola Badan Usaha" },
                  { menu: "Data Jakon — Tenaga Kerja (TKK)", pub: "/data-jakon?tab=badan-usaha", adminHref: "/admin/sijaki?tab=sdm", adminLabel: "Kelola SDM / TKK" },
                  { menu: "Pelatihan (Tenaga Ahli & Terampil)", pub: "/pelatihan-publik", adminHref: "/admin/pelatihan", adminLabel: "Kelola Pelatihan" },
                  { menu: "Pengawasan — Data Kecelakaan", pub: "/pengawasan-publik", adminHref: "/admin/sijaki?tab=kecelakaan", adminLabel: "Kelola Kecelakaan & Nihil" },
                  { menu: "Registrasi Rekanan", pub: "/registrasi-rekanan", adminHref: "/admin/administrasi?tab=akun", adminLabel: "Verifikasi Pendaftar" },
                ].map((row) => (
                  <tr key={row.menu}>
                    <td style={{ fontWeight: 500 }}>{row.menu}</td>
                    <td>
                      <a href={row.pub} target="_blank" rel="noreferrer" className="mono" style={{ color: "var(--accent)", fontSize: "12.5px" }}>
                        {row.pub}
                      </a>
                    </td>
                    <td>
                      <Link href={row.adminHref} className="btn btn-secondary btn-sm">
                        {row.adminLabel}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      )}

      {tab === "berita" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari judul berita..."
                  aria-label="Cari berita"
                  value={berSearch}
                  onChange={(e) => setBerSearch(e.target.value)}
                />
              </div>
              <AppSelect
                compact
                aria-label="Filter status berita"
                style={{ width: "160px" }}
                value={berStatusFilter}
                onChange={(e) => setBerStatusFilter(e.target.value)}
              >
                <option value="">Semua Status</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
              </AppSelect>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setBerSearch("");
                  setBerStatusFilter("");
                }}
              >
                Reset
              </button>
            </div>
            <div className="filter-toolbar-actions">
              {selectedBerIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    const ok = await swalConfirm(`Hapus ${selectedBerIds.length} berita terpilih?`, {
                      title: "Hapus Berita Terpilih",
                      danger: true,
                      confirmText: "Ya, Hapus",
                    });
                    if (!ok) return;
                    try {
                      await Promise.all(selectedBerIds.map((id) => apiFetch(`/api/berita/${id}`, { method: "DELETE" })));
                      const cnt = selectedBerIds.length;
                      setSelectedBerIds([]);
                      await load();
                      await swalSuccess(`${cnt} berita dihapus.`);
                    } catch (err) {
                      await swalError((err as Error).message);
                    }
                  }}
                >
                  Hapus Terpilih ({selectedBerIds.length})
                </button>
              )}
              <a href="/api/export?table=berita&format=xlsx" className="btn btn-secondary btn-sm">XLSX</a>
              <a href="/api/export?table=berita&format=csv" className="btn btn-secondary btn-sm">CSV</a>
              <a href="/berita" target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                <ExternalLink size={14} strokeWidth={1.75} />
                <span>Halaman Publik</span>
              </a>
              <button type="button" className="btn btn-primary btn-sm" onClick={openNewBerita}>
                <Plus size={14} strokeWidth={1.75} />
                <span>Buat Berita</span>
              </button>
            </div>
          </div>

          <div className="table-wrap">
            {filteredBerita.length === 0 ? (
              <EmptyState text="Belum ada berita yang sesuai filter." />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua berita"
                        checked={filteredBerita.length > 0 && filteredBerita.every((b) => selectedBerIds.includes(b.id))}
                        onChange={(e) => setSelectedBerIds(e.target.checked ? filteredBerita.map((b) => b.id) : [])}
                      />
                    </th>
                    <th>Judul</th><th>Status</th><th>Dilihat</th><th>Tgl Publish</th><th>Created At</th><th>Updated At</th><th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBerita.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${b.judul}`}
                          checked={selectedBerIds.includes(b.id)}
                          onChange={(e) =>
                            setSelectedBerIds((prev) =>
                              e.target.checked ? [...prev, b.id] : prev.filter((x) => x !== b.id)
                            )
                          }
                        />
                      </td>
                      <td>
                        <CompactCell
                          text={b.judul}
                          bold
                          title="Judul Berita"
                          details={b.file_id ? [{ label: "Lampiran", value: "Lihat Berkas", href: `/api/files/${b.file_id}` }] : []}
                        />
                      </td>
                      <td><StatusBadge status={b.status} /></td>
                      <td className="mono">{b.dilihat}</td>
                      <td className="mono">{b.tgl_publish ? String(b.tgl_publish).slice(0, 10) : "-"}</td>
                      <td className="mono">{b.created_at ? String(b.created_at).slice(0, 10) : "-"}</td>
                      <td className="mono">{b.updated_at ? String(b.updated_at).slice(0, 10) : "-"}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              try {
                                const det = await apiFetch<{
                                  id: string;
                                  judul: string;
                                  isi: string;
                                  status: "DRAFT" | "PUBLISHED";
                                  file_id?: string | null;
                                  file_nama?: string | null;
                                }>(`/api/berita/${b.id}?preview=1`);
                                setEditBerId(det.id);
                                setBerJudul(det.judul);
                                setBerIsi(det.isi ?? "");
                                setBerStatus(det.status);
                                setBerFile(
                                  det.file_id
                                    ? { id: det.file_id, nama_asli: det.file_nama || "Lampiran Berita" }
                                    : null
                                );
                                setShowBerModal(true);
                              } catch (e2) {
                                await swalError((e2 as Error).message);
                              }
                            }}
                          >
                            Ubah
                          </button>
                          {b.status === "DRAFT" ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ minWidth: "88px" }}
                              onClick={async () => {
                                const ok = await swalConfirm(`Terbitkan berita "${b.judul}" ke halaman publik?`, {
                                  title: "Terbitkan Berita",
                                  confirmText: "Ya, Terbitkan",
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/berita/${b.id}`, { method: "PATCH", body: { status: "PUBLISHED" } });
                                  await load();
                                  await swalSuccess("Berita diterbitkan.");
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Terbitkan
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ minWidth: "88px" }}
                              onClick={async () => {
                                const ok = await swalConfirm(`Arsipkan berita "${b.judul}" agar tidak tampil di publik?`, {
                                  title: "Arsipkan Berita",
                                  confirmText: "Ya, Arsipkan",
                                  danger: true,
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/berita/${b.id}`, { method: "PATCH", body: { status: "DRAFT" } });
                                  await load();
                                  await swalSuccess("Berita diarsipkan.");
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Arsipkan
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              const ok = await swalConfirm(`Hapus berita "${b.judul}"?`, {
                                danger: true,
                                confirmText: "Hapus",
                              });
                              if (!ok) return;
                              try {
                                await apiFetch(`/api/berita/${b.id}`, { method: "DELETE" });
                                await load();
                                await swalSuccess("Berita dihapus.");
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

      {tab === "peraturan" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="filter-toolbar">
            <div className="filter-toolbar-controls">
              <div className="filter-search-wrap">
                <Search size={14} strokeWidth={1.75} className="filter-search-icon" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Cari nomor atau judul..."
                  aria-label="Cari peraturan"
                  value={perSearch}
                  onChange={(e) => setPerSearch(e.target.value)}
                />
              </div>
              <AppSelect
                compact
                aria-label="Filter kategori peraturan"
                style={{ width: "160px" }}
                value={perKatFilter}
                onChange={(e) => setPerKatFilter(e.target.value)}
              >
                <option value="">Semua kategori</option>
                {kategoriPeraturanList.length > 0
                  ? kategoriPeraturanList.map((k) => (
                      <option key={k.kode} value={k.kode}>{k.nama}</option>
                    ))
                  : [
                      "KEPUTUSAN BUPATI/WALIKOTA",
                      "KEPUTUSAN GUBERNUR",
                      "KEPUTUSAN MENTRI",
                      "PERATURAN BUPATI/WALIKOTA",
                      "PERATURAN DAERAH",
                      "PERATURAN GUBERNUR",
                      "PERATURAN MENTERI",
                    ].map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
              </AppSelect>
              <AppSelect
                compact
                aria-label="Filter status peraturan"
                style={{ width: "150px" }}
                value={perStatusFilter}
                onChange={(e) => setPerStatusFilter(e.target.value)}
              >
                <option value="">Semua status</option>
                <option value="PUBLISHED">Terbit</option>
                <option value="DRAFT">Draf</option>
              </AppSelect>
              <YearSelect
                compact
                emptyLabel="Semua tahun"
                style={{ width: "130px" }}
                aria-label="Filter tahun peraturan"
                value={perTahunFilter}
                onChangeYear={setPerTahunFilter}
              />
              {(perSearch || perKatFilter || perStatusFilter || perTahunFilter) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setPerSearch("");
                    setPerKatFilter("");
                    setPerStatusFilter("");
                    setPerTahunFilter("");
                  }}
                >
                  Reset
                </button>
              )}
            </div>
            <div className="filter-toolbar-actions">
              {selectedPerIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    const ok = await swalConfirm(`Hapus ${selectedPerIds.length} peraturan terpilih?`, {
                      title: "Hapus Peraturan Terpilih",
                      danger: true,
                      confirmText: "Ya, Hapus",
                    });
                    if (!ok) return;
                    try {
                      await Promise.all(selectedPerIds.map((id) => apiFetch(`/api/peraturan/${id}`, { method: "DELETE" })));
                      const cnt = selectedPerIds.length;
                      setSelectedPerIds([]);
                      await load();
                      await swalSuccess(`${cnt} peraturan dihapus.`);
                    } catch (err) {
                      await swalError((err as Error).message);
                    }
                  }}
                >
                  Hapus Terpilih ({selectedPerIds.length})
                </button>
              )}
              <a href={`/api/export?table=peraturan&format=xlsx${perTahunFilter ? `&tahun=${perTahunFilter}` : ""}`} className="btn btn-secondary btn-sm">XLSX</a>
              <a href={`/api/export?table=peraturan&format=csv${perTahunFilter ? `&tahun=${perTahunFilter}` : ""}`} className="btn btn-secondary btn-sm">CSV</a>
              <a href="/peraturan" target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                <ExternalLink size={14} strokeWidth={1.75} />
                <span>Halaman Publik</span>
              </a>
              <button type="button" className="btn btn-primary btn-sm" onClick={openNewPeraturan}>
                <Plus size={14} strokeWidth={1.75} />
                <span>Tambah Peraturan</span>
              </button>
            </div>
          </div>

          <div className="table-wrap">
            {filteredPeraturan.length === 0 ? (
              <EmptyState text="Belum ada peraturan yang sesuai filter." />
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        aria-label="Pilih semua peraturan"
                        checked={filteredPeraturan.length > 0 && filteredPeraturan.every((p) => selectedPerIds.includes(p.id))}
                        onChange={(e) => setSelectedPerIds(e.target.checked ? filteredPeraturan.map((p) => p.id) : [])}
                      />
                    </th>
                    <th>No</th><th>Jenis</th><th>Judul</th><th>Link</th><th>Nomor</th><th>Tahun</th><th>Status</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPeraturan.map((p, pIdx) => (
                    <tr key={p.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${p.judul}`}
                          checked={selectedPerIds.includes(p.id)}
                          onChange={(e) =>
                            setSelectedPerIds((prev) =>
                              e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)
                            )
                          }
                        />
                      </td>
                      <td className="mono">{pIdx + 1}</td>
                      <td className="mono">{p.kategori}</td>
                      <td><CompactCell text={p.judul} title="Judul Peraturan" /></td>
                      <td>
                        <div className="table-actions">
                          {p.file_id && (
                            <a href={`/api/files/${p.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                              PDF
                            </a>
                          )}
                          {safeExternalHref(p.tautan_eksternal) && (
                            <a href={safeExternalHref(p.tautan_eksternal)!} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                              Tautan
                            </a>
                          )}
                          {!p.file_id && !safeExternalHref(p.tautan_eksternal) && (
                            <span style={{ color: "var(--ink-faint)", fontSize: "12px" }}>-</span>
                          )}
                        </div>
                      </td>
                      <td className="mono">{p.nomor}</td>
                      <td className="mono">{p.tahun}</td>
                      <td><StatusBadge status={p.status} /></td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditPerId(p.id);
                              setPerKat(p.kategori);
                              setPerNomor(p.nomor);
                              setPerJudul(p.judul);
                              setPerTahun(p.tahun);
                              setPerTautan(p.tautan_eksternal ?? "");
                              setPerFileId(p.file_id);
                              setPerFileName(p.file_id ? (p.file_nama ?? "Terlampir") : null);
                              setPerStatus(p.status === "DRAFT" ? "DRAFT" : "PUBLISHED");
                              setShowPerModal(true);
                            }}
                          >
                            Ubah
                          </button>
                          {p.status === "DRAFT" ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Terbitkan peraturan "${p.judul}" ke halaman publik?`, {
                                  title: "Terbitkan Peraturan",
                                  confirmText: "Ya, Terbitkan",
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/peraturan/${p.id}`, { method: "PATCH", body: { status: "PUBLISHED" } });
                                  await load();
                                  await swalSuccess("Peraturan diterbitkan.");
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Terbitkan
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={async () => {
                                const ok = await swalConfirm(`Arsipkan peraturan "${p.judul}" agar tidak tampil di publik?`, {
                                  title: "Arsipkan Peraturan",
                                  confirmText: "Ya, Arsipkan",
                                  danger: true,
                                });
                                if (!ok) return;
                                try {
                                  await apiFetch(`/api/peraturan/${p.id}`, { method: "PATCH", body: { status: "DRAFT" } });
                                  await load();
                                  await swalSuccess("Peraturan diarsipkan.");
                                } catch (e2) {
                                  await swalError((e2 as Error).message);
                                }
                              }}
                            >
                              Arsipkan
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              const ok = await swalConfirm(`Hapus peraturan "${p.judul}"?`, {
                                danger: true,
                                confirmText: "Hapus",
                              });
                              if (!ok) return;
                              try {
                                await apiFetch(`/api/peraturan/${p.id}`, { method: "DELETE" });
                                await load();
                                await swalSuccess("Peraturan dihapus.");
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

      <HeroModal
        isOpen={showBerModal}
        onOpenChange={(open) => {
          setShowBerModal(open);
          if (!open) setEditBerId(null);
        }}
        title={editBerId ? "Ubah Berita" : "Tambah Berita"}
        subtitle="Artikel berstatus Terbit langsung tampil di halaman berita publik."
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              if (editBerId) {
                await apiFetch(`/api/berita/${editBerId}`, {
                  method: "PATCH",
                  body: {
                    judul: berJudul,
                    isi: berIsi,
                    status: berStatus,
                    file_id: berFile?.id ?? null,
                  },
                });
              } else {
                await apiFetch("/api/berita", {
                  method: "POST",
                  body: {
                    judul: berJudul,
                    isi: berIsi,
                    status: berStatus,
                    file_id: berFile?.id ?? null,
                  },
                });
              }
              const wasEdit = Boolean(editBerId);
              setShowBerModal(false);
              setEditBerId(null);
              setBerJudul("");
              setBerIsi("");
              setBerStatus("PUBLISHED");
              setBerFile(null);
              await load();
              await swalSuccess(wasEdit ? "Berita diperbarui." : "Berita disimpan.");
            } catch (e2) {
              await swalError((e2 as Error).message);
            }
          }}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="ber-judul">Judul Berita *</label>
              <input
                id="ber-judul"
                className="input"
                placeholder="Judul berita..."
                required
                minLength={3}
                value={berJudul}
                onChange={(e) => setBerJudul(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="ber-status">Status Publikasi</label>
              <AppSelect id="ber-status" value={berStatus} onChange={(e) => setBerStatus(e.target.value as "DRAFT" | "PUBLISHED")}>
                <option value="PUBLISHED">Terbit</option>
                <option value="DRAFT">Draf</option>
              </AppSelect>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="ber-isi">Isi Berita *</label>
            <textarea
              id="ber-isi"
              className="textarea"
              style={{ minHeight: "140px" }}
              placeholder="Tuliskan isi berita..."
              required
              minLength={10}
              value={berIsi}
              onChange={(e) => setBerIsi(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: "8px", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: "240px" }}>
              <FileUploadInput
                label="Foto / Lampiran Berita (Opsional)"
                uploadedFile={berFile}
                onUploaded={setBerFile}
                onUploadFn={uploadFile}
              />
            </div>
            {berFile && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBerFile(null)}>
                Hapus Lampiran
              </button>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowBerModal(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">{editBerId ? "Simpan Perubahan" : "Simpan Berita"}</button>
          </div>
        </form>
      </HeroModal>

      <HeroModal
        isOpen={showPerModal}
        onOpenChange={(open) => {
          setShowPerModal(open);
          if (!open) setEditPerId(null);
        }}
        title={editPerId ? "Ubah Peraturan" : "Tambah Peraturan"}
        subtitle="Lampirkan dokumen PDF atau tautan sumber resmi regulasi jasa konstruksi."
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              if (editPerId) {
                await apiFetch(`/api/peraturan/${editPerId}`, {
                  method: "PATCH",
                  body: {
                    kategori: perKat,
                    judul: perJudul,
                    nomor: perNomor,
                    tahun: perTahun,
                    status: perStatus,
                    tautan_eksternal: perTautan.trim() || null,
                    file_id: perFileId,
                  },
                });
              } else {
                await apiFetch("/api/peraturan", {
                  method: "POST",
                  body: {
                    kategori: perKat,
                    judul: perJudul,
                    nomor: perNomor,
                    tahun: perTahun,
                    tautan_eksternal: perTautan.trim() || null,
                    file_id: perFileId,
                    status: perStatus,
                  },
                });
              }
              const wasEdit = Boolean(editPerId);
              setShowPerModal(false);
              setEditPerId(null);
              setPerKat("PERATURAN MENTERI");
              setPerTahun(2026);
              setPerStatus("PUBLISHED");
              setPerJudul("");
              setPerNomor("");
              setPerTautan("");
              setPerFileId(null);
              setPerFileName(null);
              await load();
              await swalSuccess(wasEdit ? "Peraturan diperbarui." : "Peraturan disimpan.");
            } catch (e2) {
              await swalError((e2 as Error).message);
            }
          }}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div className="grid-2">
            <div>
              <label className="label" htmlFor="per-kat">Kategori *</label>
              <AppSelect id="per-kat" required value={perKat} onChange={(e) => setPerKat(e.target.value)}>
                {kategoriPeraturanList.length > 0 ? (
                  kategoriPeraturanList.map((k) => (
                    <option key={k.kode} value={k.kode}>{k.nama}</option>
                  ))
                ) : (
                  <>
                    <option value="KEPUTUSAN BUPATI/WALIKOTA">KEPUTUSAN BUPATI/WALIKOTA</option>
                    <option value="KEPUTUSAN GUBERNUR">KEPUTUSAN GUBERNUR</option>
                    <option value="KEPUTUSAN MENTRI">KEPUTUSAN MENTRI</option>
                    <option value="PERATURAN BUPATI/WALIKOTA">PERATURAN BUPATI/WALIKOTA</option>
                    <option value="PERATURAN DAERAH">PERATURAN DAERAH</option>
                    <option value="PERATURAN GUBERNUR">PERATURAN GUBERNUR</option>
                    <option value="PERATURAN MENTERI">PERATURAN MENTERI</option>
                  </>
                )}
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="per-st">Status Publikasi</label>
              <AppSelect id="per-st" value={perStatus} onChange={(e) => setPerStatus(e.target.value as "DRAFT" | "PUBLISHED")}>
                <option value="PUBLISHED">Terbit</option>
                <option value="DRAFT">Draf</option>
              </AppSelect>
            </div>
            <div>
              <label className="label" htmlFor="per-no">Nomor Peraturan *</label>
              <input id="per-no" className="input mono" placeholder="Contoh: 14" required value={perNomor} onChange={(e) => setPerNomor(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="per-thn">Tahun *</label>
              <YearSelect id="per-thn" required value={perTahun} onChangeYear={(y) => setPerTahun(Number(y))} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="per-jdl">Judul Peraturan *</label>
            <input id="per-jdl" className="input" placeholder="Judul peraturan" required value={perJudul} onChange={(e) => setPerJudul(e.target.value)} />
          </div>
          <div className="grid-2" style={{ alignItems: "flex-end" }}>
            <div>
              <label className="label" htmlFor="per-url">Tautan Eksternal (Opsional)</label>
              <input id="per-url" className="input" placeholder="https://..." value={perTautan} onChange={(e) => setPerTautan(e.target.value)} />
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
                <span>{perFileName ? `PDF: ${perFileName}` : "Unggah PDF"}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  style={{ display: "none" }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const up = await uploadFile(file, false);
                      setPerFileId(up.id);
                      setPerFileName(up.nama_asli);
                    } catch (e2) {
                      await swalError((e2 as Error).message);
                    } finally {
                      e.target.value = "";
                    }
                  }}
                />
              </label>
              {perFileId && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setPerFileId(null);
                    setPerFileName(null);
                  }}
                >
                  Hapus PDF
                </button>
              )}
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowPerModal(false)}>Batal</button>
            <button type="submit" className="btn btn-primary">{editPerId ? "Simpan Perubahan" : "Simpan Peraturan"}</button>
          </div>
        </form>
      </HeroModal>
    </>
  );
}
