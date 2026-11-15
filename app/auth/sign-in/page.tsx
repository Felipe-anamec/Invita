import { getRequestTranslator } from "@/i18n/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SignInForm from "./SignInForm";
import { isOpenRegistrationActive } from "@/lib/auth";
import { CaptchaProvider } from "@/components/ui/CaptchaProvider";
import { getCaptchaSiteKey } from "@/lib/captcha";
import { getSessionUser } from "@/lib/session-user";
import { headers } from "next/headers";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getRequestTranslator();
  return { title: tr("Ui.Auth.signInMetadataTitle") };
}

export const dynamic = "force-dynamic";

export default async function SignInPage(props: { searchParams: Promise<{ redirect?: string }> }) {
  const sessionUser = await getSessionUser();
  if (sessionUser) redirect("/dashboard");

  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const { redirect: nextPath } = await props.searchParams;
  const openRegistration = await isOpenRegistrationActive();
  return (
    <CaptchaProvider siteKey={getCaptchaSiteKey()} bypass={false} nonce={nonce}>
      <SignInForm openRegistration={openRegistration} redirect={nextPath} />
    </CaptchaProvider>
  );
}
