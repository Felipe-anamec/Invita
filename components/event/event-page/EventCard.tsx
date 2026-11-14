"use client";

import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import type { ResolvedTheme } from "@/lib/theme";
import { usePublication } from "./publication";

type EventCardProps<T extends ElementType> = {
  as?: T;
  children: ReactNode;
  theme: ResolvedTheme;
  flush?: boolean;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "children">;

export function EventCard<T extends ElementType = "section">({
  as,
  children,
  theme: _theme,
  flush = false,
  style,
  ...props
}: EventCardProps<T>) {
  const Component = as ?? "section";
  const publication = usePublication();

  return (
    <Component
      {...props}
      style={{
        background: publication ? "rgba(26,25,22,0.80)" : "var(--paper)",
        border: publication
          ? "1px solid rgba(255,255,255,0.08)"
          : "1px solid rgba(28, 28, 26, 0.1)",
        borderRadius: publication ? "20px" : "16px",
        color: publication ? "#F0EDE8" : undefined,
        padding: flush ? 0 : "24px",
        marginBottom: "16px",
        backdropFilter: publication ? "blur(12px)" : "none",
        boxShadow: publication
          ? "0 12px 48px rgba(0,0,0,0.5)"
          : "0 4px 20px -2px rgba(24, 24, 20, 0.05), 0 2px 6px -1px rgba(24, 24, 20, 0.03)",
        ...(flush ? { overflow: "hidden" } : {}),
        ...style,
      }}
    >
      {children}
    </Component>
  );
}
