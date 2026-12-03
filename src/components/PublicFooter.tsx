"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Globe, HelpCircle, LogIn, Mail, MapPin, Phone } from "lucide-react";
import { apiFetch, safeExternalHref } from "@/lib/api-client";

export interface PublicFooterProfil {
  alamat?: string | null;
  telepon?: string | null;
  email?: string | null;
  website?: string | null;
}

const MENU_NAVIGASI = [
  { label: "Beranda", href: "/" },
  { label: "Tentang SIBIJAK", href: "/layanan?bagian=sekilas" },
  { label: "Berita Konstruksi", href: "/berita" },
  { label: "Peraturan Daerah & Pusat", href: "/peraturan" },
  { label: "Perangkat Daerah Pembina", href: "/data-jakon?tab=opd" },
  { label: "Paket Pekerjaan", href: "/data-jakon?tab=paket" },
  { label: "Daftar Rekanan", href: "/registrasi-rekanan" },
] as const;

const LAYANAN_INFORMASI = [
  { label: "Profil & Tugas Bidang", href: "/profil?bagian=tupoksi" },
  { label: "Kebijakan Anti Penyuapan", href: "/smap?bagian=anti-suap" },
  { label: "Pelatihan Tenaga Konstruksi", href: "/pelatihan-publik" },
  { label: "Keselamatan Kerja Konstruksi", href: "/pengawasan-publik" },
  { label: "Tanya Jawab & Bantuan", href: "/layanan?bagian=faq" },
] as const;

export function PublicFooter({ profil }: { profil?: PublicFooterProfil | null }) {
  const [loadedProfil, setLoadedProfil] = useState<PublicFooterProfil | null>(null);

  useEffect(() => {
    if (profil !== undefined) return;
    apiFetch<{ profil: PublicFooterProfil | null }>("/api/publik/sipjaki")
      .then((res) => setLoadedProfil(res.profil))
      .catch(() => undefined);
  }, [profil]);

  const active = profil !== undefined ? profil : loadedProfil;
  const alamat = active?.alamat?.trim() || "Jl. Kabupaten Pamekasan, Jawa Timur";
  const telepon = active?.telepon?.trim() || "0324-321000";
  const email = active?.email?.trim() || "dprkp@pamekasankab.go.id";
  const websiteHref = safeExternalHref(active?.website);

  return (
    <footer className="pub-footer">
      <div className="container-page pub-footer-inner">
        <div className="pub-footer-grid">
          <div className="pub-footer-brand">
            <Link href="/" className="pub-footer-wordmark" aria-label="Beranda SIBIJAK Kabupaten Pamekasan">
              <img
                src="/images/sibijak-logo.png"
                alt="SIBIJAK Kabupaten Pamekasan"
                width={1861}
                height={482}
                loading="lazy"
                style={{ height: "38px", width: "auto", display: "block", objectFit: "contain" }}
              />
            </Link>

            <ul className="pub-footer-contacts">
              <li>
                <MapPin size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{alamat}</span>
              </li>
              <li>
                <Phone size={16} strokeWidth={1.5} aria-hidden="true" />
                <span className="tabular">{telepon}</span>
              </li>
              <li>
                <Mail size={16} strokeWidth={1.5} aria-hidden="true" />
                <a href={`mailto:${email}`} className="pub-footer-link">
                  {email}
                </a>
              </li>
            </ul>

            <div className="pub-footer-logos">
              <img
                src="/images/kemenpu-berakhlak.png"
                alt="Logo Kementerian Pekerjaan Umum dan BerAKHLAK"
                width={266}
                height={70}
                loading="lazy"
                style={{ width: "266px", height: "70px", objectFit: "contain", display: "block" }}
              />
            </div>
          </div>

          <div className="pub-footer-col">
            <h2 className="pub-footer-heading">Menu Utama</h2>
            <ul className="pub-footer-list">
              {MENU_NAVIGASI.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="pub-footer-link"
                    onClick={() => window.setTimeout(() => window.dispatchEvent(new CustomEvent("sipjaki:tab")), 0)}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="pub-footer-col">
            <h2 className="pub-footer-heading">Layanan &amp; Informasi</h2>
            <ul className="pub-footer-list">
              {LAYANAN_INFORMASI.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="pub-footer-link"
                    onClick={() => window.setTimeout(() => window.dispatchEvent(new CustomEvent("sipjaki:tab")), 0)}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="pub-footer-bottom">
          <span translate="no" className="pub-footer-bottom-brand">
            SIBIJAK.
          </span>

          <p className="pub-footer-copy">
            &copy; 2026 Dinas Perumahan Rakyat dan Kawasan Permukiman Kabupaten Pamekasan
          </p>

          <div className="pub-footer-socials">
            {websiteHref ? (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer"
                className="pub-footer-social"
                aria-label="Situs resmi perangkat daerah"
              >
                <Globe size={16} strokeWidth={1.5} aria-hidden="true" />
              </a>
            ) : (
              <Link
                href="/"
                className="pub-footer-social"
                aria-label="Beranda SIBIJAK"
              >
                <Globe size={16} strokeWidth={1.5} aria-hidden="true" />
              </Link>
            )}
            <a
              href={`mailto:${email}`}
              className="pub-footer-social"
              aria-label="Kirim email resmi"
            >
              <Mail size={16} strokeWidth={1.5} aria-hidden="true" />
            </a>
            <Link
              href="/layanan?bagian=faq"
              className="pub-footer-social"
              aria-label="Tanya jawab dan bantuan"
              onClick={() => window.setTimeout(() => window.dispatchEvent(new CustomEvent("sipjaki:tab")), 0)}
            >
              <HelpCircle size={16} strokeWidth={1.5} aria-hidden="true" />
            </Link>
            <Link
              href="/login"
              className="pub-footer-social"
              aria-label="Masuk ke akun layanan"
            >
              <LogIn size={16} strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
