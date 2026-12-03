import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { RegistrasiRekananClient } from "@/components/public/RegistrasiRekananClient";
import { buildBreadcrumbSchema, safePublicSipjakiData } from "@/lib/public-data";
import { DEFAULT_REGISTRASI_SUBJUDUL } from "@/lib/public-defaults";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pendaftaran Rekanan Konstruksi",
  description: DEFAULT_REGISTRASI_SUBJUDUL,
  alternates: {
    canonical: "/registrasi-rekanan",
  },
};

export default async function RegistrasiRekananPage() {
  const data = await safePublicSipjakiData();
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Beranda", path: "/" },
    { name: "Daftar Rekanan", path: "/registrasi-rekanan" },
  ]);

  return (
    <>
      <JsonLd data={breadcrumb} />
      <RegistrasiRekananClient initialProfil={data?.profil ?? null} />
    </>
  );
}
