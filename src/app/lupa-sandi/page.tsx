import type { Metadata } from "next";
import React from "react";
import { LupaSandiClient } from "@/components/public/LupaSandiClient";

export const metadata: Metadata = {
  title: "Pulihkan Kata Sandi",
  robots: { index: false, follow: false },
};

export default function LupaSandiPage() {
  return <LupaSandiClient />;
}
