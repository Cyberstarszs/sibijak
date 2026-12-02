"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileDown,
  Globe,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicVideoShowcase } from "@/components/PublicVideoShowcase";
import { CompactCell } from "@/components/TableDetail";
import { EmptyState, StatCard, StatusBadge } from "@/components/ui";
import { apiFetch, safeExternalHref } from "@/lib/api-client";
import {
  DEFAULT_HERO_JUDUL,
  DEFAULT_HERO_SUBJUDUL,
} from "@/lib/public-defaults";

interface PublicFileRef {
  id: string;
  nama_asli: string;
  mime: string;
}

interface PublicProfilOpd {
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
  banner_file?: PublicFileRef | null;
  dokumen_file?: PublicFileRef | null;
}

interface PublicPaketRow {
  id: string;
  nama: string;
  nomor_kontrak: string;
  tahun: number;
  nilai_kontrak: string;
  progres_fisik: string | number;
  progres_keuangan: string | number;
  status: string;
  penyedia_nama: string;
  sumber_dana_nama: string;
  jenis_kontrak_nama: string;
}

interface PublicBeritaRow {
  id: string;
  judul: string;
  isi: string;
  dilihat: number;
  tgl_publish: string | null;
  file_id?: string | null;
  file_nama?: string | null;
  file_mime?: string | null;
}

interface PublicPeraturanRow {
  id: string;
  kategori: string;
  judul: string;
  nomor: string;
  tahun: number;
  tautan_eksternal?: string | null;
  file_id?: string | null;
}

interface PublikSipjakiResponse {
  profil: PublicProfilOpd | null;
  statistik: {
    total_paket_terverifikasi: number;
    total_nilai_kontrak: string;
    total_rekanan_terverifikasi: number;
    total_sdm_terverifikasi: number;
    total_sertifikat_terverifikasi: number;
    total_berita_published: number;
    total_peraturan_published: number;
  };
  kecelakaan: {
    total_kejadian: number;
    kejadian_tahun_berjalan: number;
    kecelakaan_nihil: boolean;
    kecelakaan_nihil_tahun: number | null;
  };
  paket: PublicPaketRow[];
  berita: PublicBeritaRow[];
  peraturan: PublicPeraturanRow[];
}

const formatRupiah = (nilai: string | number) =>
  `Rp ${Number(nilai || 0).toLocaleString("id-ID")}`;

export default function HomePage() {
  const [data, setData] = useState<PublikSipjakiResponse | null>(null);
  const [brokenBannerId, setBrokenBannerId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<PublikSipjakiResponse>("/api/publik/sipjaki")
      .then((res) => setData(res))
      .catch(() => undefined);
  }, []);

  const profil = data?.profil ?? null;
  const dp = (profil?.data_pendukung ?? {}) as Record<string, unknown>;
  const pp = (profil?.pelaksanaan_pengawasan ?? {}) as Record<string, unknown>;

  const heroJudul =
    typeof dp.hero_judul === "string" && dp.hero_judul.trim()
      ? dp.hero_judul.trim()
      : DEFAULT_HERO_JUDUL;
  const heroSubjudul =
    typeof dp.hero_subjudul === "string" && dp.hero_subjudul.trim()
      ? dp.hero_subjudul.trim()
      : DEFAULT_HERO_SUBJUDUL;
  const tentangBidang =
    typeof dp.tentang_bidang === "string" ? dp.tentang_bidang.trim() : "";
  const catatanPendukung =
    typeof dp.catatan === "string" ? dp.catatan.trim() : "";
  const catatanPengawasan =
    typeof pp.catatan === "string" ? pp.catatan.trim() : "";

  const bannerFile = profil?.banner_file ?? null;
  const dokumenFile = profil?.dokumen_file ?? null;
  const websiteHref = safeExternalHref(profil?.website);

  const stats = data?.statistik;
  const k3 = data?.kecelakaan;
  const paketList = data?.paket ?? [];
  const beritaList = data?.berita ?? [];
  const peraturanList = data?.peraturan ?? [];
  const hasBannerImage = Boolean(
    bannerFile &&
      bannerFile.mime.startsWith("image/") &&
      brokenBannerId !== bannerFile.id
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />

      {/* Hero Section */}
      <section className="pub-hero">
        <svg
          className="pub-hero-bg-arcs"
          viewBox="0 0 1440 520"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="heroStageGlow" cx="74%" cy="48%" r="36%">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.34" />
              <stop offset="48%" stopColor="#1d4ed8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0f294a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="heroWaveSweep" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.01" />
              <stop offset="55%" stopColor="#60a5fa" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.09" />
            </linearGradient>
            <linearGradient id="heroGoldSweep" x1="15%" y1="100%" x2="100%" y2="15%">
              <stop offset="0%" stopColor="#eab308" stopOpacity="0" />
              <stop offset="45%" stopColor="#f5c342" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#eab308" stopOpacity="0.06" />
            </linearGradient>
          </defs>

          {/* Soft atmospheric spotlight behind transparent PNG */}
          <rect width="1440" height="520" fill="url(#heroStageGlow)" />

          {/* Unified slanted S-wave layers echoing the hero bottom curve */}
          <path
            d="M 0,340 C 400,320 720,440 1440,360 L 1440,520 L 0,520 Z"
            fill="url(#heroWaveSweep)"
          />
          <path
            d="M 0,415 C 440,385 760,490 1440,425 L 1440,520 L 0,520 Z"
            fill="rgba(255, 255, 255, 0.025)"
          />

          {/* Outer framing arcs cradling the illustration */}
          <g fill="none">
            <path
              d="M 0,390 C 420,355 760,465 1440,375"
              stroke="rgba(189, 208, 230, 0.14)"
              strokeWidth="1.25"
            />
            <path
              d="M 180,520 C 560,440 940,355 1440,155"
              stroke="url(#heroGoldSweep)"
              strokeWidth="1.5"
            />
            <circle
              cx="1080"
              cy="245"
              r="325"
              stroke="rgba(189, 208, 230, 0.08)"
              strokeWidth="1"
              strokeDasharray="4 8"
            />
            <circle
              cx="1080"
              cy="245"
              r="425"
              stroke="rgba(189, 208, 230, 0.055)"
              strokeWidth="1"
            />
          </g>
        </svg>

        <div
          className={
            hasBannerImage
              ? "container-page pub-hero-container pub-hero-banner-layout"
              : "container-page pub-hero-container"
          }
        >
          <div className="pub-hero-copy">
            <h1 className="pub-hero-title">{heroJudul}</h1>

            <p className="pub-hero-subtitle">{heroSubjudul}</p>

            <div className="pub-hero-actions">
              <Link href="/login" className="btn btn-gold" style={{ fontWeight: 600 }}>
                Masuk Sistem
              </Link>
              <Link href="/registrasi-rekanan" className="btn pub-hero-btn-ghost">
                Registrasi Rekanan
              </Link>
            </div>
          </div>

          {hasBannerImage && bannerFile ? (
            <div className="pub-hero-banner-card">
              <img
                src={`/api/files/${bannerFile.id}`}
                alt={bannerFile.nama_asli || "Banner Bidang SIBIJAK"}
                width={560}
                height={315}
                fetchPriority="high"
                onError={() => setBrokenBannerId(bannerFile.id)}
                style={{
                  width: "100%",
                  height: "auto",
                  maxHeight: "300px",
                  objectFit: "cover",
                  borderRadius: "12px",
                  display: "block",
                }}
              />
            </div>
          ) : (
            <div className="pub-hero-illustration-wrap">
              <img
                src="/images/hero-sipjaki-illustration.png"
                alt="Ilustrasi kolaborasi tim pengawasan, pengelolaan data, dan layanan jasa konstruksi SIBIJAK Kabupaten Pamekasan"
                width={1576}
                height={885}
                fetchPriority="high"
                className="pub-hero-illustration"
              />
              <div className="pub-hero-stage-floor" aria-hidden="true" />
            </div>
          )}
        </div>

        <svg
          className="pub-hero-curve"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="heroCurveGold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#eab308" stopOpacity="0.45" />
              <stop offset="32%" stopColor="#f5c342" stopOpacity="0.9" />
              <stop offset="68%" stopColor="#eab308" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#f5c342" stopOpacity="0.45" />
            </linearGradient>
          </defs>
          <path
            d="M0,34 C380,18 700,104 1440,56 L1440,120 L0,120 Z"
            fill="rgba(59, 130, 246, 0.14)"
          />
          <path
            d="M0,34 C380,18 700,104 1440,56"
            fill="none"
            stroke="rgba(189, 208, 230, 0.24)"
            strokeWidth="1.25"
          />
          <path
            d="M0,14 C420,8 720,116 1440,78 L1440,120 L0,120 Z"
            fill="var(--bg)"
          />
          <path
            d="M0,14 C420,8 720,116 1440,78"
            fill="none"
            stroke="url(#heroCurveGold)"
            strokeWidth="2.5"
          />
        </svg>
      </section>

      <main
        id="main-content"
        className="container-page"
        style={{
          flex: 1,
          padding: "0 24px 56px",
          display: "flex",
          flexDirection: "column",
          gap: "28px",
        }}
      >
        {/* KPI Publik */}
        <section className="grid-cards pub-main-overlap" aria-label="Ringkasan data publik">
          <StatCard
            label="Paket Terverifikasi"
            value={stats?.total_paket_terverifikasi ?? 0}
            meta={formatRupiah(stats?.total_nilai_kontrak ?? 0)}
          />
          <StatCard
            label="Badan Usaha Terdaftar"
            value={stats?.total_rekanan_terverifikasi ?? 0}
            meta={`${stats?.total_sdm_terverifikasi ?? 0} TKK · ${stats?.total_sertifikat_terverifikasi ?? 0} Sertifikat`}
          />
          <StatCard
            label={`Kejadian K3 (${k3?.kecelakaan_nihil_tahun ?? profil?.tahun ?? 2026})`}
            value={k3?.kejadian_tahun_berjalan ?? 0}
            meta={
              k3?.kecelakaan_nihil
                ? `Status nihil aktif · ${k3?.total_kejadian ?? 0} arsip`
                : `${k3?.total_kejadian ?? 0} laporan tercatat`
            }
          />
          <StatCard
            label="Berita Terbit"
            value={stats?.total_berita_published ?? 0}
            meta={`${stats?.total_peraturan_published ?? 0} Peraturan Konstruksi`}
          />
        </section>

        {/* Video Pengenalan & Pedoman */}
        <PublicVideoShowcase dataPendukung={dp} />

        {/* Profil OPD, Bidang & Seksi */}
        <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>
                {profil?.bidang || "Bidang Jasa Konstruksi"}
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--ink-muted)" }}>
                Seksi {profil?.seksi || "Perencanaan & Pembinaan Konstruksi"} · Suburusan {profil?.level_suburusan || "Tusi"}
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              {k3?.kecelakaan_nihil && (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "4px 10px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 500,
                    background: "var(--ok-bg)",
                    color: "var(--ok-fg)",
                  }}
                >
                  <ShieldCheck size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>Kecelakaan Nihil {k3.kecelakaan_nihil_tahun ?? ""}</span>
                </span>
              )}
              {dokumenFile && (
                <a
                  href={`/api/files/${dokumenFile.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <FileDown size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>{dokumenFile.nama_asli || "Profil Bidang (PDF)"}</span>
                </a>
              )}
              <span
                className="mono"
                style={{
                  fontSize: "12px",
                  fontWeight: 500,
                  color: "var(--ink-secondary)",
                  background: "var(--surface-subtle)",
                  padding: "4px 10px",
                  borderRadius: "6px",
                }}
              >
                Tahun {profil?.tahun ?? "-"}
              </span>
            </div>
          </div>

          {(tentangBidang || catatanPendukung || catatanPengawasan) && (
            <div
              style={{
                paddingTop: "12px",
                borderTop: "1px solid var(--border)",
                fontSize: "14px",
                lineHeight: 1.6,
                color: "var(--ink-secondary)",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              {tentangBidang && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{tentangBidang}</p>}
              {catatanPengawasan && (
                <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-muted)" }}>
                  Pelaksanaan pengawasan: {catatanPengawasan}
                </p>
              )}
              {catatanPendukung && (
                <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-muted)" }}>
                  Keterangan: {catatanPendukung}
                </p>
              )}
            </div>
          )}

          <div className="grid-2" style={{ gap: "24px", paddingTop: "16px", borderTop: "1px solid var(--border)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "13.5px", color: "var(--ink-secondary)" }}>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)" }}>Kontak Layanan</div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <MapPin size={16} strokeWidth={1.5} aria-hidden="true" style={{ color: "var(--ink-muted)", flexShrink: 0 }} />
                <span>{profil?.alamat || "Jl. Kabupaten Pamekasan"}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <Phone size={16} strokeWidth={1.5} aria-hidden="true" style={{ color: "var(--ink-muted)", flexShrink: 0 }} />
                <span className="mono">{profil?.telepon || "-"}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <Mail size={16} strokeWidth={1.5} aria-hidden="true" style={{ color: "var(--ink-muted)", flexShrink: 0 }} />
                <span>{profil?.email || "-"}</span>
              </div>
              {websiteHref && (
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Globe size={16} strokeWidth={1.5} aria-hidden="true" style={{ color: "var(--ink-muted)", flexShrink: 0 }} />
                  <a href={websiteHref} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>
                    {profil?.website}
                  </a>
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)" }}>Aparatur Bidang</div>
              <div className="pub-staff-grid">
                <div className="pub-staff-tile">
                  <div className="pub-staff-label">PNS</div>
                  <div className="mono pub-staff-value">{profil?.jumlah_pns ?? 0}</div>
                </div>
                <div className="pub-staff-tile">
                  <div className="pub-staff-label">Manajerial</div>
                  <div className="mono pub-staff-value">{profil?.pejabat_manajerial ?? 0}</div>
                </div>
                <div className="pub-staff-tile">
                  <div className="pub-staff-label">Fungsional</div>
                  <div className="mono pub-staff-value">{profil?.pejabat_fungsional ?? 0}</div>
                </div>
                <div className="pub-staff-tile">
                  <div className="pub-staff-label">P3K / Non-ASN</div>
                  <div className="mono pub-staff-value">
                    {(profil?.jumlah_p3k ?? 0) + (profil?.jumlah_non_asn ?? 0)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Tabel Paket Pekerjaan Publik Terverifikasi */}
        <section style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>Paket Pekerjaan Terverifikasi</h2>
              <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--ink-muted)" }}>
                Paket konstruksi yang telah diverifikasi Dinas Kabupaten Pamekasan
              </p>
            </div>
            <Link href="/data-jakon?tab=paket" className="pub-section-more">
              Lihat semua
            </Link>
          </div>

          {paketList.length === 0 ? (
            <div className="card card-pad">
              <EmptyState text="Belum ada paket pekerjaan terverifikasi" />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tahun</th>
                    <th>Nama Paket</th>
                    <th>Penyedia</th>
                    <th style={{ textAlign: "right" }}>Nilai Kontrak</th>
                    <th>Progres</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paketList.slice(0, 10).map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.tahun}</td>
                      <td>
                        <CompactCell
                          text={p.nama}
                          bold
                          maxWidth="260px"
                          title="Detail Paket Pekerjaan"
                          details={[
                            { label: "Nama Paket", value: p.nama },
                            { label: "No. Kontrak", value: p.nomor_kontrak, mono: true },
                            { label: "Penyedia", value: p.penyedia_nama },
                            { label: "Sumber Dana", value: p.sumber_dana_nama },
                            { label: "Jenis Kontrak", value: p.jenis_kontrak_nama },
                            { label: "Nilai Kontrak", value: formatRupiah(p.nilai_kontrak), mono: true },
                            {
                              label: "Progres",
                              value: `Fisik ${p.progres_fisik ?? 0}% · Keuangan ${p.progres_keuangan ?? 0}%`,
                              mono: true,
                            },
                          ]}
                        />
                      </td>
                      <td><CompactCell text={p.penyedia_nama} maxWidth="190px" title="Penyedia Jasa" /></td>
                      <td className="mono" style={{ textAlign: "right" }}>{formatRupiah(p.nilai_kontrak)}</td>
                      <td className="mono">
                        F {p.progres_fisik ?? 0}% · K {p.progres_keuangan ?? 0}%
                      </td>
                      <td><StatusBadge status={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Berita & Peraturan */}
        <section className="grid-2" style={{ alignItems: "start", gap: "20px" }}>
          <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>Berita Terbaru</h2>
              <Link href="/berita" className="pub-section-more">
                Lihat semua
              </Link>
            </div>
            {beritaList.length === 0 ? (
              <EmptyState text="Belum ada berita diterbitkan" />
            ) : (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {beritaList.slice(0, 5).map((b, idx) => (
                  <Link
                    key={b.id}
                    href={`/berita?id=${b.id}`}
                    className="pub-news-row"
                    style={{ borderTop: idx > 0 ? "1px solid var(--border)" : "none" }}
                  >
                    {b.file_id && b.file_mime?.startsWith("image/") && (
                      <img
                        src={`/api/files/${b.file_id}`}
                        alt={b.file_nama || b.judul}
                        width={72}
                        height={54}
                        loading="lazy"
                        style={{
                          width: "72px",
                          height: "54px",
                          objectFit: "cover",
                          borderRadius: "6px",
                          flexShrink: 0,
                          border: "1px solid var(--border)",
                        }}
                      />
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: "14px", color: "var(--ink)" }}>{b.judul}</div>
                      <div
                        style={{
                          fontSize: "13px",
                          color: "var(--ink-muted)",
                          marginTop: "4px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                        }}
                      >
                        {b.isi}
                      </div>
                      <div className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "4px" }}>
                        {b.tgl_publish ? b.tgl_publish.slice(0, 10) : "-"} · {b.dilihat} dilihat
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>Peraturan Konstruksi</h2>
              <Link href="/peraturan" className="pub-section-more">
                Lihat semua
              </Link>
            </div>
            {peraturanList.length === 0 ? (
              <EmptyState text="Belum ada peraturan diterbitkan" />
            ) : (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {peraturanList.slice(0, 6).map((p, idx) => {
                  const extHref = safeExternalHref(p.tautan_eksternal);
                  return (
                    <div
                      key={p.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                        padding: "12px 0",
                        borderTop: idx > 0 ? "1px solid var(--border)" : "none",
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="mono" style={{ fontSize: "12px", color: "var(--accent)", fontWeight: 600 }}>
                          {p.kategori} · No. {p.nomor} Tahun {p.tahun}
                        </div>
                        <div style={{ fontSize: "14px", fontWeight: 500, color: "var(--ink)", marginTop: "4px" }}>
                          {p.judul}
                        </div>
                      </div>
                      <div className="table-actions">
                        {p.file_id && (
                          <a
                            href={`/api/files/${p.file_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary btn-sm"
                          >
                            PDF
                          </a>
                        )}
                        {extHref && (
                          <a
                            href={extHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                          >
                            Tautan
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      <PublicFooter profil={profil} />
    </div>
  );
}
