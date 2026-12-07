"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import { CurrencyInput } from "@/components/CurrencyInput";
import { AlertBanner } from "@/components/ui";
import { uploadFile } from "@/lib/api-client";
import { swalError } from "@/lib/swal";

export interface SimakTableColumn {
  kunci: string;
  label: string;
  tipe?: "TEXT" | "NUMBER" | "DATE" | "SELECT" | "FILE_OR_LINK";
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
          const v = rows[i]?.[col.kunci];
          if (col.tipe === "FILE_OR_LINK") {
            const fileId = v && typeof v === "object" ? String((v as { file_id?: unknown }).file_id ?? "").trim() : "";
            const link =
              v && typeof v === "object"
                ? String((v as { tautan?: unknown }).tautan ?? "").trim()
                : typeof v === "string"
                  ? v.trim()
                  : "";
            if (link && !/^https?:\/\//i.test(link)) {
              return `Tautan pada baris ${i + 1} (${col.label}) harus diawali http:// atau https://.`;
            }
            if (col.wajib && !fileId && !link) {
              return `Kolom "${col.label}" pada baris ${i + 1} (${f.label}) belum diisi.`;
            }
            continue;
          }
          if (!col.wajib) continue;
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
  const [uploadingCell, setUploadingCell] = useState<string | null>(null);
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

  const scalarFields = fields.filter((f) => f.tipe !== "TABLE");
  const tableFields = fields.filter((f) => f.tipe === "TABLE");

  function reqMark(wajib: boolean) {
    return wajib ? <span style={{ color: "var(--err-fg, #dc2626)", marginLeft: "3px" }}>*</span> : null;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px", minWidth: 0, width: "100%" }}>
      {scalarFields.length > 0 && (
        <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: 0, width: "100%" }}>
          <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: "8px" }}>
            <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--ink)" }}>
              1. Data Utama &amp; Pemenuhan Persyaratan
            </div>
            <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "2px" }}>
              Lengkapi seluruh kolom bertanda (*) sesuai hasil pengawasan
            </div>
          </div>
          <div className="grid-2">
            {scalarFields.map((f) => {
              const inputId = `${idPrefix}-${f.kunci}`;
              const cur = value[f.kunci];

              if (f.tipe === "BOOLEAN") {
                return (
                  <div key={f.id}>
                    <label className="label" htmlFor={inputId}>
                      {f.label}{reqMark(f.wajib)}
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
                      {f.label}{reqMark(f.wajib)}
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

              if (f.tipe === "TEXTAREA") {
                return (
                  <div key={f.id} style={{ gridColumn: "1 / -1" }}>
                    <label className="label" htmlFor={inputId}>
                      {f.label}{reqMark(f.wajib)}
                    </label>
                    <textarea
                      id={inputId}
                      className="textarea"
                      rows={2}
                      placeholder="Isi"
                      value={String(cur ?? "")}
                      onChange={(e) => onChange((prev) => ({ ...prev, [f.kunci]: e.target.value }))}
                    />
                  </div>
                );
              }

              if (f.kunci === "nilai_proyek") {
                return (
                  <div key={f.id}>
                    <label className="label" htmlFor={inputId}>
                      {f.label}{reqMark(f.wajib)}
                    </label>
                    <CurrencyInput
                      id={inputId}
                      placeholder="0"
                      value={String(cur ?? "")}
                      onValueChange={(d) => onChange((prev) => ({ ...prev, [f.kunci]: d }))}
                    />
                  </div>
                );
              }

              return (
                <div key={f.id}>
                  <label className="label" htmlFor={inputId}>
                    {f.label}{reqMark(f.wajib)}
                  </label>
                  <input
                    id={inputId}
                    type={f.tipe === "NUMBER" ? "number" : f.tipe === "DATE" ? "date" : "text"}
                    className={`input${f.tipe === "NUMBER" || f.tipe === "DATE" ? " mono" : ""}`}
                    placeholder={f.tipe === "TEXT" ? "Teks" : undefined}
                    value={String(cur ?? "")}
                    onChange={(e) => onChange((prev) => ({ ...prev, [f.kunci]: e.target.value }))}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tableFields.map((f, tIdx) => {
        const cur = value[f.kunci];
        const cols = getTableColumns(f.opsi);
        const rows = Array.isArray(cur) ? (cur as Array<Record<string, unknown>>) : [];
        return (
          <div
            key={f.id}
            className="card card-pad"
            style={{ display: "flex", flexDirection: "column", gap: "12px", background: "var(--surface-subtle, #f8fafc)", minWidth: 0, width: "100%", overflow: "hidden" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", borderBottom: "1px solid var(--border)", paddingBottom: "8px" }}>
              <div>
                <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--ink)" }}>
                  {scalarFields.length > 0 ? `${tIdx + 2}. ` : ""}{f.label}{reqMark(f.wajib)}
                </div>
                <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "2px" }}>
                  Tambahkan baris rincian dan lampirkan dokumen (maks. 5 MB) atau tautan Drive/OneDrive
                </div>
              </div>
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
            <div className="table-wrap" style={{ overflowX: "auto", maxWidth: "100%", width: "100%" }}>
              <table className="table" style={{ minWidth: `${Math.max(680, cols.length * 165)}px` }}>
                <thead>
                  <tr>
                    <th style={{ width: "44px" }}>No</th>
                    {cols.map((col) => (
                      <th key={col.kunci}>
                        {col.label}{reqMark(Boolean(col.wajib))}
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
                              {col.tipe === "FILE_OR_LINK" ? (() => {
                                const docObj: { file_id?: string; file_nama?: string; tautan?: string } =
                                  row[col.kunci] && typeof row[col.kunci] === "object"
                                    ? (row[col.kunci] as { file_id?: string; file_nama?: string; tautan?: string })
                                    : { tautan: typeof row[col.kunci] === "string" ? String(row[col.kunci]) : "" };
                                const cellKey = `${f.kunci}-${idx}-${col.kunci}`;
                                return (
                                  <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "185px" }}>
                                    {docObj.file_id ? (
                                      <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px" }}>
                                        <a href={`/api/files/${docObj.file_id}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                                          {docObj.file_nama ? docObj.file_nama.slice(0, 18) : "Berkas"}
                                        </a>
                                        <button
                                          type="button"
                                          className="btn btn-danger btn-sm"
                                          onClick={() => {
                                            onChange((prev) => {
                                              const arr = Array.isArray(prev[f.kunci]) ? [...(prev[f.kunci] as Array<Record<string, unknown>>)] : [];
                                              const curCell = (arr[idx]?.[col.kunci] as { tautan?: string } | undefined) ?? {};
                                              arr[idx] = { ...(arr[idx] ?? {}), [col.kunci]: { tautan: curCell.tautan ?? "" } };
                                              return { ...prev, [f.kunci]: arr };
                                            });
                                          }}
                                        >
                                          ×
                                        </button>
                                      </div>
                                    ) : (
                                      <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", justifyContent: "center" }}>
                                        <span>{uploadingCell === cellKey ? "Mengunggah..." : "Unggah (≤5MB)"}</span>
                                        <input
                                          type="file"
                                          disabled={uploadingCell === cellKey}
                                          style={{ display: "none" }}
                                          onChange={async (ev) => {
                                            const file = ev.target.files?.[0];
                                            if (!file) return;
                                            if (file.size > 5 * 1024 * 1024) {
                                              await swalError("Ukuran file melebihi 5MB. Silakan tempel tautan Google Drive / OneDrive.");
                                              ev.target.value = "";
                                              return;
                                            }
                                            setUploadingCell(cellKey);
                                            try {
                                              const up = await uploadFile(file);
                                              onChange((prev) => {
                                                const arr = Array.isArray(prev[f.kunci]) ? [...(prev[f.kunci] as Array<Record<string, unknown>>)] : [];
                                                const curCell = (arr[idx]?.[col.kunci] as { tautan?: string } | undefined) ?? {};
                                                arr[idx] = {
                                                  ...(arr[idx] ?? {}),
                                                  [col.kunci]: { file_id: up.id, file_nama: up.nama_asli, tautan: curCell.tautan ?? "" },
                                                };
                                                return { ...prev, [f.kunci]: arr };
                                              });
                                            } catch (err) {
                                              await swalError((err as Error).message);
                                            } finally {
                                              setUploadingCell(null);
                                              ev.target.value = "";
                                            }
                                          }}
                                        />
                                      </label>
                                    )}
                                    <input
                                      type="url"
                                      className="input input-compact"
                                      placeholder="Tautan"
                                      value={docObj.tautan ?? ""}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        onChange((prev) => {
                                          const arr = Array.isArray(prev[f.kunci]) ? [...(prev[f.kunci] as Array<Record<string, unknown>>)] : [];
                                          const curCell =
                                            arr[idx]?.[col.kunci] && typeof arr[idx]?.[col.kunci] === "object"
                                              ? (arr[idx]?.[col.kunci] as { file_id?: string; file_nama?: string; tautan?: string })
                                              : {};
                                          arr[idx] = {
                                            ...(arr[idx] ?? {}),
                                            [col.kunci]: { ...curCell, tautan: val },
                                          };
                                          return { ...prev, [f.kunci]: arr };
                                        });
                                      }}
                                    />
                                  </div>
                                );
                              })() : col.tipe === "SELECT" ? (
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
                                  <option value="">Pilih</option>
                                  {normalizeOptions(col.opsi).map((o) => (
                                    <option key={o.value} value={o.value}>{o.label}</option>
                                  ))}
                                </AppSelect>
                              ) : (
                                <input
                                  type={col.tipe === "NUMBER" ? "number" : col.tipe === "DATE" ? "date" : "text"}
                                  className="input input-compact"
                                  placeholder="Isi"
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
                            disabled={Boolean(uploadingCell?.startsWith(`${f.kunci}-`))}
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
      })}
    </div>
  );
}
