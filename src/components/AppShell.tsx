"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Database,
  FileCheck2,
  FolderKanban,
  GraduationCap,
  HardHat,
  KeyRound,
  Landmark,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  Menu,
  Newspaper,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
  Target,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AppSelect } from "@/components/AppSelect";
import {
  apiFetch,
  getActivePetugasId,
  setActivePetugasId,
} from "@/lib/api-client";

export function PublicHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [mobileGroup, setMobileGroup] = useState<string | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  type PubMenuItem =
    | { label: string; href: string; children?: undefined }
    | {
        label: string;
        matchPaths: string[];
        children: Array<{ label: string; href: string }>;
      };

  const navItems: PubMenuItem[] = [
    { label: "Beranda", href: "/" },
    {
      label: "Profil",
      matchPaths: ["/profil"],
      children: [
        { label: "Rencana Strategis", href: "/profil?bagian=renstra" },
        { label: "Tugas & Fungsi", href: "/profil?bagian=tupoksi" },
        { label: "Struktur Organisasi", href: "/profil?bagian=struktur" },
      ],
    },
    {
      label: "Layanan",
      matchPaths: ["/layanan"],
      children: [
        { label: "Tentang SIBIJAK", href: "/layanan?bagian=sekilas" },
        { label: "Tanya Jawab", href: "/layanan?bagian=faq" },
      ],
    },
    {
      label: "Anti Suap",
      matchPaths: ["/smap"],
      children: [
        { label: "Kode Etik dan Perilaku", href: "/smap?bagian=kode-etik" },
        { label: "Komitmen Integritas", href: "/smap?bagian=integritas" },
        { label: "Kebijakan Anti Penyuapan", href: "/smap?bagian=anti-suap" },
      ],
    },
    { label: "Berita", href: "/berita" },
    { label: "Peraturan", href: "/peraturan" },
    {
      label: "Data Konstruksi",
      matchPaths: ["/data-jakon"],
      children: [
        { label: "Perangkat Daerah", href: "/data-jakon?tab=opd" },
        { label: "Paket Pekerjaan", href: "/data-jakon?tab=paket" },
        { label: "Penyedia & Tenaga Kerja", href: "/data-jakon?tab=badan-usaha" },
      ],
    },
    {
      label: "Pelatihan",
      matchPaths: ["/pelatihan-publik"],
      children: [
        { label: "Tenaga Ahli", href: "/pelatihan-publik?kategori=ahli" },
        { label: "Tenaga Terampil", href: "/pelatihan-publik?kategori=terampil" },
      ],
    },
    {
      label: "Pengawasan",
      matchPaths: ["/pengawasan-publik"],
      children: [{ label: "Keselamatan Kerja", href: "/pengawasan-publik" }],
    },
    { label: "Daftar Rekanan", href: "/registrasi-rekanan" },
  ];

  useEffect(() => {
    setOpen(false);
    setOpenGroup(null);
  }, [pathname]);

  const closeTimerRef = useRef<number | null>(null);

  function cancelCloseDropdown() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleDropdownEnter(label: string) {
    cancelCloseDropdown();
    setOpenGroup(label);
  }

  function handleDropdownLeave(label: string) {
    cancelCloseDropdown();
    closeTimerRef.current = window.setTimeout(() => {
      setOpenGroup((prev) => (prev === label ? null : prev));
      closeTimerRef.current = null;
    }, 180);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setOpenGroup(null);
      }
    }
    function onDocMouseDown(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroup(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onDocMouseDown);
    return () => {
      cancelCloseDropdown();
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onDocMouseDown);
    };
  }, []);

  return (
    <header
      style={{
        background: "var(--nav-bg)",
        color: "var(--nav-ink)",
        borderBottom: "1px solid var(--nav-border)",
        position: "sticky",
        top: 0,
        zIndex: 30,
      }}
    >
      <div
        style={{
          maxWidth: "1240px",
          margin: "0 auto",
          padding: "0 24px",
          height: "56px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <Link
          href="/"
          aria-label="Beranda SIBIJAK Kabupaten Pamekasan"
          style={{
            display: "flex",
            alignItems: "center",
            color: "var(--nav-ink)",
            textDecoration: "none",
            flexShrink: 0,
          }}
        >
          <SibijakLogo size="header" />
        </Link>

        <nav ref={navRef} aria-label="Navigasi publik" className="pub-nav-desktop">
          {navItems.map((item) => {
            if (!item.children) {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`pub-nav-trigger ${active ? "active" : ""}`}
                >
                  {item.label}
                </Link>
              );
            }
            const isOpen = openGroup === item.label;
            const active = item.matchPaths.some((p) => pathname.startsWith(p));
            return (
              <div
                key={item.label}
                className="pub-dropdown-wrap"
                onMouseEnter={() => handleDropdownEnter(item.label)}
                onMouseLeave={() => handleDropdownLeave(item.label)}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  className={`pub-nav-trigger ${active ? "active" : ""}`}
                  onClick={() => {
                    cancelCloseDropdown();
                    setOpenGroup((prev) => (prev === item.label ? null : item.label));
                  }}
                >
                  <span>{item.label}</span>
                  <ChevronDown size={13} strokeWidth={1.75} aria-hidden="true" />
                </button>
                {isOpen && (
                  <div className="pub-dropdown">
                    {item.children.map((ch) => (
                      <Link
                        key={ch.href}
                        href={ch.href}
                        className="pub-dropdown-item"
                        onClick={() => {
                          setOpenGroup(null);
                          window.setTimeout(() => window.dispatchEvent(new CustomEvent("sipjaki:tab")), 0);
                        }}
                      >
                        {ch.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
          <Link href="/login" className="btn btn-gold btn-sm" style={{ minHeight: "34px" }}>
            Masuk
          </Link>
          <button
            type="button"
            className="btn topbar-icon-btn btn-sm pub-mobile-toggle"
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={16} strokeWidth={1.5} aria-hidden="true" /> : <Menu size={16} strokeWidth={1.5} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open && (
        <div
          style={{
            padding: "12px 24px 16px",
            borderTop: "1px solid var(--nav-border)",
            background: "var(--nav-bg)",
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            maxHeight: "calc(100vh - 56px)",
            overflowY: "auto",
          }}
        >
          {navItems.map((item) => {
            if (!item.children) {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  style={{
                    padding: "8px 4px",
                    fontSize: "14px",
                    fontWeight: active ? 600 : 400,
                    color: active ? "var(--gold-bright)" : "var(--nav-ink-muted)",
                  }}
                >
                  {item.label}
                </Link>
              );
            }
            const expanded = mobileGroup === item.label;
            return (
              <div key={item.label} style={{ display: "flex", flexDirection: "column" }}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setMobileGroup((prev) => (prev === item.label ? null : item.label))}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "8px 4px",
                    background: "transparent",
                    border: "none",
                    fontFamily: "inherit",
                    fontSize: "14px",
                    fontWeight: 500,
                    color: "var(--nav-ink)",
                    cursor: "pointer",
                  }}
                >
                  <span>{item.label}</span>
                  <ChevronDown
                    size={15}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    style={{ transform: expanded ? "rotate(180deg)" : undefined }}
                  />
                </button>
                {expanded && (
                  <div style={{ display: "flex", flexDirection: "column", paddingLeft: "12px", paddingBottom: "4px", gap: "4px" }}>
                    {item.children.map((ch) => (
                      <Link
                        key={ch.href}
                        href={ch.href}
                        onClick={() => {
                          setOpen(false);
                          window.setTimeout(() => window.dispatchEvent(new CustomEvent("sipjaki:tab")), 0);
                        }}
                        style={{ padding: "6px 4px", fontSize: "13px", color: "var(--nav-ink-muted)" }}
                      >
                        {ch.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </header>
  );
}

function SibijakLogo({ size = "header" }: { size?: "header" | "sidebar" }) {
  const height = size === "header" ? 30 : 34;
  return (
    <img
      src="/images/sibijak-logo-light.png"
      alt="SIBIJAK Kabupaten Pamekasan"
      width={1861}
      height={482}
      style={{
        height: `${height}px`,
        width: "auto",
        display: "block",
        objectFit: "contain",
      }}
    />
  );
}

function SibijakMark() {
  return (
    <img
      src="/images/sibijak-mark.png"
      alt="SIBIJAK"
      width={128}
      height={128}
      style={{
        width: "28px",
        height: "28px",
        display: "block",
        objectFit: "contain",
        flexShrink: 0,
      }}
    />
  );
}

function SidebarBlueprintMotif() {
  return (
    <svg
      className="sidebar-motif"
      viewBox="0 0 264 196"
      fill="none"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sb-wave-fill" x1="0" y1="138" x2="264" y2="196" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.26" />
          <stop offset="60%" stopColor="#1e3a8a" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id="sb-arch-fade" x1="160" y1="36" x2="160" y2="178" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      {/* Motif bidang SIBIJAK / Bina Konstruksi: jembatan lengkung modern, rangka baja & elevasi gedung */}
      <g stroke="url(#sb-arch-fade)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
        {/* Garis bantu grid blueprint halus */}
        <path d="M58 58H248" strokeDasharray="3 4" opacity="0.35" />
        <path d="M126 44V162M206 44V162" strokeDasharray="3 4" opacity="0.30" />

        {/* Gedung konstruksi modern bertingkat halus (tengah-kiri) */}
        <rect x="66" y="106" width="44" height="58" rx="3" fill="rgba(148, 179, 219, 0.045)" />
        <path d="M74 118H102M74 128H102M74 138H102M88 106V164" opacity="0.6" />
        <path d="M76 106V98H100V106" opacity="0.65" />

        {/* Pilon jembatan & bentang kabel penahan (kanan) - bidang infrastruktur SIBIJAK */}
        <path d="M110 156C146 138 206 138 254 156" strokeWidth="1.25" opacity="0.7" />
        <path d="M126 149V76M206 140V68" strokeWidth="1.35" opacity="0.75" />
        <path d="M122 76H130M202 68H210" opacity="0.7" />
        {/* Kabel suspensi halus */}
        <path d="M126 80L100 152M126 88L114 150M126 80L154 143M126 90L142 145" opacity="0.48" />
        <path d="M206 72L172 141M206 82L186 141M206 72L240 150M206 84L226 146" opacity="0.48" />

        {/* Gelagar lengkung bawah jembatan */}
        <path d="M126 149Q166 126 206 140" opacity="0.62" />
        <circle cx="126" cy="76" r="2.2" fill="#93c5fd" fillOpacity="0.35" />
        <circle cx="206" cy="68" r="2.2" fill="#93c5fd" fillOpacity="0.35" />
      </g>

      {/* Lengkungan biru lembut di bagian bawah sebagai bingkai widget cuaca */}
      <path
        d="M-8 124C58 106 142 138 222 182L268 202H-8Z"
        fill="url(#sb-wave-fill)"
      />
      <path
        d="M-8 124C58 106 142 138 222 182C238 190 254 196 268 200"
        stroke="#2563eb"
        strokeWidth="2"
        opacity="0.72"
      />
      <path
        d="M-8 138C48 122 126 154 202 197"
        stroke="#60a5fa"
        strokeWidth="1.15"
        opacity="0.42"
      />
    </svg>
  );
}

function SidebarFacetBackdrop() {
  return (
    <svg
      className="sidebar-facet-bg"
      viewBox="0 0 264 900"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <polygon points="0,0 264,0 264,230 0,390" fill="rgba(255, 255, 255, 0.025)" />
      <polygon points="120,0 264,0 264,340 48,170" fill="rgba(59, 130, 246, 0.035)" />
      <polygon points="0,330 264,190 264,560 0,680" fill="rgba(148, 179, 219, 0.018)" />
      <polygon points="85,480 264,390 264,780 18,690" fill="rgba(30, 58, 138, 0.05)" />
    </svg>
  );
}

function HeaderArchitecturalMotif() {
  return (
    <>
      <svg
        width="100%"
        height="64"
        viewBox="0 0 1200 64"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
        style={{ position: "absolute", inset: 0 }}
      >
        <defs>
          <linearGradient id="hdr-wave-1" x1="0" y1="0" x2="1200" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#dbeafe" stopOpacity="0" />
            <stop offset="55%" stopColor="#dbeafe" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#bfdbfe" stopOpacity="0.34" />
          </linearGradient>
        </defs>
        <path d="M420 64C580 34 780 18 1200 44V64H420Z" fill="url(#hdr-wave-1)" />
        <path d="M520 64C720 42 920 26 1200 18V64H520Z" fill="rgba(226, 232, 240, 0.24)" />
      </svg>

      <svg
        width="220"
        height="64"
        viewBox="0 0 240 64"
        fill="none"
        aria-hidden="true"
        className="topbar-motif-detail"
        style={{ position: "absolute", right: "200px", bottom: 0 }}
      >
        <defs>
          <linearGradient id="hdr-bina-stroke" x1="0" y1="32" x2="240" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#64748b" stopOpacity="0" />
            <stop offset="28%" stopColor="#64748b" stopOpacity="0.22" />
            <stop offset="72%" stopColor="#1e40af" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1e40af" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hdr-bina-fill" x1="120" y1="12" x2="120" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        <g stroke="url(#hdr-bina-stroke)" strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 18H222" strokeDasharray="3 4" strokeOpacity="0.55" />
          <path d="M58 10V64M148 10V64" strokeDasharray="2 4" strokeOpacity="0.45" />
          <rect x="42" y="28" width="32" height="36" rx="2.5" fill="url(#hdr-bina-fill)" />
          <path d="M48 36H68M48 43H68M48 50H68M58 28V64" strokeOpacity="0.7" />
          <rect x="78" y="36" width="22" height="28" rx="2" fill="url(#hdr-bina-fill)" />
          <path d="M83 44H95M83 51H95" strokeOpacity="0.65" />
          <path d="M104 54C132 45 174 45 212 54" strokeWidth="1.2" />
          <path d="M128 50V17M176 49V19" strokeWidth="1.25" />
          <path d="M128 19L108 52M128 24L118 50M128 19L148 48M128 25L139 48" strokeOpacity="0.65" />
          <path d="M176 21L155 48M176 26L166 48M176 21L198 51M176 27L188 50" strokeOpacity="0.65" />
          <path d="M128 49Q152 37 176 49" strokeOpacity="0.7" />
        </g>
      </svg>
    </>
  );
}

interface SessionInfo {
  userId: string;
  role: "ADMIN_DINAS" | "PUBLIK";
  pemohonId: string | null;
  statusAkun?: string;
  statusVerifikasiPemohon: string | null;
  email: string;
}

function HeaderProfileMenu({
  session,
  onLogout,
  petugasOptions,
  selectedPetugas,
  onSelectPetugas,
}: {
  session: SessionInfo;
  onLogout: () => void;
  petugasOptions?: Array<{ value: string; label: string }>;
  selectedPetugas?: string;
  onSelectPetugas?: (id: string) => void;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.(".sipjaki-select__menu, .sipjaki-select__menu-portal")) {
        return;
      }
      if (wrapRef.current && !wrapRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const initials = session.email.slice(0, 2).toUpperCase();
  const isAdmin = session.role === "ADMIN_DINAS";
  const roleLabel = isAdmin ? "Admin Dinas" : "Rekanan / Penyedia";
  const activePetugasName = isAdmin
    ? (petugasOptions?.find((p) => p.value === selectedPetugas && p.value !== "")?.label ?? null)
    : null;
  const buttonLabel = activePetugasName ?? roleLabel;
  const profileHref = isAdmin ? "/admin/administrasi?tab=keamanan" : "/portal";

  return (
    <div ref={wrapRef} className="profile-wrap">
      <button
        type="button"
        className={isAdmin ? "profile-btn profile-btn-admin" : "profile-btn"}
        aria-expanded={open}
        aria-label="Profil akun"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="profile-avatar">{initials}</span>
        <span
          className="profile-btn-label"
          style={{
            maxWidth: "210px",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {buttonLabel}
        </span>
        <ChevronDown
          size={14}
          strokeWidth={1.75}
          className="profile-btn-chevron"
          style={{ color: "#64748b", flexShrink: 0 }}
        />
      </button>

      {open && (
        <div className="profile-popover" role="dialog" aria-label="Menu Profil">
          <div style={{ display: "flex", flexDirection: "column", gap: "2px", padding: "2px 4px" }}>
            <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)", wordBreak: "break-all" }}>
              {session.email}
            </div>
            <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
              {roleLabel}
            </div>
          </div>

          {petugasOptions && petugasOptions.length > 1 && onSelectPetugas && (
            <div style={{ display: "flex", flexDirection: "column", gap: "4px", paddingTop: "6px", borderTop: "1px solid var(--border)" }}>
              <label htmlFor="active-petugas" style={{ fontSize: "12px", color: "var(--ink-muted)", fontWeight: 500 }}>
                Petugas
              </label>
              <AppSelect
                id="active-petugas"
                aria-label="Petugas aktif"
                value={selectedPetugas ?? ""}
                onChange={(e) => onSelectPetugas(e.target.value)}
                options={petugasOptions}
              />
            </div>
          )}

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: "6px", display: "flex", flexDirection: "column", gap: "2px" }}>
            <Link
              href={profileHref}
              className="profile-menu-item"
              onClick={(e) => {
                setOpen(false);
                if (
                  session.role === "ADMIN_DINAS" &&
                  pathname === "/admin/administrasi"
                ) {
                  e.preventDefault();
                  window.history.replaceState(null, "", profileHref);
                  window.dispatchEvent(new CustomEvent("sipjaki:tab"));
                }
              }}
            >
              {isAdmin ? "Pengaturan Keamanan" : "Profil Perusahaan"}
            </Link>
            <button
              type="button"
              className="profile-menu-item profile-menu-item-danger"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
            >
              <LogOut size={14} strokeWidth={1.75} />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function useViewTransitionRef(triggerKey: string) {
  const ref = useRef<HTMLDivElement | null>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    el.classList.remove("page-enter");
    void el.offsetWidth;
    el.classList.add("page-enter");
  }, [triggerKey]);
  return ref;
}

function useSidebarCollapsed(): [boolean, React.Dispatch<React.SetStateAction<boolean>>] {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("sipjaki_sidebar_collapsed") === "1") {
        setCollapsed(true);
      }
    } catch {
      // ignore storage access errors
    }
  }, []);

  const setAndPersist: React.Dispatch<React.SetStateAction<boolean>> = (value) => {
    setCollapsed((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      try {
        window.localStorage.setItem("sipjaki_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore storage access errors
      }
      return next;
    });
  };

  return [collapsed, setAndPersist];
}

interface AdminNotifItem {
  id: string;
  kategori: string;
  judul: string;
  subjudul: string;
  href: string;
  created_at: string;
}

interface AdminNotifData {
  total: number;
  counts: {
    akun: number;
    sdm: number;
    paket: number;
    objek: number;
    simak: number;
    tindak_lanjut?: number;
  };
  routes?: {
    simak?: string;
    tindak_lanjut?: string;
  };
  items: AdminNotifItem[];
}

function AdminBellMenu({ notif }: { notif: AdminNotifData }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div ref={wrapRef} className="profile-wrap">
      <button
        type="button"
        className="header-bell-btn"
        aria-label="Notifikasi"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={19} strokeWidth={1.85} />
        {notif.total > 0 && (
          <span className="header-bell-badge">{notif.total > 99 ? "99+" : notif.total}</span>
        )}
      </button>
      {open && (
        <div
          className="profile-popover"
          role="dialog"
          aria-label="Antrean Verifikasi"
          style={{ width: "350px", maxWidth: "calc(100vw - 32px)" }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <div style={{ fontSize: "13.5px", fontWeight: 700, color: "var(--ink)" }}>
              Antrean Verifikasi
            </div>
            <span
              className="mono"
              style={{
                fontSize: "11.5px",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: "999px",
                background: notif.total > 0 ? "var(--warn-bg)" : "var(--neutral-bg)",
                color: notif.total > 0 ? "var(--warn-fg)" : "var(--neutral-fg)",
              }}
            >
              {notif.total} antrean
            </span>
          </div>

          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", fontSize: "11.5px" }}>
            {[
              { label: "Rekanan", count: notif.counts.akun, href: "/admin/administrasi?tab=akun" },
              { label: "SDM", count: notif.counts.sdm, href: "/admin/sijaki?tab=sdm" },
              { label: "Paket", count: notif.counts.paket, href: "/admin/sijaki?tab=paket" },
              { label: "Objek", count: notif.counts.objek, href: "/admin/sijaki?tab=objek" },
              { label: "Simak", count: notif.counts.simak, href: notif.routes?.simak ?? "/admin/pengawasan/usaha?tab=simak" },
              { label: "Tindak Lanjut", count: notif.counts.tindak_lanjut ?? 0, href: notif.routes?.tindak_lanjut ?? "/admin/pengawasan/usaha?tab=rekomendasi" },
            ].map((chip) => (
              <Link
                key={chip.label}
                href={chip.href}
                onClick={() => {
                  setOpen(false);
                  window.setTimeout(() => window.dispatchEvent(new CustomEvent("sipjaki:tab")), 0);
                }}
                style={{
                  padding: "3px 8px",
                  borderRadius: "6px",
                  background: chip.count > 0 ? "var(--accent-soft)" : "var(--bg)",
                  color: chip.count > 0 ? "var(--accent)" : "var(--ink-muted)",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {chip.label}: <span className="mono">{chip.count}</span>
              </Link>
            ))}
          </div>

          <div
            style={{
              maxHeight: "280px",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              borderTop: "1px solid var(--border)",
              paddingTop: "8px",
            }}
          >
            {notif.items.length === 0 ? (
              <div style={{ fontSize: "12.5px", color: "var(--ink-muted)", padding: "12px 4px", textAlign: "center" }}>
                Tidak ada antrean.
              </div>
            ) : (
              notif.items.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => {
                    setOpen(false);
                    window.setTimeout(() => window.dispatchEvent(new CustomEvent("sipjaki:tab")), 0);
                  }}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    background: "var(--bg)",
                    color: "var(--ink)",
                    textDecoration: "none",
                    border: "1px solid rgba(21, 32, 46, 0.06)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--accent)" }}>
                      {item.kategori}
                    </span>
                    <span className="mono" style={{ fontSize: "10.5px", color: "var(--ink-muted)" }}>
                      {new Date(item.created_at).toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}
                    </span>
                  </div>
                  <div style={{ fontSize: "13px", fontWeight: 600, lineHeight: 1.3 }}>{item.judul}</div>
                  <div style={{ fontSize: "11.5px", color: "var(--ink-secondary)", lineHeight: 1.3 }}>
                    {item.subjudul}
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [petugasList, setPetugasList] = useState<
    Array<{ id: string; nama: string; jabatan: string; aktif: boolean }>
  >([]);
  const [selectedPetugas, setSelectedPetugas] = useState<string>("");
  const [currentTab, setCurrentTab] = useState<string>("");
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [notif, setNotif] = useState<AdminNotifData>({
    total: 0,
    counts: { akun: 0, sdm: 0, paket: 0, objek: 0, simak: 0 },
    items: [],
  });
  const contentRef = useViewTransitionRef(`${pathname}|${currentTab}`);

  useEffect(() => {
    const syncTab = () => {
      setCurrentTab(new URLSearchParams(window.location.search).get("tab") ?? "");
    };
    syncTab();
    window.addEventListener("popstate", syncTab);
    window.addEventListener("sipjaki:tab", syncTab);
    return () => {
      window.removeEventListener("popstate", syncTab);
      window.removeEventListener("sipjaki:tab", syncTab);
    };
  }, [pathname]);

  useEffect(() => {
    if (pathname.startsWith("/admin/pengawasan/")) {
      setExpandedParents({ [pathname]: true });
    } else if (pathname.startsWith("/admin/sijaki")) {
      setExpandedParents({ "/admin/sijaki": true });
    } else if (pathname.startsWith("/admin/publikasi")) {
      setExpandedParents({ "/admin/publikasi": true });
    } else if (pathname.startsWith("/admin/pelatihan")) {
      setExpandedParents({ "/admin/pelatihan": true });
    } else if (pathname.startsWith("/admin/administrasi")) {
      setExpandedParents({ "/admin/administrasi": true });
    } else {
      setExpandedParents({});
    }
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sidebarOpen]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const me = await apiFetch<{ session: SessionInfo | null }>("/api/auth/me");
        if (!mounted) return;
        if (!me.session || me.session.role !== "ADMIN_DINAS") {
          router.replace("/login");
          return;
        }
        setSession(me.session);

        const petRes = await apiFetch<{
          items: Array<{ id: string; nama: string; jabatan: string; aktif: boolean }>;
        }>("/api/admin/personalia");
        if (!mounted) return;
        const aktif = petRes.items.filter((p) => p.aktif);
        setPetugasList(aktif);

        const stored = getActivePetugasId();
        if (stored && aktif.some((p) => p.id === stored)) {
          setSelectedPetugas(stored);
        } else if (aktif.length > 0) {
          setSelectedPetugas(aktif[0].id);
          setActivePetugasId(aktif[0].id);
        }

        const notifRes = await apiFetch<AdminNotifData>("/api/admin/notifikasi").catch(() => null);
        if (!mounted) return;
        if (notifRes && typeof notifRes.total === "number") {
          setNotif(notifRes);
        }
      } catch {
        router.replace("/login");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router]);

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST", includePetugas: false }).catch(
      () => undefined
    );
    router.replace("/login");
  }

  type NavChild = { tab: string; label: string; Icon: typeof LayoutDashboard };
  type NavItem = {
    href: string;
    label: string;
    Icon: typeof LayoutDashboard;
    defaultTab?: string;
    children?: NavChild[];
  };

  const pengawasanChildren: NavChild[] = [
    { tab: "perencanaan", label: "Perencanaan Pengawasan", Icon: CalendarRange },
    { tab: "simak", label: "Pelaksanaan Pengawasan", Icon: ClipboardList },
    { tab: "rekomendasi", label: "Rekomendasi & Tindak Lanjut", Icon: ListChecks },
    { tab: "pelaporan", label: "Pelaporan Pengawasan", Icon: FileCheck2 },
  ];

  const navGroups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: "Ringkasan",
      items: [
        { href: "/admin", label: "Beranda", Icon: LayoutDashboard },
      ],
    },
    {
      title: "Pengawasan",
      items: [
        {
          href: "/admin/pengawasan/usaha",
          label: "Tertib Usaha Jasa Konstruksi",
          Icon: BriefcaseBusiness,
          defaultTab: "perencanaan",
          children: pengawasanChildren,
        },
        {
          href: "/admin/pengawasan/penyelenggaraan",
          label: "Tertib Penyelenggaraan Jasa Konstruksi",
          Icon: HardHat,
          defaultTab: "perencanaan",
          children: pengawasanChildren,
        },
        {
          href: "/admin/pengawasan/pemanfaatan",
          label: "Tertib Pemanfaatan Produk Konstruksi",
          Icon: Building2,
          defaultTab: "perencanaan",
          children: pengawasanChildren,
        },
      ],
    },
    {
      title: "Operasional Data",
      items: [
        {
          href: "/admin/sijaki",
          label: "Data Konstruksi (SIPJAKI)",
          Icon: Database,
          defaultTab: "paket",
          children: [
            { tab: "paket", label: "Paket Pekerjaan", Icon: FolderKanban },
            { tab: "sdm", label: "SDM & Sertifikasi", Icon: Users },
            { tab: "objek", label: "Objek Pengawasan", Icon: MapPin },
            { tab: "kecelakaan", label: "Kecelakaan Konstruksi", Icon: ShieldAlert },
          ],
        },
        {
          href: "/admin/pelatihan",
          label: "Pembinaan & Pelatihan TKK",
          Icon: GraduationCap,
          defaultTab: "perencanaan",
          children: [
            { tab: "perencanaan", label: "Perencanaan Target TKK", Icon: Target },
            { tab: "kegiatan", label: "Kegiatan & Peserta Pelatihan", Icon: Users },
            { tab: "rekap", label: "Rekapitulasi Capaian", Icon: BarChart3 },
          ],
        },
      ],
    },
    {
      title: "Publikasi & Sistem",
      items: [
        {
          href: "/admin/publikasi",
          label: "Publikasi & Profil OPD",
          Icon: Newspaper,
          defaultTab: "opd",
          children: [
            { tab: "opd", label: "Profil OPD & Beranda", Icon: Landmark },
            { tab: "halaman", label: "Halaman Layanan & SMAP", Icon: FileCheck2 },
            { tab: "berita", label: "Berita & Informasi", Icon: Newspaper },
            { tab: "peraturan", label: "Peraturan Jasa Konstruksi", Icon: Scale },
          ],
        },
        {
          href: "/admin/administrasi",
          label: "Administrasi & Pengaturan",
          Icon: SlidersHorizontal,
          defaultTab: "akun",
          children: [
            { tab: "akun", label: "Verifikasi Akun Rekanan", Icon: UserPlus },
            { tab: "personalia", label: "Petugas Pengawas", Icon: UserCheck },
            { tab: "master", label: "Tahun & Referensi Master", Icon: CalendarDays },
            { tab: "keamanan", label: "Keamanan & Kredensial", Icon: KeyRound },
          ],
        },
      ],
    },
  ];

  if (!session) {
    return (
      <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--ink-muted)" }}>
        Memuat...
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? "open" : ""}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />
      <aside className={`sidebar ${sidebarOpen ? "open" : ""} ${collapsed ? "sidebar-collapsed" : ""}`}>
        <SidebarFacetBackdrop />
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="sidebar-brand-full">
              <SibijakLogo size="sidebar" />
            </span>
            <span className="sidebar-brand-compact">
              <SibijakMark />
            </span>
          </div>
          <button
            type="button"
            className="btn topbar-icon-btn btn-sm mobile-menu-btn"
            aria-label="Tutup menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <nav aria-label="Menu Admin" className="sidebar-nav scrollbar-none">
          {navGroups.map((group, gi) => (
            <div key={group.title} className="nav-group" style={{ marginTop: gi === 0 ? 0 : "16px" }}>
              <div
                className="nav-group-title"
                style={{
                  fontSize: "11.5px",
                  fontWeight: 500,
                  color: "#6e829c",
                  padding: "0 12px 6px",
                }}
              >
                {group.title}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                {group.items.map((item) => {
                  const active =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname.startsWith(item.href);
                  const Icon = item.Icon;

                  if (!item.children || item.children.length === 0) {
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={collapsed ? item.label : undefined}
                        className={`nav-link ${active ? "active" : ""}`}
                        onClick={() => setSidebarOpen(false)}
                      >
                        <span className="nav-icon" aria-hidden="true">
                          <Icon size={16} strokeWidth={1.5} />
                        </span>
                        <span className="nav-label">{item.label}</span>
                      </Link>
                    );
                  }

                  const isExpanded = Boolean(expandedParents[item.href]);
                  const activeTabForParent = active
                    ? currentTab || item.defaultTab || item.children[0].tab
                    : "";

                  return (
                    <div key={item.href}>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        title={collapsed ? item.label : undefined}
                        className={`nav-parent-btn ${active ? "active" : ""}`}
                        onClick={() => {
                          const targetTab = item.defaultTab ?? item.children?.[0]?.tab;
                          const targetHref = targetTab ? `${item.href}?tab=${targetTab}` : item.href;
                          if (collapsed) {
                            setSidebarOpen(false);
                            router.push(targetHref);
                            return;
                          }
                          if (!active) {
                            setSidebarOpen(false);
                            setExpandedParents({ [item.href]: true });
                            router.push(targetHref);
                            return;
                          }
                          setExpandedParents((prev) =>
                            prev[item.href] ? {} : { [item.href]: true }
                          );
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                          <span className="nav-icon" aria-hidden="true">
                            <Icon size={16} strokeWidth={1.5} />
                          </span>
                          <span className="nav-label">{item.label}</span>
                        </span>
                        <ChevronRight
                          size={15}
                          strokeWidth={1.5}
                          className={`nav-chevron ${isExpanded ? "open" : ""}`}
                        />
                      </button>

                      <div
                        className={`nav-accordion ${isExpanded ? "open" : ""}`}
                        aria-hidden={!isExpanded}
                      >
                        <div className="nav-accordion-inner">
                          <div className="nav-children">
                            {item.children.map((child) => {
                              const childHref = `${item.href}?tab=${child.tab}`;
                              const childActive =
                                active && activeTabForParent === child.tab;
                              const ChildIcon = child.Icon;
                              return (
                                <Link
                                  key={childHref}
                                  href={childHref}
                                  tabIndex={isExpanded ? 0 : -1}
                                  className={`nav-child-link ${childActive ? "active" : ""}`}
                                  onClick={(e) => {
                                    setSidebarOpen(false);
                                    if (pathname === item.href) {
                                      e.preventDefault();
                                      window.history.replaceState(null, "", childHref);
                                      setCurrentTab(child.tab);
                                      window.dispatchEvent(new CustomEvent("sipjaki:tab"));
                                    } else {
                                      setCurrentTab(child.tab);
                                    }
                                  }}
                                >
                                  <ChildIcon size={14} strokeWidth={1.45} className="nav-child-icon" aria-hidden="true" />
                                  <span>{child.label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <SidebarBlueprintMotif />
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div className="topbar-bg-motif" aria-hidden="true">
            <HeaderArchitecturalMotif />
          </div>
          <div className="topbar-inner">
            <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
              <button
                type="button"
                className="header-toggle-btn"
                aria-label="Toggle menu sidebar"
                onClick={() => {
                  if (typeof window !== "undefined" && window.matchMedia("(max-width: 960px)").matches) {
                    setSidebarOpen((v) => !v);
                  } else {
                    setCollapsed((c) => !c);
                  }
                }}
              >
                <Menu size={18} strokeWidth={1.85} />
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <HeaderProfileMenu
                session={session}
                onLogout={handleLogout}
                petugasOptions={
                  petugasList.length === 0
                    ? [{ value: "", label: "Belum ada petugas" }]
                    : petugasList.map((p) => ({ value: p.id, label: p.nama }))
                }
                selectedPetugas={selectedPetugas}
                onSelectPetugas={(id) => {
                  setSelectedPetugas(id);
                  setActivePetugasId(id);
                }}
              />
              <AdminBellMenu notif={notif} />
            </div>
          </div>
        </header>

        <main className="page-content">
          <div ref={contentRef} className="page-content-inner page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const contentRef = useViewTransitionRef(pathname);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const me = await apiFetch<{ session: SessionInfo | null }>("/api/auth/me");
        if (!mounted) return;
        if (!me.session || me.session.role !== "PUBLIK") {
          router.replace("/login");
          return;
        }
        setSession(me.session);
      } catch {
        if (mounted) router.replace("/login");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router]);

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST", includePetugas: false }).catch(() => undefined);
    router.replace("/login");
  }

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sidebarOpen]);

  const portalNav = [
    { href: "/portal", label: "Profil Usaha", Icon: UserCog },
    { href: "/portal/sdm", label: "SDM & Sertifikasi", Icon: GraduationCap },
    { href: "/portal/paket", label: "Paket Pekerjaan", Icon: FolderKanban },
    { href: "/portal/simak", label: "Daftar Simak", Icon: ClipboardList },
    { href: "/portal/tindak-lanjut", label: "Tindak Lanjut", Icon: ListChecks },
  ];

  if (!session) {
    return (
      <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--ink-muted)" }}>
        Memuat...
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? "open" : ""}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />
      <aside className={`sidebar ${sidebarOpen ? "open" : ""} ${collapsed ? "sidebar-collapsed" : ""}`}>
        <SidebarFacetBackdrop />
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="sidebar-brand-full">
              <SibijakLogo size="sidebar" />
            </span>
            <span className="sidebar-brand-compact">
              <SibijakMark />
            </span>
          </div>
          <button
            type="button"
            className="btn topbar-icon-btn btn-sm mobile-menu-btn"
            aria-label="Tutup menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <nav aria-label="Menu Rekanan" className="sidebar-nav scrollbar-none">
          <div className="nav-group">
            <div
              className="nav-group-title"
              style={{
                fontSize: "11.5px",
                fontWeight: 500,
                color: "#6e829c",
                padding: "0 12px 6px",
              }}
            >
              Layanan Rekanan
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
              {portalNav.map((item) => {
                const active = item.href === "/portal" ? pathname === "/portal" : pathname.startsWith(item.href);
                const Icon = item.Icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={`nav-link ${active ? "active" : ""}`}
                    onClick={() => setSidebarOpen(false)}
                  >
                    <span className="nav-icon" aria-hidden="true">
                      <Icon size={16} strokeWidth={1.5} />
                    </span>
                    <span className="nav-label">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </nav>
        <SidebarBlueprintMotif />
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div className="topbar-bg-motif" aria-hidden="true">
            <HeaderArchitecturalMotif />
          </div>
          <div className="topbar-inner">
            <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
              <button
                type="button"
                className="header-toggle-btn"
                aria-label="Toggle menu sidebar"
                onClick={() => {
                  if (typeof window !== "undefined" && window.matchMedia("(max-width: 960px)").matches) {
                    setSidebarOpen((v) => !v);
                  } else {
                    setCollapsed((c) => !c);
                  }
                }}
              >
                <Menu size={18} strokeWidth={1.85} />
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <HeaderProfileMenu session={session} onLogout={handleLogout} />
            </div>
          </div>
        </header>

        <main className="page-content">
          <div ref={contentRef} className="page-content-inner page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
