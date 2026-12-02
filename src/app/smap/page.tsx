"use client";

import React, { useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { PublicBannerFileRef, PublicBannerViewer } from "@/components/PublicBannerViewer";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { apiFetch, useTabQueryState } from "@/lib/api-client";
import {
  DEFAULT_SMAP_ANTISUAP_TEXT,
  DEFAULT_SMAP_ETIK_TEXT,
  DEFAULT_SMAP_INTEGRITAS_TEXT,
} from "@/lib/public-defaults";

interface PublicProfilSmap {
  data_pendukung?: Record<string, unknown> | null;
  smap_etik_file?: PublicBannerFileRef | null;
  smap_integritas_file?: PublicBannerFileRef | null;
  smap_antisuap_file?: PublicBannerFileRef | null;
}

const SMAP_CONFIG = {
  "kode-etik": {
    title: "Banner Kode Etik dan Kode Perilaku",
    textKey: "smap_etik_teks",
    defaultText: DEFAULT_SMAP_ETIK_TEXT,
    fallbackImage: "/images/referensi/smap-kode-etik.jpg",
  },
  integritas: {
    title: "Banner Integritas",
    textKey: "smap_integritas_teks",
    defaultText: DEFAULT_SMAP_INTEGRITAS_TEXT,
    fallbackImage: "/images/referensi/smap-integritas.jpg",
  },
  "anti-suap": {
    title: "Banner Anti Suap",
    textKey: "smap_antisuap_teks",
    defaultText: DEFAULT_SMAP_ANTISUAP_TEXT,
    fallbackImage: "/images/referensi/smap-anti-suap.jpg",
  },
} as const;

export default function SmapPublikPage() {
  const [bagian, setBagian] = useTabQueryState(
    "kode-etik",
    ["kode-etik", "integritas", "anti-suap"] as const,
    "bagian"
  );
  const [profil, setProfil] = useState<PublicProfilSmap | null>(null);

  useEffect(() => {
    apiFetch<{ profil: PublicProfilSmap | null }>("/api/publik/sipjaki")
      .then((res) => setProfil(res.profil))
      .catch(() => undefined);
  }, []);

  const dp = (profil?.data_pendukung ?? {}) as Record<string, unknown>;
  const cfg = SMAP_CONFIG[bagian];
  const fileMap: Record<typeof bagian, PublicBannerFileRef | null> = {
    "kode-etik": profil?.smap_etik_file ?? null,
    integritas: profil?.smap_integritas_file ?? null,
    "anti-suap": profil?.smap_antisuap_file ?? null,
  };
  const activeFile = fileMap[bagian];
  const customText =
    typeof dp[cfg.textKey] === "string" && (dp[cfg.textKey] as string).trim()
      ? (dp[cfg.textKey] as string).trim()
      : cfg.defaultText;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Sistem Manajemen Anti Penyuapan (SMAP)"
        subtitle="Komitmen kode etik, pakta integritas, dan kebijakan anti penyuapan pada penyelenggaraan layanan jasa konstruksi."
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
        <div className="tabs" role="tablist" aria-label="Sistem Manajemen Anti Penyuapan">
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "kode-etik"}
            className={`tab-btn ${bagian === "kode-etik" ? "active" : ""}`}
            onClick={() => setBagian("kode-etik")}
          >
            Kode Etik dan Kode Perilaku
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "integritas"}
            className={`tab-btn ${bagian === "integritas" ? "active" : ""}`}
            onClick={() => setBagian("integritas")}
          >
            Integritas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bagian === "anti-suap"}
            className={`tab-btn ${bagian === "anti-suap" ? "active" : ""}`}
            onClick={() => setBagian("anti-suap")}
          >
            Anti Suap
          </button>
        </div>

        <section className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>{cfg.title}</h2>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "14px", lineHeight: 1.65 }}>
            {customText.split(/\n+/).map((p, idx) => (
              <p key={idx} style={{ margin: 0 }}>{p}</p>
            ))}
          </div>

          <PublicBannerViewer
            title={cfg.title}
            customFile={activeFile}
            fallbackSrc={cfg.fallbackImage}
            fallbackAlt={cfg.title}
          />
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
