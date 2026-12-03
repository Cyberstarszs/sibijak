import type { Metadata } from "next";
import React from "react";
import { JsonLd } from "@/components/JsonLd";
import { BeritaClient } from "@/components/public/BeritaClient";
import {
  AGENCY_NAME,
  buildBreadcrumbSchema,
  getSiteUrl,
  safePublishedBeritaById,
  safePublishedBeritaList,
  SITE_NAME,
} from "@/lib/public-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}): Promise<Metadata> {
  const { id } = await searchParams;
  if (id) {
    const selected = await safePublishedBeritaById(id);
    if (selected) {
      const cleanDesc = selected.isi.replace(/\s+/g, " ").trim().slice(0, 155);
      return {
        title: selected.judul,
        description: cleanDesc,
        alternates: {
          canonical: `/berita?id=${encodeURIComponent(selected.id)}`,
        },
        openGraph: {
          type: "article",
          title: `${selected.judul} | ${SITE_NAME}`,
          description: cleanDesc,
          publishedTime: selected.tgl_publish ?? selected.created_at,
          ...(selected.file_id && selected.file_mime?.startsWith("image/")
            ? { images: [`/api/files/${selected.file_id}`] }
            : {}),
        },
      };
    }
  }

  return {
    title: "Berita & Informasi Konstruksi",
    description:
      "Berita terbaru mengenai pembinaan, pengawasan, pelatihan, dan informasi resmi sektor jasa konstruksi Kabupaten Pamekasan.",
    alternates: {
      canonical: "/berita",
    },
  };
}

export default async function BeritaPublikPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  const [items, selected] = await Promise.all([
    safePublishedBeritaList(),
    id ? safePublishedBeritaById(id) : Promise.resolve(null),
  ]);

  const baseUrl = getSiteUrl();
  const schemas: Array<Record<string, unknown>> = [
    buildBreadcrumbSchema([
      { name: "Beranda", path: "/" },
      { name: "Berita", path: "/berita" },
      ...(selected ? [{ name: selected.judul, path: `/berita?id=${encodeURIComponent(selected.id)}` }] : []),
    ]),
  ];

  if (selected) {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: selected.judul,
      description: selected.isi.replace(/\s+/g, " ").trim().slice(0, 160),
      datePublished: selected.tgl_publish ?? selected.created_at,
      dateModified: selected.tgl_publish ?? selected.created_at,
      mainEntityOfPage: `${baseUrl}/berita?id=${encodeURIComponent(selected.id)}`,
      author: {
        "@type": "GovernmentOrganization",
        name: AGENCY_NAME,
      },
      publisher: {
        "@type": "GovernmentOrganization",
        name: AGENCY_NAME,
        logo: {
          "@type": "ImageObject",
          url: `${baseUrl}/images/sibijak-logo.png`,
        },
      },
      ...(selected.file_id && selected.file_mime?.startsWith("image/")
        ? { image: `${baseUrl}/api/files/${selected.file_id}` }
        : {}),
    });
  }

  return (
    <>
      <JsonLd data={schemas} />
      <BeritaClient initialItems={items} initialSelected={selected} />
    </>
  );
}
