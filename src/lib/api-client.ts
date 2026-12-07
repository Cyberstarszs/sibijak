"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useTabQueryState<T extends string>(
  defaultTab: T,
  validTabs: readonly T[],
  paramName = "tab"
): [T, (next: T) => void] {
  const [tab, setTabState] = useState<T>(defaultTab);
  const validRef = useRef(validTabs);
  validRef.current = validTabs;

  useEffect(() => {
    const syncFromUrl = () => {
      const q = new URLSearchParams(window.location.search).get(paramName);
      if (q && (validRef.current as readonly string[]).includes(q)) {
        setTabState(q as T);
      } else {
        setTabState(defaultTab);
      }
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    window.addEventListener("sipjaki:tab", syncFromUrl);
    return () => {
      window.removeEventListener("popstate", syncFromUrl);
      window.removeEventListener("sipjaki:tab", syncFromUrl);
    };
  }, [defaultTab, paramName]);

  const setTab = useCallback(
    (next: T) => {
      setTabState(next);
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set(paramName, next);
        window.history.replaceState(null, "", url.pathname + url.search);
        window.dispatchEvent(new CustomEvent("sipjaki:tab"));
      }
    },
    [paramName]
  );

  return [tab, setTab];
}

export function safeExternalHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function getCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`)
  );
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function getActivePetugasId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("sipjaki_active_petugas_id");
}

export function setActivePetugasId(id: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("sipjaki_active_petugas_id", id);
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    includePetugas?: boolean;
  } = {}
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (method !== "GET" && method !== "HEAD") {
    const csrf = getCookieValue("sipjaki_csrf");
    if (csrf) {
      headers["X-CSRF-Token"] = csrf;
    }
    if (options.includePetugas !== false) {
      const petugasId = getActivePetugasId();
      if (petugasId) {
        headers["X-Petugas-Id"] = petugasId;
      }
    }
  }

  const res = await fetch(url, {
    method,
    headers,
    credentials: "same-origin",
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json?.error?.message ?? `Permintaan gagal (${res.status})`;
    const code = json?.error?.code ?? "ERROR";
    throw new ApiClientError(res.status, code, msg);
  }

  return (json?.data ?? undefined) as T;
}

export async function uploadFile(
  file: File,
  sensitive = false
): Promise<{ id: string; nama_asli: string; mime: string; ukuran: number }> {
  const fd = new FormData();
  fd.append("file", file);
  if (sensitive) {
    fd.append("sensitive", "true");
  }
  const headers: Record<string, string> = {};
  const csrf = getCookieValue("sipjaki_csrf");
  if (csrf) {
    headers["X-CSRF-Token"] = csrf;
  }

  const res = await fetch("/api/files", {
    method: "POST",
    headers,
    credentials: "same-origin",
    body: fd,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      json?.error?.code ?? "UPLOAD_ERROR",
      json?.error?.message ?? "Unggah berkas gagal"
    );
  }
  return json?.data;
}
