"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { GeoJsonObject } from "geojson";
import type { DesaActivityRow, DesaProperties } from "./pamekasan-map-utils";

export interface DesaFeatureCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: DesaProperties;
    geometry: GeoJsonObject;
  }>;
}

function createVillageTooltip(desaName: string, row?: DesaActivityRow): HTMLElement {
  const wrap = document.createElement("div");

  const title = document.createElement("div");
  title.style.fontWeight = "600";
  title.style.color = "#15202e";
  title.textContent = desaName;
  wrap.appendChild(title);

  const sub = document.createElement("div");
  sub.style.fontSize = "12px";
  sub.style.color = "#4a5a70";
  sub.style.marginTop = "2px";
  sub.textContent =
    row && row.hasActivity
      ? `${row.paketCount} paket · ${row.pelatihanCount} pelatihan · ${row.k3Count} K3`
      : "Wilayah pembinaan kecamatan";
  wrap.appendChild(sub);

  return wrap;
}

export default function KecamatanMiniMap({
  desaGeo,
  desaRows,
}: {
  desaGeo: DesaFeatureCollection;
  desaRows: DesaActivityRow[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [-7.12, 113.48],
      zoom: 12,
      minZoom: 10,
      maxZoom: 15,
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: false,
    });

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 15, minZoom: 10 }
    ).addTo(map);

    mapRef.current = map;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (layerRef.current) {
      layerRef.current.remove();
      layerRef.current = null;
    }

    const rowByCode = new Map(desaRows.map((r) => [r.kode_desa, r]));

    const geoLayer = L.geoJSON(desaGeo as unknown as GeoJsonObject, {
      style: (feature) => {
        const props = (feature?.properties ?? {}) as DesaProperties;
        const row = rowByCode.get(props.kode_desa);
        const active = Boolean(row?.hasActivity);
        return {
          fillColor: active ? "#1b3061" : "#e3963e",
          fillOpacity: active ? 0.85 : 0.78,
          color: "#9a5b13",
          weight: 1.4,
          opacity: 1,
        };
      },
      onEachFeature: (feature, fLayer) => {
        const props = (feature.properties ?? {}) as DesaProperties;
        const row = rowByCode.get(props.kode_desa);
        const path = fLayer as L.Path;
        path.bindTooltip(() => createVillageTooltip(props.desa, row), {
          sticky: true,
          className: "pub-map-tooltip",
          direction: "top",
          offset: [0, -6],
        });
        path.on({
          mouseover: () => {
            path.setStyle({
              fillOpacity: 0.95,
              weight: 2.2,
              color: "#1b3061",
            });
            path.bringToFront();
          },
          mouseout: () => {
            geoLayer.resetStyle(path);
          },
        });
      },
    }).addTo(map);

    const bounds = geoLayer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [14, 14] });
    }
    layerRef.current = geoLayer;
  }, [desaGeo, desaRows]);

  return (
    <div
      ref={containerRef}
      className="pub-kmap-minimap"
      aria-label="Peta sebaran desa dan kelurahan pada kecamatan terpilih"
    />
  );
}
