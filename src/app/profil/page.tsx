import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { ProfilClient } from "@/components/public/ProfilClient";
import { buildBreadcrumbSchema, safePublicSipjakiData } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profil Dinas & Bidang Pembina",
  description:
    "Rencana strategis, tugas pokok dan fungsi, serta struktur organisasi pembinaan jasa konstruksi Dinas Perumahan Rakyat dan Kawasan Permukiman Kabupaten Pamekasan.",
  alternates: {
    canonical: "/profil",
  },
};

export default async function ProfilDukjkPage() {
  const data = await safePublicSipjakiData();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Beranda", path: "/" },
    { name: "Profil", path: "/profil" },
  ]);

  return (
    <>
      <JsonLd data={breadcrumb} />
      <ProfilClient initialProfil={data?.profil ?? null} />
    </>
  );
}
