import type { Locale } from "@/i18n/config";
import ProfileDropdown, { type DropdownUser } from "@/components/ui/ProfileDropdown";
import Link from "next/link";

export function AppNavLogo({
  href = "/",
  leading,
  trailing,
  className = "",
  tone = "light",
}: {
  href?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  className?: string;
  tone?: "light" | "stardust";
}) {
  const stardust = tone === "stardust";
  return (
    <header
      className={`w-full border-b sticky top-0 z-50 backdrop-blur-xl ${
        stardust ? "border-white/10 bg-[#090807]/65" : "border-line bg-ground/90 backdrop-blur-md"
      } ${className}`}
    >
      <div className="shell h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {leading}
          <Link
            href={href}
            className={`flex items-center gap-2 no-underline group transition-transform active:scale-95 ${
              stardust ? "text-white" : "text-ink"
            }`}
          >
            <span
              className={`w-2.5 h-2.5 inline-block rounded-full transition-transform group-hover:scale-125 ${
                stardust ? "bg-[#C45C3E]" : "bg-signal"
              }`}
            />
            <span
              className={`font-brand text-2xl font-bold tracking-tight ${stardust ? "text-white" : "text-ink"}`}
            >
              invita
            </span>
          </Link>
        </div>
        <div className="flex items-center gap-3">{trailing}</div>
      </div>
    </header>
  );
}

export function AppTopNav({
  user,
  href,
  variant = "default",
  showSignIn = true,
}: {
  user: DropdownUser | null;
  onLocaleChange?: (locale: Locale) => Promise<void>;
  href?: string;
  variant?: "default" | "fixed" | "event-overlay";
  showSignIn?: boolean;
}) {
  const stardust = variant === "default" || variant === "fixed" || variant === "event-overlay";
  return (
    <AppNavLogo
      href={href ?? (user ? "/dashboard" : "/")}
      tone={stardust ? "stardust" : "light"}
      trailing={
        <div className="flex items-center gap-3">
          {user ? (
            <ProfileDropdown user={user} />
          ) : showSignIn ? (
            <Link
              href="/auth/sign-in"
              className={
                stardust
                  ? "text-xs py-1.5 px-3 min-h-[2.25rem] rounded-[13px] bg-[#C45C3E] text-white font-semibold no-underline"
                  : "btn-invita btn-signal text-xs py-1.5 px-3 min-h-[2.25rem]"
              }
            >
              Iniciar sesión
            </Link>
          ) : null}
        </div>
      }
    />
  );
}

export function AppNavBack({ href, title }: { href: string; title: string }) {
  return (
    <header className="w-full border-b border-white/10 bg-[#090807]/65 backdrop-blur-xl sticky top-0 z-50">
      <div className="shell h-16 flex items-center gap-4">
        <Link
          href={href}
          className="text-white hover:text-[#C45C3E] text-xl transition-colors no-underline font-bold"
        >
          ←
        </Link>
        <h1 className="font-display text-lg font-bold tracking-tight text-white uppercase">
          {title}
        </h1>
      </div>
    </header>
  );
}
