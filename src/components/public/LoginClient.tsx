"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { AuthBrandMotif, AuthStageBackdrop } from "@/components/AuthStageBackdrop";
import { CaptchaField } from "@/components/CaptchaField";
import { apiFetch } from "@/lib/api-client";
import { swalError } from "@/lib/swal";

export function LoginClient() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [showMfa, setShowMfa] = useState(false);
  const [captchaChallenge, setCaptchaChallenge] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [hpTrap, setHpTrap] = useState("");
  const [captchaRefreshKey, setCaptchaRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{
        user: { role: "ADMIN_DINAS" | "PUBLIK" };
      }>("/api/auth/login", {
        method: "POST",
        includePetugas: false,
        body: {
          email,
          password,
          ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
          ...(captchaChallenge
            ? { captchaToken: `${captchaChallenge}:${captchaAnswer.trim()}` }
            : {}),
          ...(hpTrap ? { hpTrap } : {}),
        },
      });
      if (res.user.role === "ADMIN_DINAS") {
        router.replace("/admin");
      } else {
        router.replace("/portal");
      }
    } catch (error) {
      const msg = (error as Error).message;
      if (msg.toLowerCase().includes("mfa") || msg.toLowerCase().includes("totp")) {
        setShowMfa(true);
      }
      setCaptchaRefreshKey((k) => k + 1);
      await swalError(msg, "Gagal Masuk");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <PublicHeader />
      <main className="auth-stage">
        <AuthStageBackdrop />

        <div className="auth-shell">
          <aside className="auth-brand-pane">
            <AuthBrandMotif />

            <div className="auth-brand-inner">
              <img
                src="/images/sibijak-logo-light.png"
                alt="SIBIJAK Kabupaten Pamekasan"
                width={1861}
                height={482}
                style={{ height: "36px", width: "auto", display: "block", objectFit: "contain", alignSelf: "flex-start" }}
              />

              <div className="auth-brand-copy">
                <h2 className="auth-brand-title">
                  Layanan Pembinaan &amp; Pengawasan Jasa Konstruksi
                </h2>
                <p className="auth-brand-desc">
                  Masuk menggunakan akun dinas atau akun rekanan yang sudah aktif untuk mengelola paket pekerjaan, pengawasan, serta layanan konstruksi daerah.
                </p>
              </div>

              <div className="auth-brand-foot">
                <ShieldCheck size={16} strokeWidth={1.5} aria-hidden="true" style={{ color: "var(--gold-bright)", flexShrink: 0 }} />
                <span>Dinas Perumahan Rakyat dan Kawasan Permukiman Kabupaten Pamekasan</span>
              </div>
            </div>
          </aside>

          <form onSubmit={handleSubmit} className="auth-form-pane">
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 600, color: "var(--ink)", letterSpacing: "-0.015em" }}>
                Masuk Akun
              </h1>
              <p style={{ margin: 0, fontSize: "13.5px", color: "var(--ink-muted)" }}>
                Masukkan email dan kata sandi Anda yang sudah terdaftar.
              </p>
            </div>

            <div>
              <label className="label" htmlFor="login-email">
                Email
              </label>
              <div className="auth-input-wrap">
                <Mail size={16} strokeWidth={1.5} className="auth-input-icon" aria-hidden="true" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  className="input auth-input"
                  placeholder="nama@instansi.go.id"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="login-pass">
                Kata Sandi
              </label>
              <div className="auth-input-wrap">
                <Lock size={16} strokeWidth={1.5} className="auth-input-icon" aria-hidden="true" />
                <input
                  id="login-pass"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="input auth-input auth-input-pass"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="auth-pass-toggle"
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                </button>
              </div>
            </div>

            {showMfa && (
              <div>
                <label className="label" htmlFor="login-mfa">
                  Kode Verifikasi (6 digit)
                </label>
                <input
                  id="login-mfa"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="input mono"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                />
                <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginTop: "4px" }}>
                  Masukkan 6 digit angka dari aplikasi autentikator Anda.
                </div>
              </div>
            )}

            <CaptchaField
              id="login-captcha"
              answer={captchaAnswer}
              onAnswerChange={setCaptchaAnswer}
              onChallengeChange={setCaptchaChallenge}
              honeypot={hpTrap}
              onHoneypotChange={setHpTrap}
              refreshSignal={captchaRefreshKey}
            />

            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy}
              style={{ width: "100%", minHeight: "44px", fontWeight: 600 }}
            >
              {busy ? "Memeriksa…" : "Masuk"}
            </button>

            <div className="auth-form-links">
              <Link href="/registrasi-rekanan">Daftar Rekanan</Link>
              <Link href="/lupa-sandi">Lupa kata sandi?</Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
