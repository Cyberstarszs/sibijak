"use client";

import React from "react";
import { AppSelect } from "@/components/AppSelect";

export function getRecentYears(yearsBack = 10, extraYear?: number | string | null): number[] {
  const currentYear = new Date().getFullYear();
  const years = new Set<number>();
  for (let i = 0; i <= yearsBack; i += 1) {
    years.add(currentYear - i);
  }
  const extra = Number(extraYear);
  if (Number.isInteger(extra) && extra >= 1945 && extra <= 2100) {
    years.add(extra);
  }
  return Array.from(years).sort((a, b) => b - a);
}

interface YearSelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange"> {
  value: number | string;
  onChangeYear: (yearStr: string) => void;
  yearsBack?: number;
  emptyLabel?: string;
  compact?: boolean;
}

export function YearSelect({
  value,
  onChangeYear,
  yearsBack = 10,
  emptyLabel,
  compact,
  ...rest
}: YearSelectProps) {
  const years = getRecentYears(yearsBack, value);
  return (
    <AppSelect
      compact={compact}
      value={String(value ?? "")}
      onChange={(e) => onChangeYear(e.target.value)}
      {...rest}
    >
      {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
      {years.map((y) => (
        <option key={y} value={String(y)}>
          {y}
        </option>
      ))}
    </AppSelect>
  );
}
