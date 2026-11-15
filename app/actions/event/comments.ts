"use server";

import { eventActionMessage } from "./localization";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { logActivity } from "@/lib/activity";
import { logSafe } from "@/lib/logger";
import { AddCommentSchema } from "@/lib/schemas";
import { assertCaptcha } from "@/lib/captcha";

// ── Comments ──────────────────────────────────────────────────────────────────
export async function addComment(rawInput: unknown, captchaToken?: string | null) {
  const data = AddCommentSchema.parse(rawInput);
  await assertCaptcha("comment", captchaToken);

  // Load the event once — reused for the comments-enabled gate and the SEC-17
  // host/co-host relationship check below.
  const event = await db.event.findUnique({
    where: { id: data.eventId },
    select: {
      slug: true,
      commentsEnabled: true,
      hostId: true,
      visibility: true,
      coHosts: { select: { userId: true } },
    },
  });
  if (!event?.commentsEnabled)
    return { success: false, error: await eventActionMessage("commentsDisabled") };

  // SEC-17: authorize the author and derive the stored display name server-side.
  // Mirrors the castVote / claimPotluckItem authorization shape — host/co-host/
  // admin may comment freely; everyone else must present an approved RSVP for
  // this event. The name is never taken from the client: it comes from the user
  // record or the matched RSVP row, so a caller can't post under another
  // person's identity. It also closes the PRIVATE-event bypass: a logged-in
  // user with no host/guest relationship is rejected for PRIVATE events here
  // (rather than relying on the page.tsx visibility gate), while PUBLIC/UNLISTED
  // events — viewable by anyone — accept any logged-in user's verified name.
  const session = await getSession();
  const isHost = event.hostId === session?.userId || session?.role === "ADMIN";
  const isCohost = event.coHosts.some((ch) => ch.userId === session?.userId);

  let guestName: string;
  let rsvpId: string | null = null;

  if (session && (isHost || isCohost)) {
    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { name: true, email: true },
    });
    guestName = user?.name?.trim() || user?.email || "Host";
  } else if (session) {
    // Authenticated non-host. Look up any RSVP linked to their account.
    const rsvp = await db.rSVP.findFirst({
      where: { eventId: data.eventId, userId: session.userId },
      select: { id: true, guestName: true, approved: true },
    });
    if (rsvp) {
      // A guest with an RSVP comments under their RSVP name, but only once the
      // host has approved it — a pending RSVP can view but not comment.
      if (!rsvp.approved) {
        return { success: false, error: await eventActionMessage("commentApprovalRequired") };
      }
      guestName = rsvp.guestName;
      rsvpId = rsvp.id;
    } else if (event.visibility === "PRIVATE") {
      // No RSVP and no host/co-host relationship to a PRIVATE event — this is
      // the SEC-17 case: a logged-in user must not comment on an event they
      // have no access to.
      return { success: false, error: await eventActionMessage("commentApprovalRequired") };
    } else {
      // PUBLIC / UNLISTED events are viewable by anyone, so a logged-in user
      // with no RSVP may comment under their own verified identity (name taken
      // from the user record, never the client).
      const user = await db.user.findUnique({
        where: { id: session.userId },
        select: { name: true, email: true },
      });
      guestName = user?.name?.trim() || user?.email || "Guest";
    }
  } else {
    return { success: false, error: await eventActionMessage("unauthorized") };
  }

  // SEC-13: when replying, verify the parent comment belongs to THIS event so a
  // reply can't be threaded under a comment from a different event.
  const scope = data.scope ?? "event";
  let photoId: string | null = null;
  if (scope === "photo") {
    if (!data.photoId) {
      return { success: false, error: await eventActionMessage("invalidParentComment") };
    }
    const photo = await db.eventPhoto.findFirst({
      where: { id: data.photoId, eventId: data.eventId },
      select: { id: true },
    });
    if (!photo) {
      return { success: false, error: await eventActionMessage("invalidParentComment") };
    }
    photoId = photo.id;
  }

  let parentId: string | null = null;
  if (data.parentId) {
    const parent = await db.comment.findFirst({
      where: {
        id: data.parentId,
        eventId: data.eventId,
        scope,
        photoId,
      },
      select: { id: true },
    });
    if (!parent) {
      return { success: false, error: await eventActionMessage("invalidParentComment") };
    }
    parentId = parent.id;
  }

  let photoUrl: string | null = null;
  if (data.photoUrl) {
    const { claimCommentImage, commentAuthorKey } = await import("@/lib/comment-image-grant");
    const authorKey = commentAuthorKey(session?.userId ?? null, data.guestEditToken ?? null);
    if (!authorKey) {
      return { success: false, error: await eventActionMessage("commentPhotoRejected") };
    }
    photoUrl = await claimCommentImage({
      photoUrl: data.photoUrl,
      eventId: data.eventId,
      authorKey,
    });
    if (!photoUrl) {
      return { success: false, error: await eventActionMessage("commentPhotoRejected") };
    }
  }

  if (!data.body?.trim() && !photoUrl && !data.gifUrl) {
    return { success: false, error: await eventActionMessage("commentRsvpRequired") };
  }

  const comment = await db.comment.create({
    data: {
      eventId: data.eventId,
      guestName,
      body: data.body || "",
      photoUrl,
      gifUrl: data.gifUrl || null,
      rsvpId,
      parentId,
      scope,
      photoId,
    },
  });

  if (scope === "event") {
    const bodyPreview = (data.body || (photoUrl ? "[Foto]" : "[GIF]")).slice(0, 30);
    await logActivity(
      data.eventId,
      "comment_new",
      `${guestName} commented: "${bodyPreview}"`,
      guestName
    ).catch(logSafe("addComment"));
  }

  revalidatePath(`/e/${event.slug}`);
  return { success: true, id: comment.id };
}
