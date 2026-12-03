import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { DataJakonClient } from "@/components/public/DataJakonClient";
import { buildBreadcrumbSchema, safePublicSipjakiData } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Data Jasa Konstruksi Pamekasan",
  description:
    "Daftar perangkat daerah pembina, paket pekerjaan konstruksi terverifikasi, badan usaha, serta tenaga kerja konstruksi bersertifikat di Kabupaten Pamekasan.",
  alternates: {
    canonical: "/data-jakon",
  },
};

export default async function DataJakonPage() {
  const data = await safePublicSipjakiData();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Beranda", path: "/" },
    { name: "Data Konstruksi", path: "/data-jakon" },
  ]);

  return (
    <>
      <JsonLd data={breadcrumb} />
      <DataJakonClient initialData={data} />
    </>
  );
}
