import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { PengawasanPublikClient } from "@/components/public/PengawasanPublikClient";
import { buildBreadcrumbSchema, safePublicSipjakiData } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pengawasan & Keselamatan Kerja Konstruksi",
  description:
    "Pemantauan keselamatan kerja konstruksi serta catatan kejadian kerja pada proyek daerah di Kabupaten Pamekasan.",
  alternates: {
    canonical: "/pengawasan-publik",
  },
};

export default async function PengawasanPublikPage() {
  const data = await safePublicSipjakiData();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Beranda", path: "/" },
    { name: "Pengawasan", path: "/pengawasan-publik" },
  ]);

  return (
    <>
      <JsonLd data={breadcrumb} />
      <PengawasanPublikClient initialData={data} />
    </>
  );
}
