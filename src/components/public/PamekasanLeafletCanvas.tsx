"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { GeoJsonObject } from "geojson";
import type { PublikSipjakiData } from "@/lib/public-data";
import {
  type KecamatanActivitySummary,
  type KecamatanProperties,
  summarizeKecamatanActivity,
} from "./pamekasan-map-utils";

export interface PamekasanFeatureCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: KecamatanProperties;
    geometry: GeoJsonObject;
  }>;
}

const PAMEKASAN_BOUNDS: L.LatLngBoundsExpression = [
  [-7.29, 113.31],
  [-6.87, 113.66],
];

function createTooltipContent(summary: KecamatanActivitySummary): HTMLElement {
  const wrap = document.createElement("div");

  const title = document.createElement("div");
  title.style.fontWeight = "600";
  title.style.color = "#15202e";
  title.textContent = `Kecamatan ${summary.kecamatan}`;
  wrap.appendChild(title);

  const meta = document.createElement("div");
  meta.style.fontSize = "12px";
  meta.style.color = "#4a5a70";
  meta.style.marginTop = "2px";
  meta.textContent =
    summary.totalAktivitas > 0
      ? `${summary.desaCount} desa/kelurahan · ${summary.paketMatches.length} paket · ${summary.pelatihanMatches.length} pelatihan`
      : `${summary.desaCount} desa/kelurahan · Klik untuk rincian`;
  wrap.appendChild(meta);

  return wrap;
}

export default function PamekasanLeafletCanvas({
  geoData,
  data,
  selectedKode,
  onSelectKecamatan,
}: {
  geoData: PamekasanFeatureCollection;
  data: PublikSipjakiData | null;
  selectedKode: string | null;
  onSelectKecamatan: (summary: KecamatanActivitySummary) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);
  const hasFittedRef = useRef(false);
  const onSelectRef = useRef(onSelectKecamatan);
  onSelectRef.current = onSelectKecamatan;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [-7.12, 113.48],
      zoom: 11,
      minZoom: 10,
      maxZoom: 14,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
      maxBounds: PAMEKASAN_BOUNDS,
      maxBoundsViscosity: 0.75,
    });

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      {
        attribution: "&copy; Esri &middot; Kab. Pamekasan",
        maxZoom: 14,
        minZoom: 10,
      }
    ).addTo(map);

    map.fitBounds(PAMEKASAN_BOUNDS, { padding: [18, 18] });
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      geoLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (geoLayerRef.current) {
      geoLayerRef.current.remove();
      geoLayerRef.current = null;
    }

    const layer = L.geoJSON(geoData as unknown as GeoJsonObject, {
      style: (feature) => {
        const props = (feature?.properties ?? {}) as KecamatanProperties;
        const summary = summarizeKecamatanActivity(props, data);
        const isSelected = selectedKode === props.kode;
        const hasActivity = summary.totalAktivitas > 0;
        return {
          fillColor: hasActivity ? "#1b3061" : "#9c6a43",
          fillOpacity: isSelected ? 0.88 : 0.74,
          color: isSelected ? "#eab308" : "#ffffff",
          weight: isSelected ? 2.5 : 1.5,
          opacity: 1,
        };
      },
      onEachFeature: (feature, featureLayer) => {
        const props = (feature.properties ?? {}) as KecamatanProperties;
        const summary = summarizeKecamatanActivity(props, data);
        const pathLayer = featureLayer as L.Path;

        pathLayer.bindTooltip(() => createTooltipContent(summary), {
          sticky: true,
          className: "pub-map-tooltip",
          direction: "top",
          offset: [0, -8],
        });

        pathLayer.on({
          mouseover: () => {
            pathLayer.setStyle({
              fillColor: summary.totalAktivitas > 0 ? "#1a4d8f" : "#b47a4e",
              fillOpacity: 0.9,
              weight: 2.2,
            });
            pathLayer.bringToFront();
          },
          mouseout: () => {
            layer.resetStyle(pathLayer);
          },
          click: () => {
            onSelectRef.current(summary);
          },
        });
      },
    }).addTo(map);

    const bounds = layer.getBounds();
    if (!hasFittedRef.current && bounds.isValid()) {
      map.setMaxBounds(bounds.pad(0.28));
      map.fitBounds(bounds, { padding: [22, 22] });
      hasFittedRef.current = true;
    }

    geoLayerRef.current = layer;
  }, [geoData, data, selectedKode]);

  return (
    <div
      ref={containerRef}
      className="pub-map-canvas"
      role="region"
      aria-label="Peta interaktif 13 kecamatan di Kabupaten Pamekasan"
    />
  );
}
