"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Select, {
  components,
  type DropdownIndicatorProps,
  type OptionProps,
  type StylesConfig,
} from "react-select";
import { Check, ChevronDown } from "lucide-react";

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

  const selectedOption = useMemo(() => {
    const match = resolvedOptions.find((o) => o.value === strValue) ?? null;
    if (
      match &&
      match.value === "" &&
      /^(-+\s*)?pilih(\s*-+)?$/i.test(match.label.trim())
    ) {
      return null;
    }
    return match;
  }, [resolvedOptions, strValue]);

  const cleanedOptions = useMemo(
    () =>
      resolvedOptions.filter(
        (o) => !(o.value === "" && /^(-+\s*)?pilih(\s*-+)?$/i.test(o.label.trim()))
      ),
    [resolvedOptions]
  );

  const searchable = isSearchable ?? cleanedOptions.length >= 6;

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
        minHeight: isSlim ? "36px" : "42px",
        height: isSlim ? "36px" : undefined,
        borderRadius: isSlim ? "9px" : "10px",
        backgroundColor: isTopbar
          ? "rgba(255, 255, 255, 0.1)"
          : disabled
            ? "#f8fafc"
            : "#ffffff",
        borderColor: state.isFocused
          ? isTopbar
            ? "#eab308"
            : "#1a4d8f"
          : isTopbar
            ? "rgba(255, 255, 255, 0.22)"
            : "rgba(15, 23, 42, 0.14)",
        boxShadow: state.isFocused
          ? isTopbar
            ? "0 0 0 3px rgba(234, 179, 8, 0.25)"
            : "0 0 0 3.5px rgba(26, 77, 143, 0.14)"
          : "0 1px 2px rgba(15, 23, 42, 0.04)",
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease",
        "&:hover": {
          borderColor: state.isFocused
            ? isTopbar
              ? "#eab308"
              : "#1a4d8f"
            : isTopbar
              ? "rgba(234, 179, 8, 0.65)"
              : "rgba(26, 77, 143, 0.45)",
          backgroundColor: isTopbar
            ? "rgba(255, 255, 255, 0.14)"
            : disabled
              ? "#f8fafc"
              : "#ffffff",
        },
      }),
      valueContainer: (base) => ({
        ...base,
        padding: isSlim ? "0 6px 0 11px" : "2px 8px 2px 13px",
      }),
      singleValue: (base) => ({
        ...base,
        color: isTopbar ? "#f8fafc" : disabled ? "#64748b" : "#0f172a",
        fontWeight: 500,
      }),
      placeholder: (base) => ({
        ...base,
        color: isTopbar ? "#bdd0e6" : "#94a3b8",
        fontWeight: 400,
      }),
      input: (base) => ({
        ...base,
        color: isTopbar ? "#f8fafc" : "#0f172a",
        margin: 0,
        padding: 0,
      }),
      indicatorSeparator: () => ({ display: "none" }),
      dropdownIndicator: (base, state) => ({
        ...base,
        padding: isTopbar ? "0 9px 0 2px" : "0 11px 0 4px",
        color: isTopbar ? "#bdd0e6" : state.selectProps.menuIsOpen ? "#1a4d8f" : "#64748b",
        transform: state.selectProps.menuIsOpen ? "rotate(180deg)" : "rotate(0deg)",
        transition: "transform 180ms cubic-bezier(0.32, 0.72, 0, 1), color 150ms ease",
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
        borderRadius: "12px",
        backgroundColor: "#ffffff",
        border: "1px solid rgba(15, 23, 42, 0.09)",
        boxShadow: "0 14px 34px -6px rgba(15, 41, 74, 0.16), 0 4px 12px -2px rgba(15, 41, 74, 0.06)",
        overflow: "hidden",
        marginTop: "6px",
        minWidth: isTopbar ? "220px" : undefined,
        animation: "iosPopoverIn 160ms cubic-bezier(0.16, 1, 0.3, 1)",
      }),
      menuList: (base) => ({
        ...base,
        padding: "6px",
        maxHeight: "268px",
      }),
      option: (base, state) => ({
        ...base,
        borderRadius: "8px",
        padding: "8px 11px",
        marginBottom: "2px",
        fontSize: "13.5px",
        fontWeight: state.isSelected ? 600 : 400,
        cursor: state.isDisabled ? "not-allowed" : "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "8px",
        backgroundColor: state.isSelected
          ? "#ebf1f8"
          : state.isFocused
            ? "#f1f5f9"
            : "transparent",
        color: state.isDisabled
          ? "#94a3b8"
          : state.isSelected
            ? "#1a4d8f"
            : "#1e293b",
        transition: "background-color 110ms ease, color 110ms ease",
        "&:active": {
          backgroundColor: state.isSelected ? "#dde7f3" : "#e2e8f0",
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
        options={cleanedOptions}
        isDisabled={disabled}
        isSearchable={searchable}
        isClearable={
          !required &&
          strValue !== "" &&
          resolvedOptions.some((o) => o.value === "" && /^(-+\s*)?pilih(\s*-+)?$/i.test(o.label.trim()))
        }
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
        components={{
          DropdownIndicator: (props: DropdownIndicatorProps<SelectOption, false>) => (
            <components.DropdownIndicator {...props}>
              <ChevronDown size={15} strokeWidth={2} />
            </components.DropdownIndicator>
          ),
          Option: (props: OptionProps<SelectOption, false>) => (
            <components.Option {...props}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {props.children}
              </span>
              {props.isSelected && (
                <Check size={14} strokeWidth={2.4} style={{ flexShrink: 0, color: "#1a4d8f" }} />
              )}
            </components.Option>
          ),
        }}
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
