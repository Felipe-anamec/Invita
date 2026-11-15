"use server";

import { getRequestTranslator } from "@/i18n/server";
import { db } from "@/lib/db";
import { getSession, destroySession } from "@/lib/session";
import { getSessionUser } from "@/lib/session-user";
import { scheduleUserDeletion, cancelUserDeletion } from "@/lib/account-deletion";
import { revalidatePath } from "next/cache";
import { assertCaptcha } from "@/lib/captcha";

export async function updateProfileSettings(
  data: {
    name: string;
    avatarUrl?: string | null;
    unitNumber?: string;
  },
  captchaToken?: string | null
) {
  const t = await getRequestTranslator();
  const sessionUser = await getSessionUser();
  if (!sessionUser) throw new Error(t("Ui.Errors.Profile.unauthorized"));
  await assertCaptcha("profile_edit", captchaToken);

  const user = await db.user.findUnique({ where: { id: sessionUser.id } });
  if (!user) throw new Error(t("Ui.Errors.Profile.userNotFound"));

  const storedUnit = user.unitNumber && /^\d{3,4}$/.test(user.unitNumber) ? user.unitNumber : null;
  let nextUnit = storedUnit;
  if (!storedUnit && data.unitNumber?.trim()) {
    const candidate = data.unitNumber.trim();
    if (!/^\d{3,4}$/.test(candidate)) {
      throw new Error(t("Ui.Errors.EventActions.invalidUnit"));
    }
    nextUnit = candidate;
  }

  await db.user.update({
    where: { id: user.id },
    data: {
      name: data.name,
      avatarUrl: data.avatarUrl,
      ...(nextUnit && !storedUnit ? { unitNumber: nextUnit } : {}),
    },
  });

  revalidatePath("/profile");
  return { success: true, messages: [] as string[] };
}

export async function getUserProfile() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return null;

  const user = await db.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      unitNumber: true,
      avatarUrl: true,
      role: true,
      emailNotifications: true,
      smsNotifications: true,
      notificationChannel: true,
      deletionRequestedAt: true,
      deletionScheduledAt: true,
    },
  });

  return user;
}

export async function requestAccountDeletion() {
  const t = await getRequestTranslator();
  const session = await getSession();
  if (!session) throw new Error(t("Ui.Errors.Profile.unauthorized"));

  const result = await scheduleUserDeletion(session.userId);

  if ("blocked" in result) return result;

  await destroySession();
  return result;
}

export async function cancelMyAccountDeletion() {
  const t = await getRequestTranslator();
  const session = await getSession();
  if (!session) throw new Error(t("Ui.Errors.Profile.unauthorized"));

  await cancelUserDeletion(session.userId);

  revalidatePath("/profile");
  return { success: true };
}
