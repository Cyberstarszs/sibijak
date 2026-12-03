"use client";

import React, { useMemo, useState } from "react";
import { Play } from "lucide-react";
import {
  DEFAULT_PUBLIC_VIDEOS,
  PublicVideoItem,
  safeVideoUrl,
} from "@/lib/public-defaults";

export function PublicVideoShowcase({
  dataPendukung,
}: {
  dataPendukung?: Record<string, unknown> | null;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  const videos: PublicVideoItem[] = useMemo(() => {
    const dp = dataPendukung ?? {};
    return DEFAULT_PUBLIC_VIDEOS.map((def, idx) => {
      const n = idx + 1;
      const judulRaw = dp[`video_${n}_judul`];
      const subjudulRaw = dp[`video_${n}_subjudul`];
      const urlRaw = dp[`video_${n}_url`];
      return {
        id: def.id,
        judul:
          typeof judulRaw === "string" && judulRaw.trim()
            ? judulRaw.trim()
            : def.judul,
        subjudul:
          typeof subjudulRaw === "string" && subjudulRaw.trim()
            ? subjudulRaw.trim()
            : def.subjudul,
        src: safeVideoUrl(urlRaw, def.src),
        poster: def.poster,
      };
    });
  }, [dataPendukung]);

  const active = videos[activeIndex] ?? videos[0];

  return (
    <section
      className="card card-pad"
      aria-label="Video pengenalan dan pedoman SIBIJAK"
      style={{ display: "flex", flexDirection: "column", gap: "16px" }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>
          Video Pengenalan &amp; Pedoman
        </h2>
        <span className="tabular" style={{ fontSize: "12.5px", color: "var(--ink-muted)" }}>
          {activeIndex + 1} / {videos.length}
        </span>
      </div>

      <div className="pub-video-layout">
        <div className="pub-video-stage-col">
          <div className="pub-video-frame">
            <video
              key={active.src}
              controls
              preload="metadata"
              playsInline
              poster={active.poster}
              aria-label={active.judul}
              style={{
                width: "100%",
                height: "100%",
                display: "block",
                objectFit: "contain",
                background: "#0b192c",
              }}
            >
              <source src={active.src} type="video/mp4" />
            </video>
          </div>
          <div className="pub-video-caption">
            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "var(--ink)" }}>
              {active.judul}
            </h3>
            <p style={{ margin: 0, fontSize: "13.5px", lineHeight: 1.55, color: "var(--ink-secondary)" }}>
              {active.subjudul}
            </p>
          </div>
        </div>

        <div className="pub-video-rail" role="list" aria-label="Daftar video">
          {videos.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="listitem"
                aria-current={isActive ? "true" : undefined}
                onClick={() => setActiveIndex(idx)}
                className={`pub-video-item ${isActive ? "active" : ""}`}
              >
                <div className="pub-video-thumb">
                  {item.poster ? (
                    <img
                      src={item.poster}
                      alt={item.judul}
                      width={112}
                      height={63}
                      loading="lazy"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  ) : (
                    <video
                      src={`${item.src}#t=2`}
                      muted
                      preload="metadata"
                      playsInline
                      aria-hidden="true"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                        pointerEvents: "none",
                      }}
                    />
                  )}
                  <span className="pub-video-play-badge" aria-hidden="true">
                    <Play size={12} strokeWidth={2} fill="currentColor" />
                  </span>
                </div>

                <div className="pub-video-meta">
                  <div className="pub-video-item-title">{item.judul}</div>
                  <div className="pub-video-item-desc">{item.subjudul}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
