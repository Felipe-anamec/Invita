"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";

export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Ui.Errors.Common");
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-6 py-16">
      <div className="card-sheet w-full max-w-md px-8 py-10 text-center">
        <div className="mb-4 text-5xl" aria-hidden="true">
          ⚠️
        </div>
        <h2 className="font-display text-xl font-bold text-ink">{t("title")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("description")}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => reset()} className="btn-invita btn-signal">
            {t("retry")}
          </button>
          <Link href="/" className="btn-invita">
            {t("home")}
          </Link>
        </div>
      </div>
    </div>
  );
}
