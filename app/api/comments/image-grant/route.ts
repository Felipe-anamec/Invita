import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { assertCaptcha, CaptchaVerificationError } from "@/lib/captcha";
import { rateLimit } from "@/lib/rateLimit";
import { getClientIp } from "@/lib/clientIp";
import { findApprovedGuestByToken } from "@/app/actions/event/shared";
import { COMMENT_IMAGE_MAX_BYTES } from "@/lib/comment-image";
import { commentAuthorKey, issueCommentImageGrant } from "@/lib/comment-image-grant";

export async function POST(request: Request) {
  let body: {
    eventId?: unknown;
    guestEditToken?: unknown;
    bytes?: unknown;
    captchaToken?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const guestEditToken = typeof body.guestEditToken === "string" ? body.guestEditToken : null;
  const bytes = body.bytes;
  if (!eventId || typeof bytes !== "number") {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > COMMENT_IMAGE_MAX_BYTES) {
    return NextResponse.json({ error: "La foto preparada es demasiado grande." }, { status: 400 });
  }

  try {
    await assertCaptcha(
      "image_upload",
      typeof body.captchaToken === "string" ? body.captchaToken : null
    );
  } catch (error) {
    if (error instanceof CaptchaVerificationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: "No se pudo verificar el envío." }, { status: 400 });
  }

  const ip = await getClientIp();
  const ipLimit = await rateLimit(`comment-image:ip:${ip}`, 30, 3600);
  if (!ipLimit.success) {
    return NextResponse.json({ error: "Demasiadas fotos. Inténtalo más tarde." }, { status: 429 });
  }

  const event = await db.event.findUnique({
    where: { id: eventId },
    select: {
      commentsEnabled: true,
      hostId: true,
      visibility: true,
      coHosts: { select: { userId: true } },
    },
  });
  if (!event?.commentsEnabled) {
    return NextResponse.json({ error: "Los comentarios están desactivados." }, { status: 403 });
  }

  const session = await getSession();
  const isHost = event.hostId === session?.userId || session?.role === "ADMIN";
  const isCohost = event.coHosts.some((cohost) => cohost.userId === session?.userId);
  let allowed = false;
  if (session && (isHost || isCohost)) {
    allowed = true;
  } else if (session) {
    const rsvp = await db.rSVP.findFirst({
      where: { eventId, userId: session.userId },
      select: { approved: true },
    });
    allowed = rsvp ? rsvp.approved : event.visibility !== "PRIVATE";
  } else {
    allowed = Boolean(await findApprovedGuestByToken(guestEditToken, eventId));
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "No puedes adjuntar una foto a este evento." },
      { status: 403 }
    );
  }

  const authorKey = commentAuthorKey(session?.userId ?? null, guestEditToken);
  if (!authorKey) {
    return NextResponse.json(
      { error: "No puedes adjuntar una foto a este evento." },
      { status: 403 }
    );
  }

  const granted = await issueCommentImageGrant({ eventId, authorKey, bytes });
  if (!granted) {
    return NextResponse.json(
      { error: "El almacenamiento de fotos no está disponible." },
      { status: 503 }
    );
  }
  return NextResponse.json(granted);
}
