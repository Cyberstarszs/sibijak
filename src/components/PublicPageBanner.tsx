"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function PublicPageBanner({
  title,
  subtitle,
  breadcrumbs,
}: {
  title: string;
  subtitle: string;
  breadcrumbs?: BreadcrumbItem[];
}) {
  return (
    <section className="pub-subhero">
      <svg
        className="pub-subhero-motif"
        viewBox="0 0 1440 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="subheroGlow" cx="84%" cy="35%" r="42%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#0f294a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1440" height="200" fill="url(#subheroGlow)" />
        <path
          d="M 0,135 C 440,115 820,185 1440,130 L 1440,200 L 0,200 Z"
          fill="rgba(59, 130, 246, 0.1)"
        />
        <circle
          cx="1240"
          cy="70"
          r="190"
          fill="none"
          stroke="rgba(189, 208, 230, 0.09)"
          strokeWidth="1"
          strokeDasharray="4 8"
        />
        <circle
          cx="1240"
          cy="70"
          r="270"
          fill="none"
          stroke="rgba(189, 208, 230, 0.06)"
          strokeWidth="1"
        />
      </svg>

      <div className="container-page pub-subhero-inner">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="pub-breadcrumb">
            <ol>
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <li key={`${crumb.label}-${idx}`}>
                    {idx > 0 && (
                      <ChevronRight
                        size={13}
                        strokeWidth={1.75}
                        aria-hidden="true"
                        className="pub-breadcrumb-sep"
                      />
                    )}
                    {crumb.href && !isLast ? (
                      <Link href={crumb.href} className="pub-breadcrumb-link">
                        {crumb.label}
                      </Link>
                    ) : (
                      <span
                        className="pub-breadcrumb-current"
                        aria-current={isLast ? "page" : undefined}
                      >
                        {crumb.label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}
        <h1 className="pub-subhero-title">{title}</h1>
        <p className="pub-subhero-subtitle">{subtitle}</p>
      </div>

      <svg
        className="pub-subhero-curve"
        viewBox="0 0 1440 44"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0,10 C420,4 740,42 1440,26 L1440,44 L0,44 Z"
          fill="var(--bg)"
        />
        <path
          d="M0,10 C420,4 740,42 1440,26"
          fill="none"
          stroke="rgba(234, 179, 8, 0.72)"
          strokeWidth="2"
        />
      </svg>
    </section>
  );
}
