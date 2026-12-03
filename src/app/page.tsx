import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { HomeClient } from "@/components/public/HomeClient";
import {
  AGENCY_NAME,
  getSiteUrl,
  safePublicSipjakiData,
  SITE_NAME,
} from "@/lib/public-data";
import { DEFAULT_HERO_SUBJUDUL } from "@/lib/public-defaults";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${SITE_NAME} | Layanan Informasi Jasa Konstruksi`,
  description: DEFAULT_HERO_SUBJUDUL,
  alternates: {
    canonical: "/",
  },
};

export default async function HomePage() {
  const initialData = await safePublicSipjakiData();
  const baseUrl = getSiteUrl();
  const profil = initialData?.profil;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "GovernmentOrganization",
        "@id": `${baseUrl}/#organization`,
        name: AGENCY_NAME,
        alternateName: SITE_NAME,
        url: baseUrl,
        logo: `${baseUrl}/images/sibijak-logo.png`,
        email: profil?.email || "dprkp@pamekasankab.go.id",
        telephone: profil?.telepon || "0324-321000",
        address: {
          "@type": "PostalAddress",
          streetAddress: profil?.alamat || "Jl. Kabupaten Pamekasan",
          addressLocality: "Kabupaten Pamekasan",
          addressRegion: "Jawa Timur",
          addressCountry: "ID",
        },
        areaServed: {
          "@type": "AdministrativeArea",
          name: "Kabupaten Pamekasan",
        },
      },
      {
        "@type": "WebSite",
        "@id": `${baseUrl}/#website`,
        name: SITE_NAME,
        url: baseUrl,
        inLanguage: "id-ID",
        publisher: {
          "@id": `${baseUrl}/#organization`,
        },
      },
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <HomeClient initialData={initialData} />
    </>
  );
}
