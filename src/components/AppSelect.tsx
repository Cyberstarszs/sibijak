"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Select, { type StylesConfig } from "react-select";

export interface SelectOption {
  value: string;
  label: string;
  isDisabled?: boolean;
}

interface AppSelectProps {
  id?: string;
  name?: string;
  value: string | number;
  onChange: (e: { target: { value: string } }) => void;
  options?: SelectOption[];
  children?: React.ReactNode;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  isSearchable?: boolean;
  className?: string;
  style?: React.CSSProperties;
  "aria-label"?: string;
  title?: string;
  variant?: "light" | "topbar";
  compact?: boolean;
}

function extractOptionsFromChildren(children: React.ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      out.push(...extractOptionsFromChildren(fragProps.children));
      return;
    }
    if (child.type === "option") {
      const props = child.props as {
        value?: string | number;
        disabled?: boolean;
        children?: React.ReactNode;
      };
      const val = props.value !== undefined ? String(props.value) : "";
      const text = React.Children.toArray(props.children)
        .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : ""))
        .join("")
        .trim();
      out.push({
        value: val,
        label: text || val,
        isDisabled: Boolean(props.disabled),
      });
    }
  });
  return out;
}

export function AppSelect({
  id,
  name,
  value,
  onChange,
  options,
  children,
  placeholder = "Pilih",
  required = false,
  disabled = false,
  isSearchable,
  className,
  style,
  "aria-label": ariaLabel,
  title,
  variant = "light",
  compact = false,
}: AppSelectProps) {
  const uid = useId();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const menuOpenRef = useRef(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  const resolvePortalTarget = useCallback(() => {
    if (typeof document === "undefined") return null;
    return (
      (wrapRef.current?.closest('[data-slot="modal-container"]') as HTMLElement | null) ??
      document.body
    );
  }, []);

  useEffect(() => {
    setPortalTarget(resolvePortalTarget());
  }, [resolvePortalTarget]);

  const strValue = value !== undefined && value !== null ? String(value) : "";

  const resolvedOptions = useMemo(() => {
    if (options) return options;
    return extractOptionsFromChildren(children);
  }, [options, children]);

  const selectedOption = useMemo(
    () => resolvedOptions.find((o) => o.value === strValue) ?? null,
    [resolvedOptions, strValue]
  );

  const searchable = isSearchable ?? resolvedOptions.length >= 6;

  const customStyles: StylesConfig<SelectOption, false> = useMemo(() => {
    const isTopbar = variant === "topbar";
    const isSlim = isTopbar || compact;
    return {
      container: (base) => ({
        ...base,
        minWidth: isTopbar ? "190px" : undefined,
        fontFamily: "inherit",
        fontSize: isSlim ? "13px" : "14px",
      }),
      control: (base, state) => ({
        ...base,
        minHeight: isSlim ? "34px" : "40px",
        height: isSlim ? "34px" : undefined,
        borderRadius: "8px",
        backgroundColor: isTopbar
          ? "rgba(255, 255, 255, 0.09)"
          : "#ffffff",
        borderColor: state.isFocused
          ? isTopbar
            ? "#eab308"
            : "#1a4d8f"
          : isTopbar
            ? "rgba(255, 255, 255, 0.2)"
            : "rgba(21, 32, 46, 0.2)",
        boxShadow: state.isFocused
          ? isTopbar
            ? "0 0 0 2px rgba(234, 179, 8, 0.25)"
            : "0 0 0 3px #ebf1f8"
          : "0 1px 2px rgba(21, 32, 46, 0.03)",
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease",
        "&:hover": {
          borderColor: isTopbar ? "rgba(234, 179, 8, 0.6)" : "#1a4d8f",
        },
      }),
      valueContainer: (base) => ({
        ...base,
        padding: isSlim ? "0 8px 0 10px" : "2px 10px",
      }),
      singleValue: (base) => ({
        ...base,
        color: isTopbar ? "#f8fafc" : "#15202e",
        fontWeight: 500,
      }),
      placeholder: (base) => ({
        ...base,
        color: isTopbar ? "#bdd0e6" : "#6c7787",
      }),
      input: (base) => ({
        ...base,
        color: isTopbar ? "#f8fafc" : "#15202e",
        margin: 0,
        padding: 0,
      }),
      indicatorSeparator: () => ({ display: "none" }),
      dropdownIndicator: (base, state) => ({
        ...base,
        padding: isTopbar ? "0 8px 0 2px" : "0 10px 0 4px",
        color: isTopbar ? "#bdd0e6" : "#485464",
        transform: state.selectProps.menuIsOpen ? "rotate(180deg)" : "rotate(0deg)",
        transition: "transform 140ms ease, color 140ms ease",
        "&:hover": {
          color: isTopbar ? "#f8fafc" : "#1a4d8f",
        },
      }),
      menuPortal: (base) => ({
        ...base,
        zIndex: 9999,
        pointerEvents: "auto",
      }),
      menu: (base) => ({
        ...base,
        borderRadius: "10px",
        backgroundColor: "#ffffff",
        border: "1px solid rgba(21, 32, 46, 0.12)",
        boxShadow: "0 10px 28px rgba(15, 41, 74, 0.14)",
        overflow: "hidden",
        marginTop: "6px",
        minWidth: isTopbar ? "220px" : undefined,
      }),
      menuList: (base) => ({
        ...base,
        padding: "5px",
        maxHeight: "260px",
      }),
      option: (base, state) => ({
        ...base,
        borderRadius: "6px",
        padding: "8px 10px",
        fontSize: "13.5px",
        fontWeight: state.isSelected ? 500 : 400,
        cursor: state.isDisabled ? "not-allowed" : "pointer",
        backgroundColor: state.isSelected
          ? "#1a4d8f"
          : state.isFocused
            ? "#ebf1f8"
            : "transparent",
        color: state.isSelected ? "#ffffff" : "#15202e",
        "&:active": {
          backgroundColor: state.isSelected ? "#133b70" : "#dde7f3",
        },
      }),
      noOptionsMessage: (base) => ({
        ...base,
        fontSize: "13px",
        color: "#6c7787",
        padding: "10px",
      }),
    };
  }, [variant, disabled, compact]);

  const wrapperClass = className
    ? className
        .split(/\s+/)
        .filter((c) => c !== "select" && c !== "topbar-select")
        .join(" ")
    : undefined;

  return (
    <div
      ref={wrapRef}
      title={title}
      className={wrapperClass}
      onKeyDownCapture={(e) => {
        if (e.key === "Escape" && menuOpenRef.current) {
          e.stopPropagation();
        }
      }}
      style={{
        position: "relative",
        width:
          variant === "topbar" ||
          compact ||
          (style?.minWidth && !style?.width && !style?.flex) ||
          (style?.maxWidth && !style?.width && !style?.flex)
            ? "auto"
            : "100%",
        ...style,
      }}
    >
      <Select<SelectOption, false>
        instanceId={id ?? uid}
        inputId={id}
        name={name}
        classNamePrefix="sipjaki-select"
        aria-label={ariaLabel}
        value={selectedOption}
        options={resolvedOptions}
        isDisabled={disabled}
        isSearchable={searchable}
        placeholder={placeholder}
        noOptionsMessage={() => "Data tidak ditemukan"}
        menuPlacement="auto"
        menuPosition="fixed"
        menuPortalTarget={portalTarget}
        onMenuOpen={() => {
          menuOpenRef.current = true;
          const next = resolvePortalTarget();
          if (next && next !== portalTarget) setPortalTarget(next);
        }}
        onMenuClose={() => {
          menuOpenRef.current = false;
        }}
        styles={customStyles}
        onChange={(opt) => {
          onChange({ target: { value: opt ? opt.value : "" } });
        }}
      />
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={strValue}
          onChange={() => {}}
          style={{
            opacity: 0,
            height: 0,
            width: "100%",
            position: "absolute",
            bottom: 0,
            left: 0,
            pointerEvents: "none",
          }}
        />
      )}
    </div>
  );
}
