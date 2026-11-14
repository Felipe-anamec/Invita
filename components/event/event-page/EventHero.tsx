"use client";

import { useTranslations } from "next-intl";

import { useEffect, useState } from "react";
import NextImage from "next/image";
import { Pencil, Settings } from "lucide-react";
import { InlineEdit } from "./InlineEdit";
import { DateEdit } from "./DateEdit";
import { LocationEdit } from "./LocationEdit";
import type { EventData } from "./types";
import type { ResolvedTheme } from "@/lib/theme";
import { getIconItem, resolveIconKey } from "./helpers";
import styles from "./EventHero.module.css";

export function EventHero({
  event,
  setEvent,
  detailsRef,
  titleRef,
  fileInputRef,
  renderAvatar,
  isUploading,
  isPending,
  t,
  save,
  uploadStatus,
  handleCoverRemove,
  handleCoverUpload,
  isHost,
  coverUploadEnabled,
  confirmHref,
  children,
}: {
  event: EventData;
  setEvent: React.Dispatch<React.SetStateAction<EventData>>;
  detailsRef: React.RefObject<HTMLSpanElement | null>;
  titleRef: React.RefObject<HTMLSpanElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  renderAvatar: (
    name: string,
    rsvpId?: string | null,
    customStyle?: React.CSSProperties
  ) => React.ReactNode;
  isUploading: boolean;
  isPending: boolean;
  t: ResolvedTheme;
  save: (field: string, value: string) => void;
  uploadStatus: "idle" | "compressing" | "uploading";
  handleCoverRemove: () => Promise<void>;
  handleCoverUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  isHost: boolean;
  coverUploadEnabled: boolean;
  confirmHref?: string | null;
  children?: React.ReactNode;
}) {
  const translate = useTranslations("Ui.Event.EventHero");
  const shared = useTranslations("Ui.Event.shared");
  const [addingDescription, setAddingDescription] = useState(false);
  const hasDescription = Boolean(event.description?.trim());
  const [showHostsPopup, setShowHostsPopup] = useState(false);

  useEffect(() => {
    if (!showHostsPopup) return;
    const handleOutsideClick = () => {
      setShowHostsPopup(false);
    };
    window.addEventListener("click", handleOutsideClick);
    return () => window.removeEventListener("click", handleOutsideClick);
  }, [showHostsPopup]);

  const visibleSections = event.infoSections.filter(
    (section) => section.content.trim() || Boolean(section.url?.trim())
  );
  const hostName = event.hostDisplayName ?? event.host.name ?? event.host.email;
  const knownIcons = new Set([
    "shirt",
    "utensils",
    "parking",
    "link",
    "info",
    "music",
    "gift",
    "bed",
    "mappin",
    "calendar",
    "sparkles",
    "filetext",
    "camera",
    "phone",
  ]);

  return (
    <>
      <section className={styles.hero} aria-label={event.title}>
        {event.theme?.coverImageUrl ? (
          <NextImage
            src={event.theme.coverImageUrl}
            alt={translate("coverAlt", { title: event.title })}
            fill
            priority
            sizes="100vw"
            className={styles.image}
          />
        ) : (
          <div className={styles.fallback} />
        )}
        <div className={styles.overlay} />
        {isHost && coverUploadEnabled && (
          <div
            style={{
              position: "absolute",
              top: "12px",
              right: "12px",
              display: "flex",
              gap: "6px",
              zIndex: 2,
            }}
          >
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              style={{
                background: "rgba(0,0,0,0.5)",
                backdropFilter: "blur(8px)",
                border: "none",
                borderRadius: "8px",
                padding: "6px 10px",
                cursor: isUploading ? "not-allowed" : "pointer",
                color: "#fff",
                fontSize: "12px",
                fontWeight: 600,
              }}
            >
              {uploadStatus === "compressing"
                ? translate("compressing")
                : uploadStatus === "uploading"
                  ? translate("uploading")
                  : translate("cover")}
            </button>
            {event.theme?.coverImageUrl && (
              <button
                onClick={handleCoverRemove}
                disabled={isPending}
                style={{
                  background: "rgba(0,0,0,0.5)",
                  backdropFilter: "blur(8px)",
                  border: "none",
                  borderRadius: "8px",
                  padding: "6px 10px",
                  cursor: isPending ? "not-allowed" : "pointer",
                  color: "#fff",
                  fontSize: "12px",
                  fontWeight: 600,
                }}
              >
                {translate("remove")}
              </button>
            )}
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={handleCoverUpload}
        />

        <div className={styles.content}>
          <div>
            <div className={styles.chip}>
              {renderAvatar(hostName, null, {
                width: "26px",
                height: "26px",
                minWidth: "26px",
                fontSize: "12px",
              })}
              <span>
                {translate("organizer", { name: hostName })}
                {event.coHosts.length === 1 &&
                  ` + ${event.coHosts[0].displayName || event.coHosts[0].user.name || event.coHosts[0].user.email}`}
                {event.coHosts.length > 1 && (
                  <span style={{ position: "relative" }}>
                    {" + "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowHostsPopup(!showHostsPopup);
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        color: "inherit",
                        font: "inherit",
                        cursor: "pointer",
                        textDecoration: "underline dotted",
                      }}
                    >
                      {event.coHosts.length} {translate("others")}
                    </button>
                    {showHostsPopup && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          position: "absolute",
                          top: "100%",
                          left: 0,
                          marginTop: "8px",
                          backgroundColor: "rgba(20, 20, 25, 0.95)",
                          border: "1px solid rgba(255, 255, 255, 0.08)",
                          borderRadius: "10px",
                          padding: "12px",
                          zIndex: 50,
                          minWidth: "160px",
                        }}
                      >
                        {event.coHosts.map((ch) => {
                          const name = ch.displayName || ch.user.name || ch.user.email;
                          return (
                            <div key={ch.id} style={{ fontSize: "13px", padding: "4px 0" }}>
                              {name}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </span>
                )}
              </span>
              {isHost && (
                <a
                  href={`/e/${event.slug}/settings?section=hosts`}
                  title={translate("hostSettings")}
                  style={{ color: "inherit", display: "inline-flex" }}
                >
                  <Settings size={13} />
                </a>
              )}
            </div>
          </div>

          <div className={styles.bottom}>
            <h1 className={styles.title}>
              <InlineEdit
                outerRef={titleRef}
                value={event.title}
                onSave={(v) => save("title", v)}
                placeholder={translate("eventTitle")}
                style={{
                  fontFamily: t.headingFont,
                  fontSize: "inherit",
                  fontWeight: 700,
                  letterSpacing: "-0.02em",
                  textAlign: "left",
                }}
                isHost={isHost}
              />
              {isHost && (
                <Pencil
                  size={14}
                  style={{ marginLeft: "8px", cursor: "pointer", opacity: 0.7 }}
                  onClick={() => titleRef.current?.click()}
                />
              )}
            </h1>
            <div className={styles.bar}>
              <div className={styles.panel}>
                <div className={styles.cell}>
                  <DateEdit
                    startAt={event.startAt}
                    endAt={event.endAt}
                    timezone={event.timezone}
                    eventId={event.id}
                    isHost={isHost}
                    theme={t}
                    variant="cell"
                    onSave={(start, end) => setEvent((e) => ({ ...e, startAt: start, endAt: end }))}
                    eventTitle={event.title}
                    eventDescription={event.description}
                    locationName={event.locationName}
                    virtualUrl={event.virtualUrl}
                  />
                </div>
                <div className={styles.cell}>
                  <LocationEdit
                    eventId={event.id}
                    locationType={event.locationType}
                    locationName={event.locationName}
                    locationAddress={event.locationAddress}
                    virtualUrl={event.virtualUrl}
                    isHost={isHost}
                    theme={t}
                    variant="cell"
                    onSave={(data) => setEvent((e) => ({ ...e, ...data }))}
                  />
                </div>
                {visibleSections.map((section) => {
                  const item = getIconItem(section.type);
                  const Icon = item.icon;
                  const iconKey = resolveIconKey(section.type);
                  const tagLabel = knownIcons.has(iconKey)
                    ? shared("icons." + iconKey)
                    : item.label;
                  return (
                    <div key={section.id} className={styles.cell}>
                      <div className={styles.icon}>
                        <Icon size={16} />
                      </div>
                      <div>
                        <div className={styles.label}>{tagLabel}</div>
                        {section.url ? (
                          <a
                            href={section.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.value}
                          >
                            {section.content.trim()}
                          </a>
                        ) : (
                          <div className={styles.value}>{section.content.trim()}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className={styles.cellLast}>
                <a
                  className={styles.confirm}
                  href={confirmHref ?? `/e/${event.slug}/rsvp?status=GOING`}
                >
                  {translate("confirm")}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {(hasDescription || addingDescription || isHost) && (
        <>
          <div className={styles.aboutLabel}>{translate("about")}</div>
          <section className={styles.about} aria-labelledby="event-description-heading">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 id="event-description-heading">{translate("description")}</h2>
              {isHost && hasDescription && (
                <Pencil
                  size={12}
                  style={{ color: "rgba(240,237,232,0.55)", cursor: "pointer" }}
                  onClick={() => detailsRef.current?.click()}
                />
              )}
            </div>
            {isHost && !hasDescription && !addingDescription && (
              <button
                type="button"
                onClick={() => setAddingDescription(true)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  color: "rgba(240,237,232,0.55)",
                  cursor: "pointer",
                  font: "inherit",
                  fontSize: "14px",
                }}
              >
                {translate("addDescription")}
              </button>
            )}
            {(hasDescription || addingDescription) && (
              <InlineEdit
                outerRef={detailsRef}
                value={event.description ?? ""}
                onSave={(v) => {
                  save("description", v);
                  if (!v.trim()) setAddingDescription(false);
                }}
                placeholder={translate("addDescription")}
                multiline
                style={{
                  color: "rgba(240,237,232,0.62)",
                  lineHeight: "1.7",
                  fontSize: "16px",
                  whiteSpace: "pre-wrap",
                  display: "block",
                }}
                isHost={isHost}
              />
            )}
          </section>
        </>
      )}
      {isHost ? children : null}
    </>
  );
}
