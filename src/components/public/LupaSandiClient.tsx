"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { PublicHeader } from "@/components/AppShell";
import { AuthBrandMotif, AuthStageBackdrop } from "@/components/AuthStageBackdrop";
import { CaptchaField } from "@/components/CaptchaField";
import { apiFetch } from "@/lib/api-client";
import { swalError, swalSuccess } from "@/lib/swal";

export function LupaSandiClient() {
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [captchaChallenge, setCaptchaChallenge] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [hpTrap, setHpTrap] = useState("");
  const [captchaRefreshKey, setCaptchaRefreshKey] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tokenParam = new URLSearchParams(window.location.search).get("token")?.trim();
    if (tokenParam) {
      setToken(tokenParam);
      setStep(2);
    }
  }, []);

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string; devResetToken?: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          includePetugas: false,
          body: {
            email: email.trim(),
            ...(captchaChallenge
              ? { captchaToken: `${captchaChallenge}:${captchaAnswer.trim()}` }
              : {}),
            ...(hpTrap ? { hpTrap } : {}),
          },
        }
      );
      if (res.devResetToken) {
        setToken(res.devResetToken);
      }
      setStep(2);
      await swalSuccess(res.message);
    } catch (error) {
      await swalError((error as Error).message, "Gagal Mengirim Permintaan");
      setCaptchaRefreshKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  async function applyReset(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      await swalError("Konfirmasi kata sandi baru belum cocok.", "Periksa Kata Sandi");
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/api/auth/reset-password", {
        method: "POST",
        includePetugas: false,
        body: { token: token.trim(), newPassword },
      });
      setToken("");
      setNewPassword("");
      setConfirmPassword("");
      setDone(true);
      await swalSuccess("Kata sandi Anda sudah diperbarui. Silakan masuk kembali.");
    } catch (error) {
      await swalError((error as Error).message, "Gagal Mengatur Ulang");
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
              <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                <img
                  src="/images/sibijak-logo-light.png"
                  alt="SIBIJAK Kabupaten Pamekasan"
                  width={1861}
                  height={482}
                  style={{
                    height: "36px",
                    width: "auto",
                    display: "block",
                    objectFit: "contain",
                    alignSelf: "flex-start",
                  }}
                />

                <div className="auth-brand-copy">
                  <h2 className="auth-brand-title">Pemulihan Akses Akun</h2>
                  <p className="auth-brand-desc">
                    Atur ulang kata sandi akun dinas maupun akun rekanan Anda menggunakan kode verifikasi sekali pakai.
                  </p>
                </div>

                <ul className="reg-guide-list">
                  <li>
                    <Mail size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>Masukkan alamat email yang terdaftar</span>
                  </li>
                  <li>
                    <KeyRound size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>Gunakan kode pemulihan sebelum 1 jam</span>
                  </li>
                  <li>
                    <Lock size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>Buat kata sandi baru yang mudah Anda ingat</span>
                  </li>
                </ul>
              </div>

              <div className="auth-brand-foot">
                <ShieldCheck
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  style={{ color: "var(--gold-bright)", flexShrink: 0 }}
                />
                <span>Dinas Perumahan Rakyat dan Kawasan Permukiman Kabupaten Pamekasan</span>
              </div>
            </div>
          </aside>

          <div className="auth-form-pane">
            {done ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                  alignItems: "flex-start",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    color: "var(--ok-fg)",
                  }}
                >
                  <CheckCircle2 size={24} strokeWidth={1.75} aria-hidden="true" />
                  <h1
                    style={{
                      margin: 0,
                      fontSize: "21px",
                      fontWeight: 600,
                      color: "var(--ink)",
                      letterSpacing: "-0.015em",
                    }}
                  >
                    Kata Sandi Diperbarui
                  </h1>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: "14px",
                    color: "var(--ink-secondary)",
                    lineHeight: 1.65,
                  }}
                >
                  Kata sandi Anda sudah berhasil diganti. Demi keamanan akun, silakan masuk kembali menggunakan kata sandi baru.
                </p>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", width: "100%", paddingTop: "4px" }}>
                  <Link
                    href="/login"
                    className="btn btn-primary"
                    style={{ minHeight: "42px", fontWeight: 600 }}
                  >
                    Masuk Sekarang
                  </Link>
                  <Link href="/" className="btn btn-secondary" style={{ minHeight: "42px" }}>
                    Beranda
                  </Link>
                </div>
              </div>
            ) : step === 1 ? (
              <form
                onSubmit={requestReset}
                style={{ display: "flex", flexDirection: "column", gap: "18px" }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <h1
                    style={{
                      margin: 0,
                      fontSize: "22px",
                      fontWeight: 600,
                      color: "var(--ink)",
                      letterSpacing: "-0.015em",
                    }}
                  >
                    Lupa Kata Sandi
                  </h1>
                  <p style={{ margin: 0, fontSize: "13.5px", color: "var(--ink-muted)", lineHeight: 1.55 }}>
                    Masukkan alamat email akun Anda untuk menerima kode pengaturan ulang kata sandi.
                  </p>
                </div>

                <div>
                  <label className="label" htmlFor="forgot-email">
                    Email Terdaftar *
                  </label>
                  <div className="auth-input-wrap">
                    <Mail size={16} strokeWidth={1.5} className="auth-input-icon" aria-hidden="true" />
                    <input
                      id="forgot-email"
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

                <CaptchaField
                  id="forgot-cap"
                  compact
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
                  {busy ? "Mengirim…" : "Kirim Permintaan"}
                </button>

                <div className="auth-form-links">
                  <Link
                    href="/login"
                    style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Kembali ke Masuk</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    style={{
                      border: "none",
                      background: "transparent",
                      padding: 0,
                      color: "var(--accent)",
                      font: "inherit",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Sudah punya kode?
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={applyReset}
                style={{ display: "flex", flexDirection: "column", gap: "16px" }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <h1
                    style={{
                      margin: 0,
                      fontSize: "22px",
                      fontWeight: 600,
                      color: "var(--ink)",
                      letterSpacing: "-0.015em",
                    }}
                  >
                    Buat Kata Sandi Baru
                  </h1>
                  <p style={{ margin: 0, fontSize: "13.5px", color: "var(--ink-muted)", lineHeight: 1.55 }}>
                    Tempel kode pemulihan lalu masukkan kata sandi baru minimal 8 karakter (10 karakter untuk Admin Dinas).
                  </p>
                </div>

                <div>
                  <label className="label" htmlFor="reset-token">
                    Kode Pemulihan *
                  </label>
                  <div className="auth-input-wrap">
                    <KeyRound size={16} strokeWidth={1.5} className="auth-input-icon" aria-hidden="true" />
                    <input
                      id="reset-token"
                      type="text"
                      autoComplete="one-time-code"
                      spellCheck={false}
                      className="input auth-input mono"
                      placeholder="Tempel kode pemulihan…"
                      required
                      minLength={10}
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="reset-pass">
                    Kata Sandi Baru *
                  </label>
                  <div className="auth-input-wrap">
                    <Lock size={16} strokeWidth={1.5} className="auth-input-icon" aria-hidden="true" />
                    <input
                      id="reset-pass"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      className="input auth-input auth-input-pass"
                      placeholder="Minimal 8 karakter"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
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

                <div>
                  <label className="label" htmlFor="reset-pass-confirm">
                    Konfirmasi Kata Sandi Baru *
                  </label>
                  <div className="auth-input-wrap">
                    <Lock size={16} strokeWidth={1.5} className="auth-input-icon" aria-hidden="true" />
                    <input
                      id="reset-pass-confirm"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      className="input auth-input auth-input-pass"
                      placeholder="Ulangi kata sandi baru"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="auth-pass-toggle"
                      aria-label={showConfirm ? "Sembunyikan konfirmasi" : "Tampilkan konfirmasi"}
                      onClick={() => setShowConfirm((v) => !v)}
                    >
                      {showConfirm ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy}
                  style={{ width: "100%", minHeight: "44px", fontWeight: 600 }}
                >
                  {busy ? "Menyimpan…" : "Simpan Kata Sandi"}
                </button>

                <div className="auth-form-links">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    style={{
                      border: "none",
                      background: "transparent",
                      padding: 0,
                      color: "var(--accent)",
                      font: "inherit",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Minta ulang kode
                  </button>
                  <Link href="/login">Kembali ke Masuk</Link>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
