import React from "react";

export function AuthStageBackdrop() {
  return (
    <svg
      className="auth-stage-motif"
      viewBox="0 0 1440 820"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="authWaveA" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1a4d8f" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#1a4d8f" stopOpacity="0.015" />
        </linearGradient>
        <linearGradient id="authGoldLine" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#eab308" stopOpacity="0" />
          <stop offset="50%" stopColor="#eab308" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#eab308" stopOpacity="0" />
        </linearGradient>
      </defs>

      <path
        d="M 0,540 C 380,480 760,690 1440,560 L 1440,820 L 0,820 Z"
        fill="url(#authWaveA)"
      />
      <path
        d="M 0,635 C 440,575 820,760 1440,655 L 1440,820 L 0,820 Z"
        fill="rgba(26, 77, 143, 0.04)"
      />
      <path
        d="M 0,540 C 380,480 760,690 1440,560"
        fill="none"
        stroke="url(#authGoldLine)"
        strokeWidth="1.5"
      />

      <g fill="none">
        <circle cx="160" cy="140" r="210" stroke="rgba(26, 77, 143, 0.07)" strokeWidth="1" />
        <circle cx="160" cy="140" r="300" stroke="rgba(26, 77, 143, 0.05)" strokeWidth="1" strokeDasharray="4 8" />
        <circle cx="1290" cy="680" r="240" stroke="rgba(26, 77, 143, 0.07)" strokeWidth="1" />
        <circle cx="1290" cy="680" r="340" stroke="rgba(26, 77, 143, 0.045)" strokeWidth="1" strokeDasharray="5 9" />
        <path
          d="M 1070,120 A 280 280 0 0 1 1390,340"
          stroke="rgba(234, 179, 8, 0.24)"
          strokeWidth="1.25"
        />
      </g>
    </svg>
  );
}

export function AuthBrandMotif() {
  return (
    <svg
      className="auth-brand-motif"
      viewBox="0 0 420 520"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path
        d="M -20,380 C 120,330 250,430 440,345 L 440,520 L -20,520 Z"
        fill="rgba(59, 130, 246, 0.14)"
      />
      <path
        d="M -20,425 C 140,385 270,470 440,400 L 440,520 L -20,520 Z"
        fill="rgba(255, 255, 255, 0.035)"
      />
      <path
        d="M -20,380 C 120,330 250,430 440,345"
        fill="none"
        stroke="rgba(234, 179, 8, 0.45)"
        strokeWidth="1.5"
      />
      <circle
        cx="340"
        cy="110"
        r="140"
        fill="none"
        stroke="rgba(189, 208, 230, 0.1)"
        strokeWidth="1"
      />
      <circle
        cx="340"
        cy="110"
        r="205"
        fill="none"
        stroke="rgba(189, 208, 230, 0.08)"
        strokeWidth="1"
        strokeDasharray="4 8"
      />
    </svg>
  );
}
