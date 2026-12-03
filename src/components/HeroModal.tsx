"use client";

import React from "react";
import { Modal } from "@heroui/react";
import { X } from "lucide-react";

export type HeroModalSize = "xs" | "sm" | "md" | "lg";

export function HeroModal({
  isOpen,
  onOpenChange,
  title,
  subtitle,
  icon,
  size = "lg",
  maxWidth,
  footer,
  children,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  size?: HeroModalSize;
  maxWidth?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Backdrop
        variant="blur"
        isDismissable
        style={{ background: "rgba(15, 23, 42, 0.45)", zIndex: 1200 }}
      >
        <Modal.Container size={size} placement="center" scroll="inside">
          <Modal.Dialog
            style={{
              background: "var(--surface)",
              color: "var(--ink)",
              borderRadius: "18px",
              border: "1px solid rgba(15, 23, 42, 0.08)",
              boxShadow: "0 24px 56px rgba(15, 23, 42, 0.22)",
              padding: 0,
              overflow: "hidden",
              maxHeight: "calc(100dvh - 32px)",
              display: "flex",
              flexDirection: "column",
              ...(maxWidth ? { maxWidth, width: "100%" } : {}),
            }}
          >
            <Modal.Header
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "12px",
                padding: "18px 22px 14px",
                borderBottom: "1px solid var(--border)",
                background: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                {icon && (
                  <div
                    style={{
                      width: "38px",
                      height: "38px",
                      borderRadius: "10px",
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {icon}
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <Modal.Heading
                    style={{
                      margin: 0,
                      fontSize: "16.5px",
                      fontWeight: 600,
                      color: "var(--ink)",
                      lineHeight: 1.3,
                    }}
                  >
                    {title}
                  </Modal.Heading>
                  {subtitle && (
                    <p
                      style={{
                        margin: "3px 0 0",
                        fontSize: "12.5px",
                        color: "var(--ink-muted)",
                        lineHeight: 1.4,
                      }}
                    >
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <Modal.CloseTrigger
                aria-label="Tutup dialog"
                style={{
                  position: "static",
                  width: "32px",
                  height: "32px",
                  borderRadius: "8px",
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--ink-secondary)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                <X size={16} strokeWidth={1.75} />
              </Modal.CloseTrigger>
            </Modal.Header>

            <Modal.Body
              style={{
                padding: "18px 22px",
                color: "var(--ink)",
                margin: 0,
                minHeight: 0,
                overflowY: "auto",
                overscrollBehavior: "contain",
              }}
            >
              {children}
            </Modal.Body>

            {footer && (
              <Modal.Footer
                style={{
                  padding: "14px 22px 18px",
                  borderTop: "1px solid var(--border)",
                  background: "#f8fafc",
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  margin: 0,
                }}
              >
                {footer}
              </Modal.Footer>
            )}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
