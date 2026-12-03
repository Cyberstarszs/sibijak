"use client";

import React, { useEffect, useState } from "react";
import { FileDown, Minus, Plus, RotateCcw, X, ZoomIn } from "lucide-react";

export interface PublicBannerFileRef {
  id: string;
  nama_asli: string;
  mime: string;
}

export function PublicBannerViewer({
  title,
  customFile,
  fallbackSrc,
  fallbackAlt,
  downloadLabel = "Unduh Infografis",
}: {
  title: string;
  customFile?: PublicBannerFileRef | null;
  fallbackSrc: string;
  fallbackAlt: string;
  downloadLabel?: string;
}) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [brokenFileId, setBrokenFileId] = useState<string | null>(null);

  const isCustomImage = Boolean(
    customFile &&
      customFile.mime.startsWith("image/") &&
      brokenFileId !== customFile.id
  );
  const imageSrc = isCustomImage && customFile ? `/api/files/${customFile.id}` : fallbackSrc;
  const downloadHref = customFile ? `/api/files/${customFile.id}` : fallbackSrc;
  const imageAlt = isCustomImage && customFile ? customFile.nama_asli || title : fallbackAlt;

  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
      if (e.key === "+" || e.key === "=") setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))));
      if (e.key === "-") setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))));
      if (e.key === "0") setScale(1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomOpen]);

  return (
    <>
      <div className="pub-banner-frame">
        <div className="pub-banner-toolbar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setScale(1);
              setZoomOpen(true);
            }}
          >
            <ZoomIn size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Perbesar</span>
          </button>
          <a
            href={downloadHref}
            target="_blank"
            rel="noreferrer"
            download={!customFile ? true : undefined}
            className="btn btn-secondary btn-sm"
          >
            <FileDown size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{customFile && !isCustomImage ? customFile.nama_asli || "Unduh Lampiran" : downloadLabel}</span>
          </a>
        </div>

        <button
          type="button"
          className="pub-banner-img-btn"
          aria-label={`Perbesar ${title}`}
          onClick={() => {
            setScale(1);
            setZoomOpen(true);
          }}
        >
          <img
            src={imageSrc}
            alt={imageAlt}
            loading="lazy"
            className="pub-banner-img"
            onError={() => {
              if (customFile && brokenFileId !== customFile.id) {
                setBrokenFileId(customFile.id);
              }
            }}
          />
        </button>
      </div>

      {zoomOpen && (
        <div
          className="pub-zoom-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau ${title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomOpen(false);
          }}
        >
          <div className="pub-zoom-bar">
            <button
              type="button"
              className="pub-zoom-btn"
              aria-label="Perkecil gambar"
              onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))}
            >
              <Minus size={16} strokeWidth={1.75} />
            </button>
            <span className="mono" style={{ fontSize: "12.5px", color: "#ffffff", minWidth: "48px", textAlign: "center" }}>
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              className="pub-zoom-btn"
              aria-label="Perbesar gambar"
              onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))}
            >
              <Plus size={16} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="pub-zoom-btn"
              aria-label="Reset ukuran"
              onClick={() => setScale(1)}
            >
              <RotateCcw size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="pub-zoom-btn pub-zoom-close"
              aria-label="Tutup pratinjau"
              onClick={() => setZoomOpen(false)}
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>

          <div
            className="pub-zoom-stage"
            onClick={(e) => {
              if (e.target === e.currentTarget) setZoomOpen(false);
            }}
          >
            <img
              src={imageSrc}
              alt={imageAlt}
              style={{
                transform: `scale(${scale})`,
                transformOrigin: "top center",
                transition: "transform 160ms ease",
                maxWidth: "100%",
                height: "auto",
                borderRadius: "8px",
                boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}
