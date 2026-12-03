"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { PublicBannerFileRef, PublicBannerViewer } from "@/components/PublicBannerViewer";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { apiFetch, useTabQueryState } from "@/lib/api-client";
import type { PublicProfilOpd } from "@/lib/public-data";
import { DEFAULT_FAQ_TEXT, DEFAULT_SEKILAS_TEXT } from "@/lib/public-defaults";

interface FaqItem {
  q: string;
  a: string;
}

function parseFaqText(raw: string): FaqItem[] {
  const blocks = raw
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);
  const parsed: FaqItem[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length >= 2) {
      const q = lines[0].replace(/^T:\s*/i, "");
      const a = lines.slice(1).join(" ").replace(/^J:\s*/i, "");
      parsed.push({ q, a });
    } else if (lines[0]) {
      parsed.push({ q: lines[0].replace(/^T:\s*/i, ""), a: "" });
    }
  }
  return parsed;
}

export function LayananClient({
  initialProfil,
}: {
  initialProfil: PublicProfilOpd | null;
}) {
  const [bagian, setBagian] = useTabQueryState(
    "sekilas",
    ["sekilas", "faq"] as const,
    "bagian"
  );
  const [profil, setProfil] = useState<PublicProfilOpd | null>(initialProfil);

  useEffect(() => {
    if (initialProfil) return;
    apiFetch<{ profil: PublicProfilOpd | null }>("/api/publik/sipjaki")
      .then((res) => setProfil(res.profil))
      .catch(() => undefined);
  }, [initialProfil]);

  const dataPendukung = (profil?.data_pendukung ?? {}) as Record<string, unknown>;
  const sekilasFile: PublicBannerFileRef | null = profil?.sekilas_file ?? null;
  const faqFile: PublicBannerFileRef | null = profil?.faq_file ?? null;

  const sekilasLines = (
    typeof dataPendukung.sekilas_teks === "string" && dataPendukung.sekilas_teks.trim()
      ? dataPendukung.sekilas_teks.trim()
      : DEFAULT_SEKILAS_TEXT
  ).split(/\n+/);

  const faqs = parseFaqText(
    typeof dataPendukung.faq_teks === "string" && dataPendukung.faq_teks.trim()
      ? dataPendukung.faq_teks
      : DEFAULT_FAQ_TEXT
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Layanan & Tanya Jawab"
        subtitle="Gambaran layanan pembinaan jasa konstruksi Kabupaten Pamekasan serta jawaban atas pertanyaan yang sering diajukan."
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Layanan" },
        ]}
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
        <div className="tabs" role="tablist" aria-label="Pilihan informasi layanan">
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "sekilas"}
            className={`tab-btn ${bagian === "sekilas" ? "active" : ""}`}
            onClick={() => setBagian("sekilas")}
          >
            Tentang SIBIJAK
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "faq"}
            className={`tab-btn ${bagian === "faq" ? "active" : ""}`}
            onClick={() => setBagian("faq")}
          >
            Tanya Jawab
          </button>
        </div>

        {bagian === "sekilas" && (
          <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>Mengenal Layanan SIBIJAK</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "14px", lineHeight: 1.65 }}>
              {sekilasLines.map((p, idx) => (
                <p key={idx} style={{ margin: 0 }}>{p}</p>
              ))}
            </div>
            <PublicBannerViewer
              title="Infografis Alur Layanan SIBIJAK"
              customFile={sekilasFile}
              fallbackSrc="/images/referensi/sekilas-layanan.png"
              fallbackAlt="Infografis alur layanan informasi jasa konstruksi Kabupaten Pamekasan"
            />
            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
              <Link href="/registrasi-rekanan" className="btn btn-primary btn-sm">
                <span>Daftar Sebagai Rekanan</span>
                <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link href="/data-jakon?tab=paket" className="btn btn-secondary btn-sm">
                Lihat Data Konstruksi
              </Link>
            </div>
          </section>
        )}

        {bagian === "faq" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                Pertanyaan yang Sering Diajukan
              </h2>
              <PublicBannerViewer
                title="Infografis Panduan Layanan"
                customFile={faqFile}
                fallbackSrc="/images/referensi/faq-layanan.png"
                fallbackAlt="Infografis pertanyaan yang sering diajukan seputar layanan jasa konstruksi"
                downloadLabel="Unduh Panduan"
              />
            </section>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {faqs.map((item, idx) => (
                <section key={idx} className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>{item.q}</h3>
                  {item.a && (
                    <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.6, color: "var(--ink-muted)" }}>
                      {item.a}
                    </p>
                  )}
                </section>
              ))}
            </div>
          </div>
        )}
      </main>
      <PublicFooter profil={profil} />
    </div>
  );
}
