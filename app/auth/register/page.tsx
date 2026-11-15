import { getRequestTranslator } from "@/i18n/server";
import type { Metadata } from "next";
import RegisterForm from "./RegisterForm";
import { isOpenRegistrationActive } from "@/lib/auth";
import { CaptchaProvider } from "@/components/ui/CaptchaProvider";
import { getCaptchaSiteKey } from "@/lib/captcha";
import { getSessionUser } from "@/lib/session-user";
import { headers } from "next/headers";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getRequestTranslator();
  return { title: tr("Ui.Auth.registerMetadataTitle") };
}

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const [{ email }, openRegistration, sessionUser] = await Promise.all([
    searchParams,
    isOpenRegistrationActive(),
    getSessionUser(),
  ]);
  const initialEmail = typeof email === "string" && email.includes("@") ? email.trim() : "";
  return (
    <CaptchaProvider
      siteKey={getCaptchaSiteKey()}
      bypass={sessionUser?.role === "ADMIN"}
      nonce={nonce}
    >
      <RegisterForm openRegistration={openRegistration} initialEmail={initialEmail} />
    </CaptchaProvider>
  );
}
