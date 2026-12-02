"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { PublicBannerFileRef, PublicBannerViewer } from "@/components/PublicBannerViewer";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { apiFetch, useTabQueryState } from "@/lib/api-client";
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

export default function LayananPublikPage() {
  const [bagian, setBagian] = useTabQueryState(
    "sekilas",
    ["sekilas", "faq"] as const,
    "bagian"
  );
  const [dataPendukung, setDataPendukung] = useState<Record<string, unknown>>({});
  const [sekilasFile, setSekilasFile] = useState<PublicBannerFileRef | null>(null);
  const [faqFile, setFaqFile] = useState<PublicBannerFileRef | null>(null);

  useEffect(() => {
    apiFetch<{
      profil: {
        data_pendukung?: Record<string, unknown> | null;
        sekilas_file?: PublicBannerFileRef | null;
        faq_file?: PublicBannerFileRef | null;
      } | null;
    }>("/api/publik/sipjaki")
      .then((res) => {
        if (res.profil?.data_pendukung) setDataPendukung(res.profil.data_pendukung);
        setSekilasFile(res.profil?.sekilas_file ?? null);
        setFaqFile(res.profil?.faq_file ?? null);
      })
      .catch(() => undefined);
  }, []);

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
        title="Layanan & Informasi SIBIJAK"
        subtitle="Penjelasan umum penyelenggaraan sistem informasi jasa konstruksi serta pertanyaan yang sering diajukan."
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
        <div className="tabs" role="tablist" aria-label="Layanan SIBIJAK">
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "sekilas"}
            className={`tab-btn ${bagian === "sekilas" ? "active" : ""}`}
            onClick={() => setBagian("sekilas")}
          >
            Sekilas SIBIJAK
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "faq"}
            className={`tab-btn ${bagian === "faq" ? "active" : ""}`}
            onClick={() => setBagian("faq")}
          >
            FAQ
          </button>
        </div>

        {bagian === "sekilas" && (
          <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>Sekilas Layanan SIBIJAK</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "14px", lineHeight: 1.65 }}>
              {sekilasLines.map((p, idx) => (
                <p key={idx} style={{ margin: 0 }}>{p}</p>
              ))}
            </div>
            <PublicBannerViewer
              title="Infografis Sekilas Layanan SIBIJAK"
              customFile={sekilasFile}
              fallbackSrc="/images/referensi/sekilas-layanan.png"
              fallbackAlt="Infografis Sekilas Layanan SIBIJAK"
            />
            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", paddingTop: "8px", borderTop: "1px solid var(--border)" }}>
              <Link href="/registrasi-rekanan" className="btn btn-primary btn-sm">
                <span>Registrasi Rekanan</span>
                <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link href="/data-jakon?tab=paket" className="btn btn-secondary btn-sm">
                Lihat Data Jakon
              </Link>
            </div>
          </section>
        )}

        {bagian === "faq" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>
                Panduan Pertanyaan Umum (FAQ)
              </h2>
              <PublicBannerViewer
                title="Infografis Panduan FAQ"
                customFile={faqFile}
                fallbackSrc="/images/referensi/faq-layanan.png"
                fallbackAlt="Infografis Pertanyaan yang Sering Diajukan (FAQ)"
                downloadLabel="Unduh Panduan FAQ"
              />
            </section>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {faqs.map((item, idx) => (
                <section key={idx} className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 600 }}>{item.q}</h2>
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
      <PublicFooter />
    </div>
  );
}
