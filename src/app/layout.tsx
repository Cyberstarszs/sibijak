import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { AGENCY_NAME, getSiteUrl, SITE_NAME } from "@/lib/public-data";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${SITE_NAME} | Layanan Informasi Jasa Konstruksi`,
    template: `%s | ${SITE_NAME}`,
  },
  description: `Informasi resmi paket pekerjaan konstruksi, daftar badan usaha, tenaga kerja bersertifikat, pelatihan, dan peraturan daerah dari ${AGENCY_NAME}.`,
  applicationName: SITE_NAME,
  authors: [{ name: AGENCY_NAME }],
  creator: AGENCY_NAME,
  publisher: AGENCY_NAME,
  keywords: [
    "SIBIJAK Pamekasan",
    "Jasa Konstruksi Pamekasan",
    "DPRKP Kabupaten Pamekasan",
    "Paket Pekerjaan Konstruksi Pamekasan",
    "Badan Usaha Jasa Konstruksi",
    "Tenaga Kerja Konstruksi Pamekasan",
    "Pelatihan Konstruksi Pamekasan",
    "Peraturan Jasa Konstruksi",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: siteUrl,
    siteName: SITE_NAME,
    title: `${SITE_NAME} | Layanan Informasi Jasa Konstruksi`,
    description: `Informasi resmi paket pekerjaan konstruksi, badan usaha, tenaga kerja bersertifikat, pelatihan, dan regulasi daerah di Kabupaten Pamekasan.`,
    images: [
      {
        url: "/images/hero-sipjaki-illustration.png",
        width: 1576,
        height: 885,
        alt: "SIBIJAK Kabupaten Pamekasan — Layanan Informasi Jasa Konstruksi",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} | Layanan Informasi Jasa Konstruksi`,
    description: `Informasi resmi layanan pembinaan dan pengawasan jasa konstruksi Kabupaten Pamekasan.`,
    images: ["/images/hero-sipjaki-illustration.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
