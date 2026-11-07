import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import type { ResolvedTheme } from "@/lib/theme";

type EventCardProps<T extends ElementType> = {
  as?: T;
  children: ReactNode;
  theme: ResolvedTheme;
  flush?: boolean;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "children">;

export function EventCard<T extends ElementType = "section">({
  as,
  children,
  theme: t,
  flush = false,
  style,
  ...props
}: EventCardProps<T>) {
  const Component = as ?? "section";

  return (
    <Component
      {...props}
      style={{
        background: "var(--paper)",
        border: "1px solid rgba(28, 28, 26, 0.1)",
        borderRadius: "16px",
        padding: flush ? 0 : "24px",
        marginBottom: "16px",
        backdropFilter: "none",
        boxShadow: "0 4px 20px -2px rgba(24, 24, 20, 0.05), 0 2px 6px -1px rgba(24, 24, 20, 0.03)",
        ...(flush ? { overflow: "hidden" } : {}),
        ...style,
      }}
    >
      {children}
    </Component>
  );
}
