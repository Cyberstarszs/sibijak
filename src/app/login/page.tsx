import type { Metadata } from "next";
import React from "react";
import { LoginClient } from "@/components/public/LoginClient";

export const metadata: Metadata = {
  title: "Masuk Akun",
  description:
    "Halaman masuk untuk petugas Dinas Perumahan Rakyat dan Kawasan Permukiman maupun penyedia jasa konstruksi terdaftar Kabupaten Pamekasan.",
  alternates: {
    canonical: "/login",
  },
};

export default function LoginPage() {
  return <LoginClient />;
}
