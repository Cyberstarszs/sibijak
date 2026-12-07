"use client";

import React from "react";

export interface RadarPoint {
  label: string;
  nilai: number;
  isNa?: boolean;
}

/**
 * Grafik Radar 5 Indikator Pengawasan Jasa Konstruksi (FR-DSH-01).
 * Satu momen visual utama di Dashboard Kabupaten Pamekasan dengan satu aksen civic cobalt (#1A4D8F).
 */
export function RadarChart({ data }: { data: RadarPoint[] }) {
  const width = 480;
  const height = 360;
  const cx = width / 2;
  const cy = 188;
  const radius = 104;
  const levels = [25, 50, 75, 100];
  const count = data.length || 5;

  const angleFor = (idx: number) =>
    (Math.PI * 2 * idx) / count - Math.PI / 2;

  const pointAt = (idx: number, pct: number, clamp = true) => {
    const safePct = clamp ? Math.max(0, Math.min(100, pct)) : Math.max(0, pct);
    const r = (radius * safePct) / 100;
    const angle = angleFor(idx);
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = data
    .map((d, idx) => {
      const pt = pointAt(idx, d.isNa ? 0 : d.nilai);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div style={{ display: "flex", justifyContent: "center", width: "100%" }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Grafik Radar 5 Indikator Pengawasan Jasa Konstruksi"
        style={{ width: "100%", maxWidth: "480px", height: "auto" }}
      >
        {/* Ring grid bertingkat */}
        {levels.map((lvl) => {
          const pts = Array.from({ length: count }, (_, idx) => {
            const p = pointAt(idx, lvl);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(" ");
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              stroke="rgba(21, 32, 46, 0.08)"
              strokeWidth={1}
            />
          );
        })}

        {/* Garis sumbu */}
        {data.map((d, idx) => {
          const edge = pointAt(idx, 100);
          return (
            <line
              key={d.label}
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke="rgba(21, 32, 46, 0.08)"
              strokeWidth={1}
            />
          );
        })}

        {/* Skala angka */}
        {levels.map((lvl) => (
          <text
            key={`lbl-${lvl}`}
            x={cx + 6}
            y={cy - (radius * lvl) / 100 + 3}
            fontSize="10"
            fill="#6C7787"
            className="mono"
          >
            {lvl}
          </text>
        ))}

        {/* Poligon data utama */}
        <polygon
          points={polygonPoints}
          fill="rgba(26, 77, 143, 0.12)"
          stroke="#1A4D8F"
          strokeWidth={1.75}
          style={{ transition: "opacity 220ms var(--ease)" }}
        />

        {/* Titik simpul & label */}
        {data.map((d, idx) => {
          const pt = pointAt(idx, d.isNa ? 0 : d.nilai);
          const lblPos = pointAt(idx, idx === 0 ? 128 : 118, false);
          const isTop = Math.abs(lblPos.x - cx) < 12;
          const anchor = isTop
            ? "middle"
            : lblPos.x > cx
              ? "start"
              : "end";
          const labelY = isTop ? lblPos.y - 10 : lblPos.y - 2;
          const valueY = isTop ? lblPos.y + 5 : lblPos.y + 13;
          return (
            <g key={d.label}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={3.5}
                fill="#1A4D8F"
                stroke="#FFFFFF"
                strokeWidth={1.5}
                style={{ transition: "cx 260ms var(--ease), cy 260ms var(--ease)" }}
              />
              <text
                x={lblPos.x}
                y={labelY}
                textAnchor={anchor}
                fontSize="12"
                fontWeight="500"
                fill="#15202E"
              >
                {d.label}
              </text>
              <text
                x={lblPos.x}
                y={valueY}
                textAnchor={anchor}
                fontSize="11"
                fill={d.nilai >= 100 ? "#17603A" : "#525E6E"}
                className="mono"
              >
                {d.isNa ? "Belum" : `${d.nilai}%`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
