"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { AlertBanner } from "@/components/ui";

export interface SimakTableColumn {
  kunci: string;
  label: string;
  tipe?: "TEXT" | "NUMBER" | "DATE" | "SELECT";
  wajib?: boolean;
  opsi?: string[];
}

export interface SimakFieldDef {
  id: string;
  kunci: string;
  label: string;
  tipe: "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "SELECT" | "TEXTAREA" | "TABLE";
  wajib: boolean;
  opsi?: unknown;
}

function getTableColumns(opsi: unknown): SimakTableColumn[] {
  if (opsi && typeof opsi === "object" && Array.isArray((opsi as { columns?: unknown }).columns)) {
    return (opsi as { columns: SimakTableColumn[] }).columns;
  }
  return [];
}

export function validateRequiredSimakFields(
  fields: SimakFieldDef[],
  jawaban: Record<string, unknown>
): string | null {
  for (const f of fields) {
    if (f.tipe === "TABLE") {
      const rows = Array.isArray(jawaban[f.kunci]) ? (jawaban[f.kunci] as Array<Record<string, unknown>>) : [];
      if (f.wajib && rows.length === 0) {
        return `Tabel "${f.label}" minimal harus memiliki 1 baris.`;
      }
      const cols = getTableColumns(f.opsi);
      for (let i = 0; i < rows.length; i++) {
        for (const col of cols) {
          if (!col.wajib) continue;
          const v = rows[i]?.[col.kunci];
          if (v === undefined || v === null || String(v).trim().length === 0) {
            return `Kolom "${col.label}" pada baris ${i + 1} (${f.label}) belum diisi.`;
          }
        }
      }
      continue;
    }
    if (!f.wajib) continue;
    const val = jawaban[f.kunci];
    const ok =
      f.tipe === "BOOLEAN"
        ? typeof val === "boolean"
        : val !== undefined && val !== null && String(val).trim().length > 0;
    if (!ok) {
      return `Kolom wajib "${f.label}" belum diisi.`;
    }
  }
  return null;
}

function normalizeOptions(opsi: unknown): Array<{ value: string; label: string }> {
  const raw = Array.isArray(opsi)
    ? opsi
    : opsi && typeof opsi === "object" && Array.isArray((opsi as { options?: unknown }).options)
      ? (opsi as { options: unknown[] }).options
      : [];
  return raw
    .map((item) => {
      if (typeof item === "string" || typeof item === "number") {
        const s = String(item);
        return { value: s, label: s };
      }
      if (item && typeof item === "object") {
        const obj = item as { value?: unknown; label?: unknown };
        const v = String(obj.value ?? obj.label ?? "");
        const l = String(obj.label ?? obj.value ?? "");
        if (v) return { value: v, label: l };
      }
      return null;
    })
    .filter((x): x is { value: string; label: string } => x !== null);
}

/**
 * Shared dynamic renderer for `simak_field` definitions across Portal and Admin luring input.
 */
export function SimakDynamicFields({
  fields,
  value,
  onChange,
  idPrefix = "sf",
}: {
  fields: SimakFieldDef[];
  value: Record<string, unknown>;
  onChange: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
  idPrefix?: string;
}) {
  if (!fields.length) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <AlertBanner
          tone="info"
          message="Definisi kolom Daftar Simak belum tersedia untuk kode ini. Anda tetap dapat mengisi catatan pengawasan umum."
        />
        <div>
          <label className="label" htmlFor={`${idPrefix}-catatan`}>
            Catatan Pengawasan
          </label>
          <textarea
            id={`${idPrefix}-catatan`}
            className="textarea"
            value={String(value.catatan_umum ?? value.catatan_luring ?? "")}
            onChange={(e) => onChange((prev) => ({ ...prev, catatan_umum: e.target.value }))}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid-2">
      {fields.map((f) => {
        const inputId = `${idPrefix}-${f.kunci}`;
        const cur = value[f.kunci];

        if (f.tipe === "BOOLEAN") {
          return (
            <div key={f.id}>
              <label className="label" htmlFor={inputId}>
                {f.label} {f.wajib ? "*" : ""}
              </label>
              <AppSelect
                id={inputId}
                value={cur === true ? "true" : cur === false ? "false" : ""}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange((prev) => {
                    const next = { ...prev };
                    if (val === "") delete next[f.kunci];
                    else next[f.kunci] = val === "true";
                    return next;
                  });
                }}
              >
                <option value="">Pilih</option>
                <option value="true">Ya / Ada / Sah</option>
                <option value="false">Tidak</option>
              </AppSelect>
            </div>
          );
        }

        if (f.tipe === "SELECT") {
          const opts = normalizeOptions(f.opsi);
          return (
            <div key={f.id}>
              <label className="label" htmlFor={inputId}>
                {f.label} {f.wajib ? "*" : ""}
              </label>
              <AppSelect
                id={inputId}
                value={String(cur ?? "")}
                onChange={(e) => onChange((prev) => ({ ...prev, [f.kunci]: e.target.value }))}
              >
                <option value="">Pilih</option>
                {opts.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </AppSelect>
            </div>
          );
        }

        if (f.tipe === "TABLE") {
          const cols = getTableColumns(f.opsi);
          const rows = Array.isArray(cur) ? (cur as Array<Record<string, unknown>>) : [];
          return (
            <div
              key={f.id}
              className="card card-pad"
              style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: "10px", background: "var(--bg-subtle, #f8fafc)" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <strong style={{ fontSize: "14px", color: "var(--ink)" }}>
                  {f.label} {f.wajib ? "*" : ""}
                </strong>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    onChange((prev) => {
                      const existing = Array.isArray(prev[f.kunci]) ? [...(prev[f.kunci] as Array<Record<string, unknown>>)] : [];
                      existing.push({});
                      return { ...prev, [f.kunci]: existing };
                    })
                  }
                >
                  <Plus size={14} strokeWidth={1.75} />
                  <span>Tambah Baris</span>
                </button>
              </div>
              <div className="table-wrap" style={{ overflowX: "auto" }}>
                <table className="table" style={{ minWidth: `${Math.max(640, cols.length * 165)}px` }}>
                  <thead>
                    <tr>
                      <th style={{ width: "44px" }}>No</th>
                      {cols.map((col) => (
                        <th key={col.kunci}>
                          {col.label} {col.wajib ? "*" : ""}
                        </th>
                      ))}
                      <th style={{ width: "64px" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={cols.length + 2} style={{ textAlign: "center", color: "var(--ink-muted)", fontSize: "12.5px", padding: "14px" }}>
                          Belum ada baris detail. Klik &ldquo;+ Tambah Baris&rdquo; untuk menambahkan.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="mono">{idx + 1}</td>
                          {cols.map((col) => {
                            const cellVal = String(row[col.kunci] ?? "");
                            return (
                              <td key={col.kunci}>
                                {col.tipe === "SELECT" ? (
                                  <AppSelect
                                    compact
                                    value={cellVal}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      onChange((prev) => {
                                        const arr = Array.isArray(prev[f.kunci]) ? [...(prev[f.kunci] as Array<Record<string, unknown>>)] : [];
                                        arr[idx] = { ...(arr[idx] ?? {}), [col.kunci]: val };
                                        return { ...prev, [f.kunci]: arr };
                                      });
                                    }}
                                  >
                                    <option value="">-- Pilih --</option>
                                    {(col.opsi ?? []).map((o) => (
                                      <option key={o} value={o}>{o}</option>
                                    ))}
                                  </AppSelect>
                                ) : (
                                  <input
                                    type={col.tipe === "NUMBER" ? "number" : col.tipe === "DATE" ? "date" : "text"}
                                    className="input input-compact"
                                    placeholder={col.label}
                                    value={cellVal}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      onChange((prev) => {
                                        const arr = Array.isArray(prev[f.kunci]) ? [...(prev[f.kunci] as Array<Record<string, unknown>>)] : [];
                                        arr[idx] = { ...(arr[idx] ?? {}), [col.kunci]: val };
                                        return { ...prev, [f.kunci]: arr };
                                      });
                                    }}
                                  />
                                )}
                              </td>
                            );
                          })}
                          <td>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              aria-label={`Hapus baris ${idx + 1}`}
                              onClick={() =>
                                onChange((prev) => {
                                  const arr = Array.isArray(prev[f.kunci]) ? [...(prev[f.kunci] as Array<Record<string, unknown>>)] : [];
                                  arr.splice(idx, 1);
                                  return { ...prev, [f.kunci]: arr };
                                })
                              }
                            >
                              <Trash2 size={13} strokeWidth={1.75} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        if (f.tipe === "TEXTAREA") {
          return (
            <div key={f.id}>
              <label className="label" htmlFor={inputId}>
                {f.label} {f.wajib ? "*" : ""}
              </label>
              <textarea
                id={inputId}
                className="textarea"
                value={String(cur ?? "")}
                onChange={(e) => onChange((prev) => ({ ...prev, [f.kunci]: e.target.value }))}
              />
            </div>
          );
        }

        return (
          <div key={f.id}>
            <label className="label" htmlFor={inputId}>
              {f.label} {f.wajib ? "*" : ""}
            </label>
            <input
              id={inputId}
              type={f.tipe === "NUMBER" ? "number" : f.tipe === "DATE" ? "date" : "text"}
              className="input"
              value={String(cur ?? "")}
              onChange={(e) => onChange((prev) => ({ ...prev, [f.kunci]: e.target.value }))}
            />
          </div>
        );
      })}
    </div>
  );
}
