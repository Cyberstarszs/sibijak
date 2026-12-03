import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { PeraturanClient } from "@/components/public/PeraturanClient";
import {
  buildBreadcrumbSchema,
  safePublishedPeraturanData,
} from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Peraturan Jasa Konstruksi",
  description:
    "Kumpulan peraturan nasional, peraturan daerah, dan peraturan bupati yang menjadi pedoman penyelenggaraan jasa konstruksi di Kabupaten Pamekasan.",
  alternates: {
    canonical: "/peraturan",
  },
};

export default async function PeraturanPublikPage() {
  const { items, kategori } = await safePublishedPeraturanData();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Beranda", path: "/" },
    { name: "Peraturan", path: "/peraturan" },
  ]);

  return (
    <>
      <JsonLd data={breadcrumb} />
      <PeraturanClient initialItems={items} initialKategori={kategori} />
    </>
  );
}
