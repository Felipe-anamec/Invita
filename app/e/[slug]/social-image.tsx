/* eslint-disable @next/next/no-img-element -- ImageResponse renders social artwork, not page content. */
import { ImageResponse } from "next/og";
import { db } from "@/lib/db";
import {
  SOCIAL_IMAGE_SIZE,
  formatSocialEventDate,
  isEventSociallyShareable,
  type SocialEvent,
  type SocialPresentation,
  resolveSocialPresentation,
} from "@/lib/event-social";

export async function renderEventSocialImage(slug: string, presentation?: SocialPresentation) {
  const { translate } = resolveSocialPresentation(presentation);
  const event = await db.event.findUnique({
    where: { slug },
    select: {
      slug: true,
      title: true,
      description: true,
      startAt: true,
      timezone: true,
      visibility: true,
      status: true,
      passwordHash: true,
      hostDisplayName: true,
      host: { select: { name: true } },
      theme: {
        select: {
          gradientFrom: true,
          gradientTo: true,
          accentColor: true,
          coverImageUrl: true,
        },
      },
    },
  });

  const shareable = isEventSociallyShareable(event);
  const { title } = getEventSocialImageCopy(event, presentation);
  const accent = "#c084fc";
  const titleSize = title.length > 60 ? 54 : title.length > 36 ? 64 : 76;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        overflow: "hidden",
        background: "linear-gradient(135deg, #312e81, #7c3aed)",
        color: "white",
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          background: "linear-gradient(135deg, rgba(10,8,20,0.42), rgba(10,8,20,0.24))",
        }}
      />
      <div
        style={{
          position: "relative",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 84px 62px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px", fontSize: 25 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: accent,
              fontWeight: 900,
            }}
          >
            I
          </div>
          <div style={{ display: "flex", fontWeight: 700 }}>Invita</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", maxWidth: 920 }}>
          <div
            style={{
              display: "flex",
              fontSize: titleSize,
              fontWeight: 900,
              lineHeight: 1.05,
              letterSpacing: "-0.035em",
              textShadow: "0 3px 18px rgba(0,0,0,0.35)",
            }}
          >
            {title}
          </div>
        </div>

        <div style={{ display: "flex", fontSize: 19, color: "rgba(255,255,255,0.72)" }}>
          {shareable ? translate("invited") : translate("openInvitation")}
        </div>
      </div>
    </div>,
    SOCIAL_IMAGE_SIZE
  );
}

type EventSocialImageSource =
  | (SocialEvent & {
      hostDisplayName?: string | null;
      host?: { name: string | null } | null;
    })
  | null
  | undefined;

export function getEventSocialImageCopy(
  event: EventSocialImageSource,
  presentation?: SocialPresentation
) {
  const { locale, translate } = resolveSocialPresentation(presentation);
  if (!isEventSociallyShareable(event)) {
    return { title: translate("genericTitle"), date: null, hostLine: null };
  }

  const hostName = event.hostDisplayName?.trim() || event.host?.name?.trim() || translate("host");
  return {
    title: event.title,
    date: formatSocialEventDate(event, locale),
    hostLine: translate("hostLine", { name: hostName }),
  };
}
