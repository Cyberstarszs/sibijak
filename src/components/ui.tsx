"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, Upload } from "lucide-react";
import { swalError } from "@/lib/swal";

const STATUS_LABELS: Record<
  string,
  { label: string; fg: string; bg: string }
> = {
  TERVERIFIKASI: { label: "Terverifikasi", fg: "var(--ok-fg)", bg: "var(--ok-bg)" },
  AKTIF: { label: "Aktif", fg: "var(--ok-fg)", bg: "var(--ok-bg)" },
  AKTIF_DISAHKAN: { label: "Disahkan", fg: "var(--ok-fg)", bg: "var(--ok-bg)" },
  SELESAI: { label: "Selesai", fg: "var(--ok-fg)", bg: "var(--ok-bg)" },
  PUBLISHED: { label: "Terbit", fg: "var(--ok-fg)", bg: "var(--ok-bg)" },
  DISETUJUI_BUPATI: { label: "Disetujui Bupati", fg: "var(--ok-fg)", bg: "var(--ok-bg)" },

  MENUNGGU_VERIFIKASI: { label: "Menunggu Verifikasi", fg: "var(--warn-fg)", bg: "var(--warn-bg)" },
  DIMINTA: { label: "Diminta", fg: "var(--warn-fg)", bg: "var(--warn-bg)" },
  DISAMPAIKAN: { label: "Disampaikan", fg: "var(--warn-fg)", bg: "var(--warn-bg)" },
  MENUNGGU_TINDAK_LANJUT: { label: "Menunggu Tindak Lanjut", fg: "var(--warn-fg)", bg: "var(--warn-bg)" },
  DIREKOMENDASIKAN_KADIS: { label: "Rekomendasi Kadis", fg: "var(--warn-fg)", bg: "var(--warn-bg)" },
  DAPAT_DITINDAKLANJUTI: { label: "Dapat Ditindaklanjuti", fg: "var(--warn-fg)", bg: "var(--warn-bg)" },
  INSIDENTAL_DIBUAT: { label: "Insidental Dibuat", fg: "var(--warn-fg)", bg: "var(--warn-bg)" },
  TERBUKA: { label: "Terbuka", fg: "var(--warn-fg)", bg: "var(--warn-bg)" },

  DITOLAK: { label: "Ditolak", fg: "var(--err-fg)", bg: "var(--err-bg)" },
  DITOLAK_BUPATI: { label: "Ditolak Bupati", fg: "var(--err-fg)", bg: "var(--err-bg)" },
  TIDAK_MENYAMPAIKAN: { label: "Tidak Menyampaikan", fg: "var(--err-fg)", bg: "var(--err-bg)" },
  LEWAT_TENGGAT_PERBAIKAN: { label: "Lewat Tenggat Perbaikan", fg: "var(--err-fg)", bg: "var(--err-bg)" },
  LEWAT_TENGGAT: { label: "Lewat Tenggat", fg: "var(--err-fg)", bg: "var(--err-bg)" },
  DICABUT: { label: "Dicabut", fg: "var(--err-fg)", bg: "var(--err-bg)" },

  DRAFT: { label: "Draf", fg: "var(--neutral-fg)", bg: "var(--neutral-bg)" },
  DITERIMA: { label: "Diterima", fg: "var(--neutral-fg)", bg: "var(--neutral-bg)" },
  TIDAK_DAPAT_DITINDAKLANJUTI: { label: "Tidak Ditindaklanjuti", fg: "var(--neutral-fg)", bg: "var(--neutral-bg)" },
};

export function StatusBadge({ status }: { status: string | null | undefined }) {
  const key = status ?? "DRAFT";
  const cfg = STATUS_LABELS[key] ?? {
    label: key,
    fg: "var(--neutral-fg)",
    bg: "var(--neutral-bg)",
  };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "3px 10px",
        borderRadius: "6px",
        fontSize: "12px",
        fontWeight: 500,
        color: cfg.fg,
        background: cfg.bg,
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          width: "6px",
          height: "6px",
          borderRadius: "50%",
          background: cfg.fg,
        }}
      />
      {cfg.label}
    </span>
  );
}

export function StatCard({
  label,
  value,
  meta,
}: {
  label: string;
  value: string | number;
  meta?: string;
}) {
  return (
    <div className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <span style={{ fontSize: "13px", color: "var(--ink-secondary)", fontWeight: 500 }}>
        {label}
      </span>
      <span
        className="tabular"
        style={{ fontSize: "26px", fontWeight: 600, color: "var(--ink)", lineHeight: 1.2 }}
      >
        {value}
      </span>
      {meta && (
        <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>{meta}</span>
      )}
    </div>
  );
}

export function AlertBanner({
  tone = "info",
  message,
  onClose,
}: {
  tone?: "info" | "success" | "error";
  message: string;
  onClose?: () => void;
}) {
  const colors =
    tone === "error"
      ? { fg: "var(--err-fg)", bg: "var(--err-bg)", Icon: AlertCircle }
      : tone === "success"
        ? { fg: "var(--ok-fg)", bg: "var(--ok-bg)", Icon: CheckCircle2 }
        : { fg: "var(--accent)", bg: "var(--accent-soft)", Icon: Info };

  const Icon = colors.Icon;
  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: "12px",
        padding: "12px 16px",
        borderRadius: "var(--radius-control)",
        background: colors.bg,
        color: colors.fg,
        fontSize: "14px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <Icon size={16} strokeWidth={1.5} style={{ flexShrink: 0 }} />
        <span>{message}</span>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          style={{
            background: "transparent",
            border: "none",
            color: colors.fg,
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          Tutup
        </button>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: "16px",
        flexWrap: "wrap",
      }}
    >
      <div>
        <h1
          style={{
            margin: 0,
            fontSize: "22px",
            fontWeight: 600,
            color: "var(--ink)",
            lineHeight: 1.25,
          }}
        >
          {title}
        </h1>
        {subtitle && (
          <p style={{ margin: "4px 0 0", fontSize: "14px", color: "var(--ink-secondary)" }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {actions}
        </div>
      )}
    </div>
  );
}

export function FileUploadInput({
  label,
  sensitive = false,
  uploadedFile,
  onUploaded,
  onUploadFn,
}: {
  label: string;
  sensitive?: boolean;
  uploadedFile?: { id: string; nama_asli: string } | null;
  onUploaded: (file: { id: string; nama_asli: string }) => void;
  onUploadFn: (file: File, sensitive: boolean) => Promise<{ id: string; nama_asli: string }>;
}) {
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await onUploadFn(file, sensitive);
      onUploaded(res);
    } catch (error) {
      const msg = (error as Error).message;
      setErr(msg);
      await swalError(msg, "Unggah Gagal");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <span className="label">{label}</span>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
          <Upload size={15} strokeWidth={1.5} />
          <span>{busy ? "Mengunggah..." : "Pilih berkas"}</span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={handleChange}
            disabled={busy}
            style={{ display: "none" }}
          />
        </label>
        {uploadedFile && (
          <span className="mono" style={{ fontSize: "12px", color: "var(--ok-fg)" }}>
            {uploadedFile.nama_asli}
          </span>
        )}
      </div>
      {err && (
        <p style={{ margin: "4px 0 0", fontSize: "12px", color: "var(--err-fg)" }}>
          {err}
        </p>
      )}
    </div>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <div
      style={{
        padding: "32px 16px",
        textAlign: "center",
        color: "var(--ink-muted)",
        fontSize: "14px",
      }}
    >
      {text}
    </div>
  );
}
