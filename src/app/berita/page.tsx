"use client";

import React, { useEffect, useState } from "react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { EmptyState } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";

interface Berita {
  id: string;
  judul: string;
  isi: string;
  dilihat: number;
  tgl_publish: string | null;
  file_id?: string | null;
  file_nama?: string | null;
  file_mime?: string | null;
}

export default function BeritaPublikPage() {
  const [items, setItems] = useState<Berita[]>([]);
  const [selected, setSelected] = useState<Berita | null>(null);

  useEffect(() => {
    apiFetch<{ items: Berita[] }>("/api/berita")
      .then((res) => setItems(res.items))
      .catch(() => undefined);

    const idParam =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("id")
        : null;
    if (idParam) {
      apiFetch<Berita>(`/api/berita/${encodeURIComponent(idParam)}`)
        .then((detail) => setSelected(detail))
        .catch(() => undefined);
    }
  }, []);

  async function openDetail(id: string) {
    try {
      const detail = await apiFetch<Berita>(`/api/berita/${id}`);
      setSelected(detail);
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `/berita?id=${encodeURIComponent(id)}`);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      // ignore
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Berita & Informasi Terbaru"
        subtitle="Kabar terkini mengenai pembinaan, pengawasan, pelatihan, dan kegiatan sektor jasa konstruksi Kabupaten Pamekasan."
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
        {selected && (
          <article className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 600 }}>{selected.judul}</h2>
                <div className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "4px" }}>
                  Terbit: {selected.tgl_publish ? selected.tgl_publish.slice(0, 10) : "-"} · Dilihat {selected.dilihat} kali
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSelected(null);
                  if (typeof window !== "undefined") {
                    window.history.replaceState(null, "", "/berita");
                  }
                }}
              >
                Tutup
              </button>
            </div>
            <div style={{ whiteSpace: "pre-wrap", color: "var(--ink-secondary)", fontSize: "15px" }}>
              {selected.isi}
            </div>
            {selected.file_id && (
              <div style={{ marginTop: "8px", paddingTop: "12px", borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: "10px" }}>
                {selected.file_mime?.startsWith("image/") ? (
                  <img
                    src={`/api/files/${selected.file_id}`}
                    alt={selected.file_nama || selected.judul}
                    style={{ maxWidth: "100%", maxHeight: "420px", objectFit: "contain", borderRadius: "var(--radius-control)", border: "1px solid var(--border)", alignSelf: "flex-start" }}
                  />
                ) : null}
                <div>
                  <a
                    href={`/api/files/${selected.file_id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    Unduh / Lihat Lampiran ({selected.file_nama || "Berkas"})
                  </a>
                </div>
              </div>
            )}
          </article>
        )}

        <div className="card">
          {items.length === 0 ? (
            <EmptyState text="Belum ada berita." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: "16px 20px",
                    borderBottom: "1px solid var(--border)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "16px",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "15px" }}>{item.judul}</div>
                    <div className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                      {item.tgl_publish ? item.tgl_publish.slice(0, 10) : "-"} · {item.dilihat} dilihat
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openDetail(item.id)}
                  >
                    Baca
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
