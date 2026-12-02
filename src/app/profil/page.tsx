"use client";

import React, { useEffect, useState } from "react";
import { FileDown, Globe, Mail, MapPin, Phone } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { PublicBannerFileRef, PublicBannerViewer } from "@/components/PublicBannerViewer";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { StatCard } from "@/components/ui";
import { apiFetch, safeExternalHref, useTabQueryState } from "@/lib/api-client";
import {
  DEFAULT_RENSTRA_TEXT,
  DEFAULT_STRUKTUR_TEXT,
  DEFAULT_TUPOKSI_TEXT,
} from "@/lib/public-defaults";

interface PublicProfil {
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
  banner_file?: PublicBannerFileRef | null;
  dokumen_file?: PublicBannerFileRef | null;
  renstra_file?: PublicBannerFileRef | null;
  tupoksi_file?: PublicBannerFileRef | null;
  struktur_file?: PublicBannerFileRef | null;
}

export default function ProfilDukjkPage() {
  const [bagian, setBagian] = useTabQueryState(
    "renstra",
    ["renstra", "tupoksi", "struktur"] as const,
    "bagian"
  );
  const [profil, setProfil] = useState<PublicProfil | null>(null);

  useEffect(() => {
    apiFetch<{ profil: PublicProfil | null }>("/api/publik/sipjaki")
      .then((res) => setProfil(res.profil))
      .catch(() => undefined);
  }, []);

  const dp = (profil?.data_pendukung ?? {}) as Record<string, unknown>;
  const renstraTeks =
    typeof dp.renstra_teks === "string" && dp.renstra_teks.trim()
      ? dp.renstra_teks.trim()
      : DEFAULT_RENSTRA_TEXT;
  const tupoksiTeks =
    typeof dp.tupoksi_teks === "string" && dp.tupoksi_teks.trim()
      ? dp.tupoksi_teks.trim()
      : typeof dp.tentang_bidang === "string" && dp.tentang_bidang.trim()
        ? dp.tentang_bidang.trim()
        : DEFAULT_TUPOKSI_TEXT;
  const strukturTeks =
    typeof dp.struktur_teks === "string" && dp.struktur_teks.trim()
      ? dp.struktur_teks.trim()
      : DEFAULT_STRUKTUR_TEXT;

  const renstraFile = profil?.renstra_file ?? null;
  const tupoksiFile = profil?.tupoksi_file ?? null;
  const strukturFile = profil?.struktur_file ?? null;
  const dokumenFile = profil?.dokumen_file ?? null;
  const websiteHref = safeExternalHref(profil?.website);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Profil DUKJK"
        subtitle="Rencana strategis, tugas pokok dan fungsi, serta struktur organisasi suburusan jasa konstruksi Kabupaten Pamekasan."
      />

      <main
        id="main-content"
        className="container-page"
        style={{
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          flex: 1,
        }}
      >
        <div className="tabs" role="tablist" aria-label="Profil DUKJK">
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "renstra"}
            className={`tab-btn ${bagian === "renstra" ? "active" : ""}`}
            onClick={() => setBagian("renstra")}
          >
            Renstra DUKJK
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "tupoksi"}
            className={`tab-btn ${bagian === "tupoksi" ? "active" : ""}`}
            onClick={() => setBagian("tupoksi")}
          >
            Tupoksi DUKJK
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "struktur"}
            className={`tab-btn ${bagian === "struktur" ? "active" : ""}`}
            onClick={() => setBagian("struktur")}
          >
            Struktur Organisasi
          </button>
        </div>

        {bagian === "renstra" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                  Rencana Strategis Suburusan Jasa Konstruksi
                </h2>
                {dokumenFile && (
                  <a
                    href={`/api/files/${dokumenFile.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    <FileDown size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Unduh Dokumen Profil</span>
                  </a>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "14px", lineHeight: 1.65 }}>
                {renstraTeks.split(/\n+/).map((line, idx) => (
                  <p key={idx} style={{ margin: 0 }}>{line}</p>
                ))}
              </div>

              <PublicBannerViewer
                title="Infografis Renstra DUKJK"
                customFile={renstraFile}
                fallbackSrc="/images/referensi/renstra-dukjk.png"
                fallbackAlt="Infografis Rencana Strategis DUKJK"
              />
            </section>

            {profil && (
              <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 600 }}>
                  Identitas Perangkat Daerah ({profil.tahun})
                </h3>
                <div className="grid-2" style={{ gap: "12px", fontSize: "13.5px" }}>
                  <div>
                    <div style={{ color: "var(--ink-muted)", fontSize: "12px" }}>Tipe / Kategori OPD</div>
                    <div style={{ fontWeight: 500 }}>{profil.tipe_opd} · {profil.kategori}</div>
                  </div>
                  <div>
                    <div style={{ color: "var(--ink-muted)", fontSize: "12px" }}>Level Suburusan</div>
                    <div style={{ fontWeight: 500 }}>{profil.level_suburusan}</div>
                  </div>
                  <div>
                    <div style={{ color: "var(--ink-muted)", fontSize: "12px" }}>Bidang Pengampu</div>
                    <div style={{ fontWeight: 500 }}>{profil.bidang}</div>
                  </div>
                  <div>
                    <div style={{ color: "var(--ink-muted)", fontSize: "12px" }}>Seksi Terkait</div>
                    <div style={{ fontWeight: 500 }}>{profil.seksi}</div>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        {bagian === "tupoksi" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                Tugas Pokok dan Fungsi Bidang Jasa Konstruksi
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "14px", lineHeight: 1.65 }}>
                {tupoksiTeks.split(/\n+/).map((line, idx) => (
                  <p key={idx} style={{ margin: 0 }}>{line}</p>
                ))}
              </div>

              <PublicBannerViewer
                title="Infografis Tupoksi DUKJK"
                customFile={tupoksiFile}
                fallbackSrc="/images/referensi/tupoksi-dukjk.png"
                fallbackAlt="Infografis Tugas dan Fungsi DUKJK"
              />
            </section>

            {profil && (
              <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 600 }}>Kontak Resmi</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", fontSize: "13.5px", color: "var(--ink-muted)" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <MapPin size={14} strokeWidth={1.75} aria-hidden="true" />
                    {profil.alamat}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <Phone size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span className="mono">{profil.telepon}</span>
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <Mail size={14} strokeWidth={1.75} aria-hidden="true" />
                    {profil.email}
                  </span>
                  {websiteHref && (
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--accent)" }}
                    >
                      <Globe size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span>Website OPD</span>
                    </a>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {bagian === "struktur" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {profil && (
              <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
                <StatCard label="PNS" value={profil.jumlah_pns} />
                <StatCard label="Pejabat Manajerial" value={profil.pejabat_manajerial} />
                <StatCard label="Pejabat Fungsional" value={profil.pejabat_fungsional} />
                <StatCard label="P3K / Non-ASN" value={profil.jumlah_p3k + profil.jumlah_non_asn} />
              </div>
            )}

            <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                Bagan Struktur Organisasi
              </h2>

              <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.65, color: "var(--ink-secondary)", whiteSpace: "pre-wrap" }}>
                {strukturTeks}
              </p>

              <PublicBannerViewer
                title={`Bagan Struktur Organisasi ${profil?.bidang ?? "DUKJK"}`}
                customFile={strukturFile}
                fallbackSrc="/images/referensi/struktur-organisasi.png"
                fallbackAlt={`Struktur organisasi ${profil?.bidang ?? "DUKJK"}`}
                downloadLabel="Unduh Bagan Struktur"
              />
            </section>
          </div>
        )}
      </main>
      <PublicFooter profil={profil} />
    </div>
  );
}
