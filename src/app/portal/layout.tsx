import type { Metadata } from "next";
import React from "react";
import { PortalShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Layanan Rekanan",
  robots: { index: false, follow: false },
};

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell>{children}</PortalShell>;
}
