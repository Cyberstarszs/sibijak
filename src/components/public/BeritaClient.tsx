"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { EmptyState } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";
import { swalError } from "@/lib/swal";
import type { PublicBeritaRow } from "@/lib/public-data";

export function BeritaClient({
  initialItems,
  initialSelected,
}: {
  initialItems: PublicBeritaRow[];
  initialSelected: PublicBeritaRow | null;
}) {
  const [items, setItems] = useState<PublicBeritaRow[]>(initialItems);
  const [selected, setSelected] = useState<PublicBeritaRow | null>(initialSelected);

  useEffect(() => {
    setSelected(initialSelected);
  }, [initialSelected]);

  useEffect(() => {
    if (initialItems.length === 0) {
      apiFetch<{ items: PublicBeritaRow[] }>("/api/berita")
        .then((res) => setItems(res.items))
        .catch(() => undefined);
    }
  }, [initialItems.length]);

  async function openDetail(id: string) {
    try {
      const detail = await apiFetch<PublicBeritaRow>(`/api/berita/${id}`);
      setSelected(detail);
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `/berita?id=${encodeURIComponent(id)}`);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      await swalError((err as Error).message || "Gagal memuat detail berita.");
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Berita & Informasi Konstruksi"
        subtitle="Kabar kegiatan pembinaan, pengawasan, pelatihan, dan informasi resmi jasa konstruksi di Kabupaten Pamekasan."
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Berita" },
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
        {selected && (
          <article className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 600 }}>{selected.judul}</h2>
                <div className="tabular" style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "4px" }}>
                  Terbit: {selected.tgl_publish ? selected.tgl_publish.slice(0, 10) : "-"} · Dibaca {selected.dilihat} kali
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
            <div style={{ whiteSpace: "pre-wrap", color: "var(--ink-secondary)", fontSize: "15px", lineHeight: 1.7 }}>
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
                    Unduh Lampiran ({selected.file_nama || "Berkas"})
                  </a>
                </div>
              </div>
            )}
          </article>
        )}

        <div className="card">
          {items.length === 0 ? (
            <EmptyState text="Belum ada berita yang diterbitkan." />
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {items.map((item) => {
                const href = `/berita?id=${encodeURIComponent(item.id)}`;
                return (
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
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Link
                        href={href}
                        onClick={(e) => {
                          e.preventDefault();
                          void openDetail(item.id);
                        }}
                        style={{ fontWeight: 600, fontSize: "15px", color: "var(--ink)" }}
                      >
                        {item.judul}
                      </Link>
                      <div className="tabular" style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "4px" }}>
                        {item.tgl_publish ? item.tgl_publish.slice(0, 10) : "-"} · {item.dilihat} kali dibaca
                      </div>
                    </div>
                    <Link
                      href={href}
                      onClick={(e) => {
                        e.preventDefault();
                        void openDetail(item.id);
                      }}
                      className="btn btn-secondary btn-sm"
                    >
                      Baca selengkapnya
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
