import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { PelatihanPublikClient } from "@/components/public/PelatihanPublikClient";
import { buildBreadcrumbSchema, safePublicSipjakiData } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pelatihan Tenaga Konstruksi",
  description:
    "Jadwal pembinaan dan pelatihan kompetensi bagi tenaga ahli maupun tenaga terampil konstruksi di Kabupaten Pamekasan.",
  alternates: {
    canonical: "/pelatihan-publik",
  },
};

export default async function PelatihanPublikPage() {
  const data = await safePublicSipjakiData();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Beranda", path: "/" },
    { name: "Pelatihan", path: "/pelatihan-publik" },
  ]);

  return (
    <>
      <JsonLd data={breadcrumb} />
      <PelatihanPublikClient
        initialItems={data?.pelatihan ?? []}
        initialProfil={data?.profil ?? null}
      />
    </>
  );
}
