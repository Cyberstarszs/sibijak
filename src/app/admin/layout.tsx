import type { Metadata } from "next";
import React from "react";
import { AdminShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Dasbor Admin Dinas",
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminShell>{children}</AdminShell>;
}
