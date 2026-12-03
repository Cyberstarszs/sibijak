import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { LayananClient } from "@/components/public/LayananClient";
import { buildBreadcrumbSchema, safePublicSipjakiData } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Layanan & Tanya Jawab",
  description:
    "Penjelasan lengkap layanan informasi jasa konstruksi Kabupaten Pamekasan, panduan pendaftaran rekanan, dan pertanyaan yang sering diajukan.",
  alternates: {
    canonical: "/layanan",
  },
};

export default async function LayananPublikPage() {
  const data = await safePublicSipjakiData();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Beranda", path: "/" },
    { name: "Layanan", path: "/layanan" },
  ]);

  return (
    <>
      <JsonLd data={breadcrumb} />
      <LayananClient initialProfil={data?.profil ?? null} />
    </>
  );
}
