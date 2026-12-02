"use client";

import Swal from "sweetalert2";

export function swalSuccess(message: string, title = "Berhasil") {
  return Swal.fire({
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
  return Swal.fire({
    icon: "error",
    title,
    text: message,
    confirmButtonText: "Tutup",
    confirmButtonColor: "#133b70",
  });
}

export function swalInfo(message: string, title = "Informasi") {
  return Swal.fire({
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
  const res = await Swal.fire({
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
  const res = await Swal.fire({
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
