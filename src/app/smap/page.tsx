import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { SmapClient } from "@/components/public/SmapClient";
import { buildBreadcrumbSchema, safePublicSipjakiData } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Komitmen Integritas & Anti Penyuapan (SMAP)",
  description:
    "Kode etik aparatur, komitmen integritas, dan kebijakan anti penyuapan pada penyelenggaraan layanan jasa konstruksi di Kabupaten Pamekasan.",
  alternates: {
    canonical: "/smap",
  },
};

export default async function SmapPublikPage() {
  const data = await safePublicSipjakiData();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Beranda", path: "/" },
    { name: "Anti Suap", path: "/smap" },
  ]);

  return (
    <>
      <JsonLd data={breadcrumb} />
      <SmapClient initialProfil={data?.profil ?? null} />
    </>
  );
}
