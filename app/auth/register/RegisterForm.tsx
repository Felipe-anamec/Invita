"use client";
import { useTranslations } from "next-intl";

import { useState } from "react";
import Link from "next/link";
import { registerHostAction } from "@/app/actions/auth";
import { AppShell } from "@/components/ui/AppShell";
import { APP_SHELL } from "@/lib/theme";
import {
  AppButton,
  AppCard,
  AppInput,
  FormField,
  InlineAlert,
} from "@/components/ui/AppPrimitives";
import { useCaptcha } from "@/components/ui/CaptchaProvider";

export default function RegisterForm({
  openRegistration,
  initialEmail = "",
}: {
  openRegistration: boolean;
  initialEmail?: string;
}) {
  const tr = useTranslations("Ui.Auth");

  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [unitNumber, setUnitNumber] = useState("");
  const [code, setCode] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { runWithCaptcha } = useCaptcha();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{3,4}$/.test(unitNumber)) {
      setError("El departamento debe tener 3 o 4 dígitos, sin letras.");
      return;
    }
    setLoading(true);
    let result;
    try {
      result = await runWithCaptcha("register", (token) =>
        registerHostAction(email, name, openRegistration ? "" : code, unitNumber, token)
      );
    } catch (reason) {
      setLoading(false);
      setError(reason instanceof Error ? reason.message : tr("securityCheckFailed"));
      return;
    }
    setLoading(false);
    if (result.success) {
      setSubmitted(true);
    } else {
      setError(result.error ?? tr("somethingWentWrong"));
    }
  };

  return (
    <AppShell center>
      <div style={{ width: "100%", maxWidth: "400px" }}>
        <Link href="/" className="mb-10 flex items-center justify-center gap-2.5 no-underline">
          <span className="inline-block h-3 w-3 rounded-full bg-[#C45C3E]" />
          <span className="font-brand text-4xl font-bold tracking-tight text-white">invita</span>
        </Link>

        <AppCard style={{ borderRadius: APP_SHELL.authCardRadius, padding: "32px" }}>
          {submitted ? (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "48px", marginBottom: "16px" }}>🎊</div>
              <h2
                style={{
                  color: APP_SHELL.textPrimary,
                  fontSize: "20px",
                  fontWeight: 700,
                  marginBottom: "8px",
                }}
              >
                {tr("accountCreated")}
              </h2>
              <p
                style={{
                  color: APP_SHELL.textSecondary,
                  fontSize: "14px",
                  lineHeight: 1.6,
                  marginBottom: "24px",
                }}
              >
                {tr("checkYourEmailForAMagicLinkToSign")}
              </p>
              <a
                href="/auth/sign-in"
                style={{
                  display: "inline-block",
                  padding: "10px 24px",
                  background: APP_SHELL.accent,
                  color: APP_SHELL.textPrimary,
                  borderRadius: APP_SHELL.btnRadius,
                  textDecoration: "none",
                  fontSize: "14px",
                  fontWeight: 700,
                }}
              >
                {tr("goToSignIn")}
              </a>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <FormField label={tr("yourName")}>
                <AppInput
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr("janeSmith")}
                  style={{ padding: "12px 14px", fontSize: "15px" }}
                />
              </FormField>
              <FormField label={tr("emailAddress")}>
                <AppInput
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tr("youExampleCom")}
                  style={{ padding: "12px 14px", fontSize: "15px" }}
                />
              </FormField>
              <FormField label="Número de departamento">
                <AppInput
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  maxLength={4}
                  value={unitNumber}
                  onChange={(e) => setUnitNumber(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="305"
                  aria-label="Número de departamento"
                  style={{ padding: "12px 14px", fontSize: "15px" }}
                />
                <span
                  style={{
                    display: "block",
                    marginTop: "6px",
                    fontSize: "12px",
                    color: APP_SHELL.textMuted,
                  }}
                >
                  Solo 3 o 4 dígitos. Por ejemplo, 305 o 1517.
                </span>
              </FormField>
              {!openRegistration && (
                <FormField label={tr("inviteCode")}>
                  <AppInput
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder={tr("enterYourInviteCode")}
                    style={{ padding: "12px 14px", fontSize: "15px" }}
                  />
                </FormField>
              )}

              {error && <InlineAlert>{error}</InlineAlert>}

              <AppButton
                type="submit"
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "13px",
                  fontSize: "15px",
                }}
              >
                {loading ? tr("creatingAccount") : tr("createAccount")}
              </AppButton>

              <div style={{ textAlign: "center", marginTop: "20px" }}>
                {tr.rich("alreadyHaveAnAccountSignInMessage", {
                  part0: (chunks) => (
                    <a
                      href="/auth/sign-in"
                      style={{
                        color: APP_SHELL.textMuted,
                        fontSize: "13px",
                        textDecoration: "none",
                      }}
                    >
                      {chunks}
                    </a>
                  ),
                  part1: (chunks) => <span style={{ color: APP_SHELL.accent }}>{chunks}</span>,
                })}
              </div>
            </form>
          )}
        </AppCard>
      </div>
    </AppShell>
  );
}
