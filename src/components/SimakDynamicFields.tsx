"use client";

import React from "react";
import { AppSelect } from "@/components/AppSelect";
import { AlertBanner } from "@/components/ui";

export interface SimakFieldDef {
  id: string;
  kunci: string;
  label: string;
  tipe: "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "SELECT" | "TEXTAREA";
  wajib: boolean;
  opsi?: unknown;
}

export function validateRequiredSimakFields(
  fields: SimakFieldDef[],
  jawaban: Record<string, unknown>
): string | null {
  for (const f of fields) {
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
