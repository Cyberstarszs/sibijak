"use client";

import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { apiFetch } from "@/lib/api-client";
import { swalError } from "@/lib/swal";

export interface SumberDanaItem {
  id: string;
  kode?: string;
  nama: string;
}

interface SumberDanaFieldProps {
  id?: string;
  value: string;
  onChange: (nextId: string) => void;
  items: SumberDanaItem[];
  onCreated: (created: { id: string; kode: string; nama: string }) => void;
  required?: boolean;
  placeholder?: string;
}

function deriveKode(nama: string): string {
  const cleaned = nama
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 40) || `SD_${Date.now().toString().slice(-6)}`;
}

export function SumberDanaField({
  id,
  value,
  onChange,
  items,
  onCreated,
  required = false,
  placeholder = "Pilih",
}: SumberDanaFieldProps) {
  const [adding, setAdding] = useState(false);
  const [nama, setNama] = useState("");
  const [kode, setKode] = useState("");
  const [kewenangan, setKewenangan] = useState(true);
  const [busy, setBusy] = useState(false);

  async function saveNew() {
    const cleanNama = nama.trim();
    if (cleanNama.length < 2 || busy) {
      await swalError("Nama sumber dana minimal 2 karakter");
      return;
    }
    const finalKode = kode.trim().toUpperCase() || deriveKode(cleanNama);
    setBusy(true);
    try {
      const created = await apiFetch<{ id: string; kode: string; nama: string }>(
        "/api/admin/master",
        {
          method: "POST",
          body: {
            type: "UPSERT_SUMBER_DANA",
            kode: finalKode,
            nama: cleanNama,
            dalam_kewenangan_kabupaten: kewenangan,
            aktif: true,
          },
        }
      );
      onCreated(created);
      onChange(created.id);
      setNama("");
      setKode("");
      setKewenangan(true);
      setAdding(false);
    } catch (err) {
      await swalError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <AppSelect
            id={id}
            required={required}
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">{placeholder}</option>
            {items.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nama}
              </option>
            ))}
          </AppSelect>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          title={adding ? "Tutup" : "Tambah Sumber Dana"}
          aria-label="Tambah Sumber Dana"
          onClick={() => setAdding((v) => !v)}
          style={{
            width: "42px",
            minWidth: "42px",
            height: "42px",
            minHeight: "42px",
            padding: 0,
            borderRadius: "10px",
            flexShrink: 0,
          }}
        >
          {adding ? <X size={16} /> : <Plus size={16} />}
        </button>
      </div>

      {adding && (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: "10px",
            border: "1px solid var(--border)",
            background: "var(--surface-subtle)",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <div className="grid-2" style={{ gap: "8px" }}>
            <input
              type="text"
              className="input"
              placeholder="Nama"
              aria-label="Nama sumber dana baru"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
            />
            <input
              type="text"
              className="input mono"
              placeholder="Kode"
              aria-label="Kode sumber dana baru"
              value={kode}
              onChange={(e) => setKode(e.target.value.toUpperCase())}
            />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12.5px",
                color: "var(--ink-secondary)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={kewenangan}
                onChange={(e) => setKewenangan(e.target.checked)}
              />
              <span>Kewenangan Kabupaten</span>
            </label>
            <div style={{ display: "flex", gap: "6px" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAdding(false)}
                disabled={busy}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={saveNew}
                disabled={busy}
              >
                {busy ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
