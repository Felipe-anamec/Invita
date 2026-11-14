import type { ResolvedTheme } from "@/lib/theme";

export function stardustTheme(theme: ResolvedTheme): ResolvedTheme {
  return {
    ...theme,
    pageBg: "transparent",
    pageDecoration: "none",
    textPrimary: "#F0EDE8",
    textSecondary: "rgba(240,237,232,0.72)",
    textMuted: "rgba(240,237,232,0.50)",
    heroText: "#ffffff",
    heroTextSecondary: "rgba(255,255,255,0.78)",
    heroTextMuted: "rgba(255,255,255,0.55)",
    heroTextShadow: "0 2px 24px rgba(0,0,0,0.45)",
    accent: "#C45C3E",
    accentFg: "#ffffff",
    accentText: "#F3C4B6",
    accentBg: "rgba(196,92,62,0.18)",
    accentBorder: "rgba(196,92,62,0.45)",
    accentShadow: "0 4px 16px rgba(196,92,62,0.35)",
    cardBg: "rgba(26,25,22,0.80)",
    cardBorder: "rgba(255,255,255,0.08)",
    cardShadow: "0 12px 48px rgba(0,0,0,0.5)",
    inputBg: "rgba(255,255,255,0.06)",
    inputBorder: "rgba(255,255,255,0.14)",
    inputText: "#F0EDE8",
    inputPlaceholder: "rgba(240,237,232,0.45)",
    pillBg: "rgba(255,255,255,0.06)",
    pillBorder: "rgba(255,255,255,0.12)",
    badgeBg: "rgba(196,92,62,0.2)",
    badgeText: "#F3C4B6",
    headingFont: "var(--font-playfair), Georgia, serif",
  };
}
