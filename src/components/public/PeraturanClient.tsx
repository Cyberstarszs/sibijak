"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPageBanner } from "@/components/PublicPageBanner";
import { AppSelect } from "@/components/AppSelect";
import { CompactCell } from "@/components/TableDetail";
import { EmptyState } from "@/components/ui";
import { apiFetch, safeExternalHref } from "@/lib/api-client";
import type { PublicPeraturanRow } from "@/lib/public-data";

export function PeraturanClient({
  initialItems,
  initialKategori,
}: {
  initialItems: PublicPeraturanRow[];
  initialKategori: Array<{ kode: string; nama: string }>;
}) {
  const [items, setItems] = useState<PublicPeraturanRow[]>(initialItems);
  const [kats, setKats] = useState<Array<{ kode: string; nama: string }>>(initialKategori);
  const [kategori, setKategori] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (initialItems.length === 0) {
      apiFetch<{ items: PublicPeraturanRow[] }>("/api/peraturan")
        .then((res) => setItems(res.items))
        .catch(() => undefined);
    }
    if (initialKategori.length === 0) {
      apiFetch<{ kategori_peraturan?: Array<{ kode: string; nama: string }> }>("/api/referensi")
        .then((res) => {
          if (res.kategori_peraturan?.length) setKats(res.kategori_peraturan);
        })
        .catch(() => undefined);
    }
  }, [initialItems.length, initialKategori.length]);

  const filtered = items.filter((p) => {
    if (kategori && p.kategori !== kategori) return false;
    if (
      search &&
      !p.judul.toLowerCase().includes(search.toLowerCase()) &&
      !p.nomor.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>
      <PublicHeader />
      <PublicPageBanner
        title="Peraturan Jasa Konstruksi"
        subtitle="Kumpulan peraturan nasional dan daerah sebagai acuan pelaksanaan serta pengawasan pekerjaan konstruksi."
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Peraturan" },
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
        <div className="filter-toolbar">
          <div className="filter-toolbar-controls">
            <input
              type="search"
              autoComplete="off"
              spellCheck={false}
              className="input"
              aria-label="Cari nomor atau judul peraturan"
              style={{ maxWidth: "320px" }}
              placeholder="Cari nomor atau judul…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <AppSelect
              compact
              aria-label="Filter kategori peraturan"
              style={{ width: "220px" }}
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
            >
              <option value="">Semua kategori</option>
              {kats.length > 0 ? (
                kats.map((k) => (
                  <option key={k.kode} value={k.kode}>{k.nama}</option>
                ))
              ) : (
                <>
                  <option value="UU">Undang-Undang</option>
                  <option value="PP">Peraturan Pemerintah</option>
                  <option value="PERPRES">Peraturan Presiden</option>
                  <option value="PERMEN">Peraturan Menteri</option>
                  <option value="PERDA">Peraturan Daerah</option>
                  <option value="PERBUP">Peraturan Bupati</option>
                  <option value="SE">Surat Edaran</option>
                </>
              )}
            </AppSelect>
          </div>
        </div>

        <div className="table-wrap">
          {filtered.length === 0 ? (
            <EmptyState text="Belum ada peraturan yang dipublikasikan." />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Kategori</th>
                  <th>Nomor &amp; Tahun</th>
                  <th>Judul Peraturan</th>
                  <th>Dokumen</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="pub-reg-tag">{p.kategori}</span>
                    </td>
                    <td className="tabular">
                      No. {p.nomor} / {p.tahun}
                    </td>
                    <td><CompactCell text={p.judul} maxWidth="360px" title="Judul Peraturan" /></td>
                    <td>
                      <div className="table-actions">
                        {p.file_id && (
                          <a
                            href={`/api/files/${p.file_id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-primary btn-sm"
                          >
                            Unduh PDF
                          </a>
                        )}
                        {safeExternalHref(p.tautan_eksternal) && (
                          <a
                            href={safeExternalHref(p.tautan_eksternal)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                          >
                            <ExternalLink size={14} strokeWidth={1.5} />
                            <span>Buka tautan</span>
                          </a>
                        )}
                        {!p.file_id && !safeExternalHref(p.tautan_eksternal) && (
                          <span style={{ color: "var(--ink-muted)", fontSize: "13px" }}>
                            Arsip Dinas
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
