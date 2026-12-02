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

interface Peraturan {
  id: string;
  kategori: string;
  judul: string;
  nomor: string;
  tahun: number;
  tautan_eksternal: string | null;
  file_id: string | null;
}

export default function PeraturanPublikPage() {
  const [items, setItems] = useState<Peraturan[]>([]);
  const [kats, setKats] = useState<Array<{ kode: string; nama: string }>>([]);
  const [kategori, setKategori] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    apiFetch<{ items: Peraturan[] }>("/api/peraturan")
      .then((res) => setItems(res.items))
      .catch(() => undefined);
    apiFetch<{ kategori_peraturan?: Array<{ kode: string; nama: string }> }>("/api/referensi")
      .then((res) => {
        if (res.kategori_peraturan?.length) setKats(res.kategori_peraturan);
      })
      .catch(() => undefined);
  }, []);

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
      <PublicHeader />
      <PublicPageBanner
        title="Peraturan Jasa Konstruksi"
        subtitle="Kumpulan regulasi nasional dan daerah yang menjadi pedoman penyelenggaraan serta pengawasan jasa konstruksi."
      />
      <main
        style={{
          maxWidth: "1100px",
          width: "100%",
          margin: "0 auto",
          padding: "32px 24px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          flex: 1,
        }}
      >
        <div className="filter-toolbar">
          <div className="filter-toolbar-controls">
            <input
              type="text"
              className="input"
              aria-label="Cari nomor atau judul peraturan"
              style={{ maxWidth: "320px" }}
              placeholder="Cari nomor atau judul..."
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
            <EmptyState text="Belum ada peraturan." />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Kategori</th>
                  <th>Nomor & Tahun</th>
                  <th>Judul Peraturan</th>
                  <th>Dokumen</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="mono">{p.kategori}</span>
                    </td>
                    <td className="mono">
                      No. {p.nomor} / {p.tahun}
                    </td>
                    <td><CompactCell text={p.judul} maxWidth="320px" title="Judul Peraturan" /></td>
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
