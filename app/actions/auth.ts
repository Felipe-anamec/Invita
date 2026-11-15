"use server";

import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { resolveLocale, LOCALE_COOKIE } from "@/i18n/config";
import { getRequestTranslator } from "@/i18n/server";
import { createMagicLink, registerParticipant, isOpenRegistrationActive } from "@/lib/auth";
import { sendMagicLinkEmail } from "@/lib/email";
import { sendMagicLinkSms } from "@/lib/sms";
import { SendMagicLinkSchema, RegisterHostSchema } from "@/lib/schemas";
import { rateLimit } from "@/lib/rateLimit";
import { getClientIp, isTrustedIpConfigured } from "@/lib/clientIp";
import { assertCaptcha } from "@/lib/captcha";

function looksLikePhone(s: string): boolean {
  return /^\+?[\d\s\-().]{7,}$/.test(s.trim()) && s.replace(/\D/g, "").length >= 7;
}

export async function sendMagicLinkAction(
  rawIdentifier: string,
  redirect?: string,
  captchaToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const t = await getRequestTranslator();
  // Validate input
  const parseResult = SendMagicLinkSchema.safeParse({ identifier: rawIdentifier });
  if (!parseResult.success) {
    return { success: false, error: t("Ui.Errors.Auth.invalidIdentifier") };
  }
  const identifier = parseResult.data.identifier;
  await assertCaptcha("signin", captchaToken);

  // SEC-45: only apply the per-IP limiter when a trusted proxy IP is configured.
  // Without one, getClientIp() collapses to loopback and this becomes a single
  // shared bucket across ALL clients — 20 sign-in attempts anywhere would lock
  // every user out. The per-identifier limiter below is the real protection in
  // that mode (as documented in lib/clientIp.ts); a proxy deployment sets
  // TRUSTED_IP_HEADER to restore per-client granularity.
  if (isTrustedIpConfigured()) {
    const ip = await getClientIp();
    const ipLimit = await rateLimit(`ip:${ip}:magic-link`, 20, 600);
    if (!ipLimit.success) {
      return {
        success: false,
        error: t("Ui.Errors.Auth.ipLimit"),
      };
    }
  }

  // Rate limit by identifier: max 5 per 10 minutes
  const idLimit = await rateLimit(`id:${identifier.toLowerCase()}:magic-link`, 5, 600);
  if (!idLimit.success) {
    return {
      success: false,
      error: t("Ui.Errors.Auth.identifierLimit"),
    };
  }

  const isPhone = looksLikePhone(identifier);
  const link = await createMagicLink(identifier, redirect);

  // A missing account used to return the same success as a real send, so the
  // screen said the mail was on its way. That hid the next step. Tell the
  // person the account does not exist and let them create one. Still send nothing.
  if (!link) {
    return { success: false, error: "account_missing" };
  }

  const recipient = await db.user.findUnique({
    where: isPhone
      ? { phone: identifier.trim().replace(/[\s\-().]/g, "") }
      : { email: identifier.toLowerCase().trim() },
    select: { preferredLocale: true },
  });
  const recipientLocale =
    recipient?.preferredLocale != null
      ? resolveLocale(recipient.preferredLocale)
      : resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  try {
    if (isPhone) {
      const phone = identifier.trim().replace(/[\s\-().]/g, "");
      await sendMagicLinkSms(phone, link, recipientLocale);
    } else {
      await sendMagicLinkEmail(identifier.toLowerCase().trim(), link, recipientLocale);
    }
  } catch (err) {
    console.error("[auth] Magic link delivery failed:", err);
    return { success: false, error: "auth_failed" };
  }

  return { success: true };
}

export async function registerHostAction(
  rawEmail: string,
  rawName: string,
  rawInviteCode: string,
  rawUnitNumber: string,
  captchaToken?: string | null
): Promise<{ success: boolean; error?: string }> {
  const t = await getRequestTranslator();
  // Validate input
  const parseResult = RegisterHostSchema.safeParse({
    email: rawEmail,
    name: rawName,
    unitNumber: rawUnitNumber,
    inviteCode: rawInviteCode,
  });
  if (!parseResult.success) {
    return { success: false, error: t("Ui.Errors.Auth.invalidRegistration") };
  }

  const { email, name, inviteCode, unitNumber } = parseResult.data;
  await assertCaptcha("register", captchaToken);
  const ip = await getClientIp();

  // Rate limit registration by IP: max 3 per hour
  const ipLimit = await rateLimit(`ip:${ip}:register`, 3, 3600);
  if (!ipLimit.success) {
    return {
      success: false,
      error: t("Ui.Errors.Auth.registrationLimit"),
    };
  }

  const openReg = await isOpenRegistrationActive();
  if (!openReg && (!inviteCode || inviteCode.trim() === "")) {
    return { success: false, error: t("Ui.Errors.Auth.inviteRequired") };
  }

  const result = await registerParticipant(email, name, inviteCode ?? "", unitNumber);

  if (result.success) {
    const link = await createMagicLink(email);
    if (link) {
      const recipient = await db.user.findUnique({
        where: { email: email.toLowerCase().trim() },
        select: { preferredLocale: true },
      });
      const locale =
        recipient?.preferredLocale != null
          ? resolveLocale(recipient.preferredLocale)
          : resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value);
      await sendMagicLinkEmail(email, link, locale);
    }
  }

  return result;
}
