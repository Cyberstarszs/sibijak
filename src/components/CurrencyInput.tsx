"use client";

import React from "react";

export function formatRupiahDigits(raw: number | string | null | undefined): string {
  if (raw === null || raw === undefined || raw === "") return "";
  const str = typeof raw === "number" ? String(Math.trunc(raw)) : String(raw);
  const digits = str.replace(/\D/g, "");
  if (!digits) return "";
  return Number(digits).toLocaleString("id-ID");
}

interface CurrencyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> {
  value: number | string;
  onValueChange: (digits: string) => void;
  minValue?: number;
}

export function CurrencyInput({
  value,
  onValueChange,
  minValue,
  className = "input mono",
  placeholder = "0",
  ...rest
}: CurrencyInputProps) {
  const formatted = formatRupiahDigits(value);

  return (
    <input
      type="text"
      inputMode="numeric"
      className={className}
      placeholder={placeholder}
      value={formatted}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "");
        if (minValue !== undefined && digits !== "" && Number(digits) < minValue) {
          e.currentTarget.setCustomValidity(`Nilai minimal ${formatRupiahDigits(minValue)}`);
        } else {
          e.currentTarget.setCustomValidity("");
        }
        onValueChange(digits);
      }}
      {...rest}
    />
  );
}
