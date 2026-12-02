"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, FileCheck2, MailCheck, ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { AuthBrandMotif, AuthStageBackdrop } from "@/components/AuthStageBackdrop";
import { CaptchaField } from "@/components/CaptchaField";
import { PublicFooter } from "@/components/PublicFooter";
import { AppSelect } from "@/components/AppSelect";
import { apiFetch } from "@/lib/api-client";
import { DEFAULT_REGISTRASI_SUBJUDUL } from "@/lib/public-defaults";
import { swalError, swalSuccess } from "@/lib/swal";

export default function RegistrasiRekananPage() {
  const [namaPerusahaan, setNamaPerusahaan] = useState("");
  const [npwp, setNpwp] = useState("");
  const [nib, setNib] = useState("");
  const [alamat, setAlamat] = useState("");
  const [namaPemilik, setNamaPemilik] = useState("");
  const [email, setEmail] = useState("");
  const [telepon, setTelepon] = useState("");
  const [kualifikasi, setKualifikasi] = useState<"KECIL" | "MENENGAH" | "BESAR" | "">("");
  const [klasifikasi, setKlasifikasi] = useState("");
  const [asosiasi, setAsosiasi] = useState("");

  const [captchaChallenge, setCaptchaChallenge] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [hpTrap, setHpTrap] = useState("");
  const [captchaRefreshKey, setCaptchaRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [regSubjudul, setRegSubjudul] = useState(DEFAULT_REGISTRASI_SUBJUDUL);
  const [regPanduan, setRegPanduan] = useState("");

  useEffect(() => {
    apiFetch<{ profil?: { data_pendukung?: Record<string, unknown> | null } | null }>("/api/publik/sipjaki")
      .then((res) => {
        const dp = (res.profil?.data_pendukung ?? {}) as Record<string, unknown>;
        if (typeof dp.registrasi_subjudul === "string" && dp.registrasi_subjudul.trim()) {
          setRegSubjudul(dp.registrasi_subjudul.trim());
        }
        if (typeof dp.registrasi_panduan === "string" && dp.registrasi_panduan.trim()) {
          setRegPanduan(dp.registrasi_panduan.trim());
        }
      })
      .catch(() => undefined);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!kualifikasi || !klasifikasi || !asosiasi) {
      await swalError("Pilih Kualifikasi, Klasifikasi, dan Asosiasi.");
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/api/auth/register-rekanan", {
        method: "POST",
        includePetugas: false,
        body: {
          nama_perusahaan: namaPerusahaan,
          npwp,
          nib,
          alamat,
          nama_pemilik: namaPemilik,
          email,
          telepon,
          kualifikasi,
          klasifikasi,
          asosiasi,
          ...(captchaChallenge
            ? { captchaToken: `${captchaChallenge}:${captchaAnswer.trim()}` }
            : {}),
          ...(hpTrap ? { hpTrap } : {}),
        },
      });
      setDone(true);
      await swalSuccess("Pendaftaran berhasil dikirim.");
    } catch (err) {
      await swalError((err as Error).message, "Gagal Mendaftar");
      setCaptchaRefreshKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <PublicHeader />
      <main className="auth-stage auth-stage-reg">
        <AuthStageBackdrop />

        <div className="reg-shell">
          <aside className="auth-brand-pane reg-brand-pane">
            <AuthBrandMotif />

            <div className="auth-brand-inner">
              <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                <img
                  src="/images/sibijak-logo-light.png"
                  alt="SIBIJAK Kabupaten Pamekasan"
                  width={1861}
                  height={482}
                  style={{ height: "32px", width: "auto", display: "block", objectFit: "contain", alignSelf: "flex-start" }}
                />

                <div className="auth-brand-copy">
                  <h2 className="auth-brand-title">Akun Rekanan</h2>
                  <p className="auth-brand-desc">{regSubjudul}</p>
                </div>

                <ul className="reg-guide-list">
                  <li>
                    <Building2 size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>Siapkan NPWP, NIB, &amp; kontak</span>
                  </li>
                  <li>
                    <FileCheck2 size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>Verifikasi Admin Dinas</span>
                  </li>
                  <li>
                    <MailCheck size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>Akses dikirim ke email terdaftar</span>
                  </li>
                </ul>

                {regPanduan && (
                  <div className="reg-custom-note">
                    <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{regPanduan}</p>
                  </div>
                )}
              </div>

              <div className="auth-brand-foot">
                <ShieldCheck size={15} strokeWidth={1.5} aria-hidden="true" style={{ color: "var(--gold-bright)", flexShrink: 0 }} />
                <span>DPRKP Kabupaten Pamekasan</span>
              </div>
            </div>
          </aside>

          <div className="reg-form-pane">
            {done ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px", alignItems: "flex-start", margin: "auto 0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "var(--ok-fg)" }}>
                  <CheckCircle2 size={24} strokeWidth={1.75} />
                  <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 600 }}>
                    Pendaftaran Terkirim
                  </h1>
                </div>
                <p style={{ margin: 0, fontSize: "14px", color: "var(--ink-secondary)", lineHeight: 1.65 }}>
                  Permohonan akun sedang diverifikasi Admin Dinas. Informasi akun akan dikirim ke <strong>{email}</strong>.
                </p>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <Link href="/" className="btn btn-primary btn-sm">Beranda</Link>
                  <Link href="/login" className="btn btn-secondary btn-sm">Masuk</Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: "2px" }}>
                  <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 600, color: "var(--ink)", letterSpacing: "-0.015em" }}>
                    Registrasi Rekanan
                  </h1>
                  <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                    * wajib diisi
                  </span>
                </div>

                <div>
                  <label className="label" htmlFor="reg-nama">Nama Perusahaan *</label>
                  <input
                    id="reg-nama"
                    className="input"
                    placeholder="PT / CV ..."
                    required
                    value={namaPerusahaan}
                    onChange={(e) => setNamaPerusahaan(e.target.value)}
                  />
                </div>

                <div className="grid-2">
                  <div>
                    <label className="label" htmlFor="reg-npwp">NPWP *</label>
                    <input
                      id="reg-npwp"
                      className="input mono"
                      placeholder="Nomor NPWP"
                      required
                      minLength={10}
                      value={npwp}
                      onChange={(e) => setNpwp(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-nib">NIB *</label>
                    <input
                      id="reg-nib"
                      className="input mono"
                      placeholder="Nomor NIB"
                      required
                      minLength={5}
                      value={nib}
                      onChange={(e) => setNib(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="reg-alamat">Alamat *</label>
                  <input
                    id="reg-alamat"
                    className="input"
                    placeholder="Alamat kantor"
                    required
                    minLength={5}
                    value={alamat}
                    onChange={(e) => setAlamat(e.target.value)}
                  />
                </div>

                <div className="grid-3">
                  <div>
                    <label className="label" htmlFor="reg-pemilik">Pemilik / Direktur *</label>
                    <input
                      id="reg-pemilik"
                      className="input"
                      placeholder="Nama lengkap"
                      required
                      value={namaPemilik}
                      onChange={(e) => setNamaPemilik(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-email">Email *</label>
                    <input
                      id="reg-email"
                      type="email"
                      className="input"
                      placeholder="nama@perusahaan.co.id"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-telp">No. Telepon *</label>
                    <input
                      id="reg-telp"
                      type="tel"
                      className="input mono"
                      placeholder="08..."
                      required
                      minLength={6}
                      value={telepon}
                      onChange={(e) => setTelepon(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid-3">
                  <div>
                    <label className="label" htmlFor="reg-kual">Kualifikasi *</label>
                    <AppSelect
                      id="reg-kual"
                      required
                      value={kualifikasi}
                      onChange={(e) => setKualifikasi(e.target.value as "KECIL" | "MENENGAH" | "BESAR" | "")}
                    >
                      <option value="">Pilih</option>
                      <option value="KECIL">Kecil</option>
                      <option value="MENENGAH">Menengah</option>
                      <option value="BESAR">Besar</option>
                    </AppSelect>
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-klas">Klasifikasi *</label>
                    <AppSelect id="reg-klas" required value={klasifikasi} onChange={(e) => setKlasifikasi(e.target.value)}>
                      <option value="">Pilih</option>
                      <option value="Bangunan Gedung">Bangunan Gedung</option>
                      <option value="Bangunan Sipil">Bangunan Sipil</option>
                      <option value="Mekanikal">Mekanikal</option>
                      <option value="Elektrikal">Elektrikal</option>
                      <option value="Tata Lingkungan">Tata Lingkungan</option>
                    </AppSelect>
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-aso">Asosiasi *</label>
                    <AppSelect id="reg-aso" required value={asosiasi} onChange={(e) => setAsosiasi(e.target.value)}>
                      <option value="">Pilih</option>
                      <option value="GAPENSI">GAPENSI</option>
                      <option value="ASPEKINDO">ASPEKINDO</option>
                      <option value="AKLI">AKLI</option>
                      <option value="INKINDO">INKINDO</option>
                      <option value="AKI">AKI</option>
                      <option value="GAPEKSINDO">GAPEKSINDO</option>
                      <option value="GABPEKNAS">GABPEKNAS</option>
                      <option value="Lainnya">Lainnya</option>
                    </AppSelect>
                  </div>
                </div>

                <CaptchaField
                  id="reg-cap"
                  compact
                  answer={captchaAnswer}
                  onAnswerChange={setCaptchaAnswer}
                  onChallengeChange={setCaptchaChallenge}
                  honeypot={hpTrap}
                  onHoneypotChange={setHpTrap}
                  refreshSignal={captchaRefreshKey}
                />

                <div className="auth-form-links" style={{ paddingTop: "2px" }}>
                  <Link href="/login">Sudah punya akun? Masuk</Link>
                  <button type="submit" className="btn btn-primary" disabled={busy} style={{ minWidth: "160px", fontWeight: 600 }}>
                    {busy ? "Memproses..." : "Daftar"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
