"use client";

import Swal, { type SweetAlertOptions, type SweetAlertResult } from "sweetalert2";

function getSwalTarget(): HTMLElement | string {
  if (typeof document === "undefined") return "body";
  const containers = document.querySelectorAll<HTMLElement>(
    '[data-slot="modal-container"], [role="dialog"][aria-modal="true"]'
  );
  if (containers.length > 0) {
    return containers[containers.length - 1];
  }
  return document.body;
}

function fireSwal<T = unknown>(options: SweetAlertOptions) {
  if (typeof document !== "undefined" && Swal.isVisible()) {
    Swal.close();
  }

  const target = getSwalTarget();
  const userDidOpen = options.didOpen;
  const userDidClose = options.didClose;

  return Swal.fire<T>({
    heightAuto: false,
    returnFocus: false,
    allowOutsideClick: true,
    allowEscapeKey: true,
    target,
    ...options,
    didOpen: (popup) => {
      const container = popup.closest(".swal2-container") as HTMLElement | null;
      if (container) {
        container.removeAttribute("inert");
        container.removeAttribute("aria-hidden");
        container.style.pointerEvents = "auto";
        container.addEventListener(
          "keydown",
          (ev) => {
            if (ev.key === "Escape") {
              ev.stopPropagation();
            }
          },
          { capture: true }
        );
      }
      userDidOpen?.(popup);
    },
    didClose: () => {
      if (typeof document !== "undefined" && !Swal.isVisible()) {
        document.body.classList.remove("swal2-shown", "swal2-height-auto", "swal2-no-backdrop");
        document.documentElement.classList.remove("swal2-shown", "swal2-height-auto");
      }
      userDidClose?.();
    },
  });
}

export function swalSuccess(message: string, title = "Berhasil") {
  return fireSwal({
    icon: "success",
    title,
    text: message,
    confirmButtonText: "OK",
    confirmButtonColor: "#133b70",
    timer: 2600,
    timerProgressBar: true,
  });
}

export function swalError(message: string, title = "Gagal") {
  return fireSwal({
    icon: "error",
    title,
    text: message,
    confirmButtonText: "Tutup",
    confirmButtonColor: "#133b70",
  });
}

export function swalInfo(message: string, title = "Informasi") {
  return fireSwal({
    icon: "info",
    title,
    text: message,
    confirmButtonText: "OK",
    confirmButtonColor: "#133b70",
  });
}

export async function swalConfirm(
  message: string,
  options?: { title?: string; confirmText?: string; danger?: boolean }
): Promise<boolean> {
  const res = await fireSwal({
    icon: options?.danger ? "warning" : "question",
    title: options?.title ?? "Konfirmasi",
    text: message,
    showCancelButton: true,
    confirmButtonText: options?.confirmText ?? "Ya, Lanjutkan",
    cancelButtonText: "Batal",
    confirmButtonColor: options?.danger ? "#b91c1c" : "#133b70",
    cancelButtonColor: "#64748b",
    reverseButtons: true,
  });
  return res.isConfirmed;
}

export async function swalPrompt(options: {
  title: string;
  inputLabel?: string;
  placeholder?: string;
  initialValue?: string;
  minLength?: number;
  required?: boolean;
  confirmText?: string;
  input?: "text" | "textarea" | "password";
}): Promise<string | null> {
  const res = await fireSwal<string>({
    title: options.title,
    input: options.input ?? "text",
    inputLabel: options.inputLabel,
    inputPlaceholder: options.placeholder,
    inputValue: options.initialValue ?? "",
    showCancelButton: true,
    confirmButtonText: options.confirmText ?? "Simpan",
    cancelButtonText: "Batal",
    confirmButtonColor: "#133b70",
    cancelButtonColor: "#64748b",
    reverseButtons: true,
    inputValidator: (value: string) => {
      const trimmed = (value ?? "").trim();
      if (options.required && !trimmed) {
        return "Kolom ini wajib diisi";
      }
      if (options.minLength && trimmed.length < options.minLength) {
        return `Minimal ${options.minLength} karakter`;
      }
      return null;
    },
  });
  if (!res.isConfirmed) return null;
  return typeof res.value === "string" ? res.value.trim() : "";
}
