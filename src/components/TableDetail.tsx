"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

function sanitizeDetailHref(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export interface TableDetailField {
  label: string;
  value?: React.ReactNode;
  href?: string;
  mono?: boolean;
}

/**
 * Small icon button that toggles a compact floating card right below (or above) the icon,
 * clamped to the viewport with internal vertical scrolling so long details are never clipped.
 */
export function DetailIconButton({
  title = "Detail",
  items,
  ariaLabel = "Lihat detail",
}: {
  title?: string;
  items: TableDetailField[];
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    openAbove: boolean;
    maxHeight: number;
  }>({
    top: 0,
    left: 0,
    openAbove: false,
    maxHeight: 360,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const modalContainer = btnRef.current?.closest('[data-slot="modal-container"]') as HTMLElement | null;
    setPortalEl(modalContainer ?? document.body);
  }, [open]);

  const visibleItems = items.filter(
    (it) => it.value !== undefined && it.value !== null && it.value !== ""
  );

  const updatePosition = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = Math.min(300, window.innerWidth - 24);
    const margin = 12;
    const gap = 6;
    const left = Math.max(
      margin,
      Math.min(rect.left, window.innerWidth - popWidth - margin)
    );
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - margin - gap);
    const spaceAbove = Math.max(0, rect.top - margin - gap);
    const desiredHeight = popRef.current?.scrollHeight ?? 320;
    const openAbove =
      spaceBelow < Math.min(desiredHeight, 320) && spaceAbove > spaceBelow;
    const available = openAbove ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(420, available));
    const top = openAbove ? rect.top - gap : rect.bottom + gap;
    setCoords({ top, left, openAbove, maxHeight });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, visibleItems.length, updatePosition]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onViewportChange = (e: Event) => {
      if (e.target instanceof Node && popRef.current?.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [open, updatePosition]);

  if (visibleItems.length === 0) return null;

  const isSingleText = visibleItems.length === 1 && visibleItems[0].label === title;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="table-info-btn"
        title={ariaLabel}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
      >
        <Info size={13} strokeWidth={1.9} />
      </button>

      {open &&
        portalEl &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label={title}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              transform: coords.openAbove ? "translateY(-100%)" : undefined,
              transformOrigin: coords.openAbove ? "bottom left" : "top left",
              width: "max-content",
              minWidth: "180px",
              maxWidth: "min(300px, calc(100vw - 24px))",
              maxHeight: `${coords.maxHeight}px`,
              overflowY: "auto",
              overscrollBehavior: "contain",
              padding: "10px 12px",
              borderRadius: "10px",
              background: "var(--surface)",
              color: "var(--ink)",
              border: "1px solid rgba(21, 32, 46, 0.14)",
              boxShadow: "0 10px 26px rgba(15, 23, 42, 0.14)",
              zIndex: 9999,
              pointerEvents: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              fontSize: "12.5px",
              lineHeight: 1.4,
            }}
          >
            {visibleItems.map((it, idx) => {
              const safeHref = sanitizeDetailHref(it.href);
              return (
              <div
                key={`${it.label}-${idx}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "1px",
                  paddingBottom: idx < visibleItems.length - 1 ? "6px" : 0,
                  borderBottom: idx < visibleItems.length - 1 ? "1px solid var(--border)" : "none",
                }}
              >
                {!isSingleText && (
                  <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--ink-muted)" }}>
                    {it.label}
                  </span>
                )}
                {safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: "12.5px", fontWeight: 500, wordBreak: "break-word" }}
                  >
                    {it.value}
                  </a>
                ) : (
                  <span
                    className={it.mono ? "mono" : undefined}
                    style={{
                      fontSize: "12.5px",
                      color: "var(--ink)",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                    }}
                  >
                    {it.value}
                  </span>
                )}
              </div>
              );
            })}
          </div>,
          portalEl
        )}
    </>
  );
}

/**
 * Single-line truncated cell that shows a detail icon button when text is long or extra fields exist.
 */
export function CompactCell({
  text,
  maxWidth = "220px",
  mono = false,
  bold = false,
  title = "Detail",
  details,
  truncateAt = 28,
}: {
  text: string | null | undefined;
  maxWidth?: string;
  mono?: boolean;
  bold?: boolean;
  title?: string;
  details?: TableDetailField[];
  truncateAt?: number;
}) {
  const display = text && text.trim() ? text : "-";
  const extraDetails = (details ?? []).filter(
    (it) => it.value !== undefined && it.value !== null && it.value !== ""
  );
  const needsIcon = extraDetails.length > 0 || (display !== "-" && display.length > truncateAt);
  const modalItems: TableDetailField[] =
    extraDetails.length > 0
      ? extraDetails
      : [{ label: title, value: display, mono }];

  return (
    <div className="table-cell-row">
      <span
        className={`table-cell-ellipsis ${mono ? "mono" : ""}`}
        style={{
          maxWidth,
          fontWeight: bold ? 500 : undefined,
        }}
        title={display}
      >
        {display}
      </span>
      {needsIcon && <DetailIconButton title={title} items={modalItems} />}
    </div>
  );
}
