"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface CaptchaApiResponse {
  question: string;
  imageDataUrl?: string;
  challengeToken: string;
}

export function CaptchaField({
  id = "captcha-input",
  label = "Kode Keamanan *",
  answer,
  onAnswerChange,
  onChallengeChange,
  honeypot,
  onHoneypotChange,
  refreshSignal = 0,
  compact = false,
}: {
  id?: string;
  label?: string;
  answer: string;
  onAnswerChange: (val: string) => void;
  onChallengeChange: (token: string) => void;
  honeypot?: string;
  onHoneypotChange?: (val: string) => void;
  refreshSignal?: number;
  compact?: boolean;
}) {
  const [imageUrl, setImageUrl] = useState("");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const onAnswerRef = useRef(onAnswerChange);
  const onChallengeRef = useRef(onChallengeChange);
  onAnswerRef.current = onAnswerChange;
  onChallengeRef.current = onChallengeChange;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await apiFetch<CaptchaApiResponse>("/api/auth/captcha?mode=image");
      setImageUrl(res.imageDataUrl ?? "");
      setQuestion(res.question);
      onChallengeRef.current(res.challengeToken);
      onAnswerRef.current("");
    } catch (err) {
      setImageUrl("");
      setQuestion("");
      onChallengeRef.current("");
      onAnswerRef.current("");
      setLoadError((err as Error).message || "Gagal memuat CAPTCHA, silakan coba muat ulang.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshSignal]);

  return (
    <div className={compact ? "captcha-field captcha-field-compact" : "captcha-field"}>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {loadError && (
        <div style={{ fontSize: "12px", color: "var(--danger-700, #b91c1c)", marginBottom: "6px" }}>
          {loadError}
        </div>
      )}
      <div className="captcha-row">
        <div className="captcha-visual-group">
          {imageUrl ? (
            <button
              type="button"
              className="captcha-img-btn"
              onClick={load}
              title="Klik untuk mengganti kode keamanan"
              aria-label="Muat ulang gambar kode keamanan"
              disabled={loading}
            >
              <img
                src={imageUrl}
                alt="Kode keamanan CAPTCHA"
                width={186}
                height={48}
                className="captcha-img"
                style={{ opacity: loading ? 0.55 : 1 }}
              />
            </button>
          ) : (
            <div className="captcha-img-placeholder" aria-label={question || "Memuat kode keamanan"}>
              {loading ? "Memuat..." : question || "Kode"}
            </div>
          )}
          <button
            type="button"
            className="captcha-refresh-btn"
            onClick={load}
            disabled={loading}
            title="Ganti kode keamanan"
            aria-label="Ganti kode keamanan"
          >
            <RefreshCw size={15} strokeWidth={1.75} className={loading ? "spin-slow" : undefined} />
          </button>
        </div>

        <input
          id={id}
          type="text"
          className="input mono captcha-input"
          placeholder="Kode"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={8}
          required
          value={answer}
          onChange={(e) => onAnswerChange(e.target.value)}
        />
      </div>
      {onHoneypotChange && (
        <div className="hp-trap" aria-hidden="true">
          <label htmlFor={`${id}-website`}>Situs Web Perusahaan</label>
          <input
            id={`${id}-website`}
            name="company_website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot ?? ""}
            onChange={(e) => onHoneypotChange(e.target.value)}
          />
        </div>
      )}
    </div>
  );
}
