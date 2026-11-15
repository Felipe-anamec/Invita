"use client";

import { useTranslations } from "next-intl";

import { useState, useRef, useEffect, useTransition } from "react";
import { uploadCommentImage } from "@/lib/comment-image-upload";
import NextImage from "next/image";
import type { ResolvedTheme } from "@/lib/theme";
import {
  saveEventField,
  saveFeeTiers,
  saveCoverImage,
  removeCoverImage,
  addComment,
  addInfoSection,
  updateInfoSection,
  removeInfoSection,
  reorderInfoSections,
  approveRsvp,
  declineRsvp,
  addEventUpdate,
  deleteEventUpdate,
  claimPotluckItem,
  unclaimPotluckItem,
  deleteActivityEvent,
  castVote,
  addPollOption,
} from "@/app/actions/event";
import { HostBar } from "./HostBar";
import QRCode from "qrcode";
import type { EventData, GuestRsvp } from "./event-page/types";
import { resolveIconKey, ICON_SET } from "./event-page/helpers";
import { compressImage, prepareCommentImage } from "@/lib/client-image";
import { buildStyles } from "./event-page/styles";
import { ActivityFeed } from "./event-page/ActivityFeed";
import { stardustTheme } from "./event-page/stardustTheme";
import { PublicationProvider } from "./event-page/publication";
import type { EffectConfig } from "@/lib/effects";
import { EventHero } from "./event-page/EventHero";
import { GuestListSection } from "./event-page/GuestListSection";
import { GuestSharingCard } from "./event-page/GuestSharingCard";
import { InfoSectionsBlock } from "./event-page/InfoSectionsBlock";
import { PendingApprovalsCard, ApprovalMessageModal } from "./event-page/PendingApprovals";
import { PollsSection } from "./event-page/PollsSection";
import { PotluckSection } from "./event-page/PotluckSection";
import { RsvpSection } from "./event-page/RsvpSection";
import { EventPhotosBlock } from "./event-page/EventPhotosBlock";
import { FeeCard } from "./event-page/FeeCard";
import { parseFeeTiers, partyFeeRecord, type FeeTier } from "@/lib/fees";
import { ShareQrModal } from "./event-page/ShareQrModal";
import { useCaptcha } from "@/components/ui/CaptchaProvider";
import { CAPTCHA_RESPONSE_FIELD } from "@/lib/captcha-types";
import type { NotificationFeedback } from "@/lib/notifications/types";

// ── Main Component ─────────────────────────────────────────────────────────────

export function EventPage({
  event: initial,
  isHost,
  theme,
  effect: _effect = null,
  coverUploadEnabled = false,
  guestRsvp = null,
  sessionUser = null,
  channelConfig = { email: true, sms: true },
}: {
  event: EventData;
  isHost: boolean;
  theme: ResolvedTheme;
  effect?: EffectConfig | null;
  coverUploadEnabled?: boolean;
  guestRsvp?: GuestRsvp | null;
  sessionUser?: {
    email: string;
    name?: string | null;
    avatarUrl?: string | null;
    role: "GUEST" | "HOST" | "ADMIN";
  } | null;
  channelConfig?: { email: boolean; sms: boolean };
}) {
  const translate = useTranslations("Ui.Event.EventPage");

  const [event, setEvent] = useState(initial);
  const { runWithCaptcha } = useCaptcha();
  const [prevInitial, setPrevInitial] = useState(initial);
  const detailsRef = useRef<HTMLSpanElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);

  const [eventLinkCopied, setEventLinkCopied] = useState(false);

  const getAvatarUrl = (name: string, rsvpId?: string | null) => {
    // Check host
    const isHostName =
      (event.hostDisplayName && name.startsWith(event.hostDisplayName)) ||
      (event.host.name && name.startsWith(event.host.name));
    if (isHostName && event.host.avatarUrl) {
      return event.host.avatarUrl;
    }
    // Check RSVP list
    if (rsvpId) {
      const match = event.rsvps.find((r) => r.id === rsvpId);
      if (match?.user?.avatarUrl) return match.user.avatarUrl;
    }
    const matchByName = event.rsvps.find((r) => r.guestName === name);
    if (matchByName?.user?.avatarUrl) return matchByName.user.avatarUrl;
    return null;
  };

  const renderAvatar = (
    name: string,
    rsvpId?: string | null,
    customStyle: React.CSSProperties = {}
  ) => {
    const url = getAvatarUrl(name, rsvpId);
    const initial = name[0]?.toUpperCase() || "?";

    const baseAvatarStyle = {
      width: "28px",
      height: "28px",
      borderRadius: "50%",
      background: theme.avatarGradient,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "12px",
      fontWeight: 700,
      color: theme.accentFg,
      flexShrink: 0,
      minWidth: "28px",
      ...customStyle,
    };

    if (url) {
      return (
        <div
          style={{
            ...baseAvatarStyle,
            position: "relative",
            overflow: "hidden",
          }}
        >
          <NextImage
            src={url}
            alt={name}
            fill
            sizes="48px"
            style={{
              objectFit: "cover",
            }}
          />
        </div>
      );
    }
    return <div style={baseAvatarStyle as React.CSSProperties}>{initial}</div>;
  };

  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setEvent(initial);
  }

  const [guestName] = useState(guestRsvp?.guestName ?? "");
  const [guestRsvpId] = useState<string | null>(guestRsvp?.id ?? null);
  const [guestEditToken] = useState<string | null>(guestRsvp?.editToken ?? null);
  const rsvpStatus = guestRsvp?.status ?? null;
  const rsvpDone = !!guestRsvp?.id && guestRsvp.responded;
  // SEC-17 / participation gating, mirroring the server rules.
  // Polls & potluck need an APPROVED RSVP (host/co-host/admin excepted).
  // Comments are looser: a pending RSVP still can't comment, but a logged-in
  // user with NO RSVP may comment on a PUBLIC/UNLISTED event (it's publicly
  // viewable) — only PRIVATE events require a host/guest relationship.
  const isAdmin = sessionUser?.role === "ADMIN";
  const isApprovedGuest = !!guestRsvpId && (guestRsvp?.approved ?? false);
  const isPendingGuest = !!guestRsvpId && !(guestRsvp?.approved ?? false);
  // An admin browsing an event they have no relationship to may still act, but
  // is shown a notice that they are doing so without an RSVP.
  const isAdminBypass = isAdmin && !isHost && !guestRsvpId;
  // A logged-in viewer with no RSVP may comment on public/unlisted events
  // (admins anywhere); blocked on private events.
  const isLoggedInViewer = !!sessionUser && !guestRsvpId && !isHost;
  const canViewerComment = isLoggedInViewer && (isAdmin || event.visibility !== "PRIVATE");
  // Display name the current user authors content under, matching the value the
  // server derives (RSVP name for approved guests, user record otherwise).
  const selfAuthorName =
    isApprovedGuest && !isHost && !isAdmin
      ? guestName || "Guest"
      : sessionUser?.name || sessionUser?.email || guestName || "Guest";
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    section: EventData["infoSections"][number];
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const deletingSectionIds = useRef(new Set<string>());
  const [commentText, setCommentText] = useState("");
  const [commentPhoto, setCommentPhoto] = useState<File | null>(null);
  const [commentPhotoPreview, setCommentPhotoPreview] = useState<string | null>(null);
  const [commentPhotoPhase, setCommentPhotoPhase] = useState<"idle" | "preparing" | "uploading">(
    "idle"
  );
  const [commentPhotoError, setCommentPhotoError] = useState<string | null>(null);
  const commentPhotoPick = useRef(0);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [feedPage, setFeedPage] = useState(1);
  const [addingSection, setAddingSection] = useState(false);
  const [sectionDraft, setSectionDraft] = useState({
    iconKey: ICON_SET[0].key,
    content: "",
    url: "",
    title: "",
  });
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({
    iconKey: ICON_SET[0].key,
    content: "",
    url: "",
    title: "",
  });
  const [isUploading, setIsUploading] = useState(false);
  const [updateDraft, setUpdateDraft] = useState("");
  const [notifyOnUpdate, setNotifyOnUpdate] = useState(true);
  const [isPostingUpdate, setIsPostingUpdate] = useState(false);
  const [notificationFeedback, setNotificationFeedback] = useState<NotificationFeedback>(null);
  const [claimingItemId, setClaimingItemId] = useState<string | null>(null);
  const [claimName, setClaimName] = useState("");
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showShareQr, setShowShareQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [activeApproval, setActiveApproval] = useState<{
    rsvpId: string;
    type: "APPROVE" | "DECLINE";
    guestName: string;
  } | null>(null);
  const [approvalMessage, setApprovalMessage] = useState("");
  const [claimQty, setClaimQty] = useState(1);

  // Poll states
  const [newPollOptionTexts, setNewPollOptionTexts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (showShareQr && typeof window !== "undefined") {
      QRCode.toDataURL(window.location.origin + `/e/${event.slug}`, {
        width: 200,
        margin: 1,
        color: { dark: "#000000", light: "#ffffff" },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => console.error("Error generating QR code:", err));
    }
  }, [showShareQr, event.slug]);

  useEffect(() => {
    const handleScrollToHash = () => {
      const hash = window.location.hash;
      if (!hash) return;
      const id = hash.substring(1);
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

    const timer = setTimeout(handleScrollToHash, 250);

    window.addEventListener("hashchange", handleScrollToHash);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", handleScrollToHash);
    };
  }, [event]);

  const t = stardustTheme(theme);

  // Shared notice shown to pending guests on the comment, poll, and potluck
  // sections — they may view the event but cannot act until the host approves.
  const pendingNoticeStyle: React.CSSProperties = {
    marginBottom: "16px",
    padding: "10px 12px",
    borderRadius: "8px",
    background: "rgba(148,163,184,0.1)",
    border: "1px solid rgba(148,163,184,0.25)",
    fontSize: "12.5px",
    color: t.textMuted,
    lineHeight: 1.5,
  };

  const getChipStyle = (isCustom: boolean): React.CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "6px 14px",
    borderRadius: "100px",
    fontSize: "12px",
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
    transition: "all 0.2s ease",
    background: "var(--paper)",
    border: isCustom ? "1.5px dashed rgba(28, 28, 26, 0.25)" : "1px solid rgba(28, 28, 26, 0.12)",
    color: "var(--ink)",
    boxShadow: "0 1px 2px rgba(0, 0, 0, 0.03)",
  });

  // Derived
  const going = event.rsvps.filter((r) => r.status === "GOING");
  const maybe = event.rsvps.filter((r) => r.status === "MAYBE");
  const no = event.rsvps.filter((r) => r.status === "NO");
  const totalGoing = going.reduce((s, r) => s + 1 + r.plusOneCount, 0);
  const recordedFees = going.reduce((sum, rsvp) => {
    return (
      sum +
      (partyFeeRecord([
        { label: rsvp.feeLabel, amount: rsvp.feeAmount },
        ...(rsvp.plusOneGuests ?? []),
      ])?.total ?? 0)
    );
  }, 0);

  // Saves
  const save = (field: string, value: string) => {
    startTransition(async () => {
      await runWithCaptcha("event_edit", (token) => saveEventField(event.id, field, value, token));
      setEvent((e) => ({ ...e, [field]: value }));
    });
  };

  const [uploadStatus, setUploadStatus] = useState<"idle" | "compressing" | "uploading">("idle");

  const handleCoverRemove = async () => {
    startTransition(async () => {
      await removeCoverImage(event.id);
      setEvent((ev) => ({
        ...ev,
        theme: ev.theme ? { ...ev.theme, coverImageUrl: null } : ev.theme,
      }));
    });
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      setUploadStatus("compressing");
      const compressed = await compressImage(file, { maxWidth: 1600, maxHeight: 900 });
      setUploadStatus("uploading");
      const form = new FormData();
      form.append("file", compressed);
      const res = await runWithCaptcha("image_upload", (token) => {
        if (token) form.set(CAPTCHA_RESPONSE_FIELD, token);
        return fetch("/api/upload", { method: "POST", body: form });
      });
      if (!res.ok) throw new Error(await res.text());
      const { url } = (await res.json()) as { url: string };
      await runWithCaptcha("image_assign", (token) => saveCoverImage(event.id, url, token));
      setEvent((ev) => ({
        ...ev,
        theme: {
          ...(ev.theme ?? {
            baseTheme: "DARK" as const,
            gradientFrom: "#7c3aed",
            gradientTo: "#1e40af",
            accentColor: "#a855f7",
          }),
          coverImageUrl: url,
        },
      }));
    } catch (err) {
      console.error("Cover upload failed:", err);
    } finally {
      setIsUploading(false);
      setUploadStatus("idle");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const clearCommentPhoto = () => {
    setCommentPhoto(null);
    setCommentPhotoPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
  };

  const pickCommentPhoto = async (file: File | null) => {
    const generation = commentPhotoPick.current + 1;
    commentPhotoPick.current = generation;
    setCommentPhotoError(null);
    clearCommentPhoto();
    if (!file) return;
    setCommentPhotoPhase("preparing");
    try {
      const prepared = await prepareCommentImage(file);
      if (commentPhotoPick.current !== generation) return;
      const webp = new File([prepared], "comentario.webp", { type: "image/webp" });
      setCommentPhoto(webp);
      setCommentPhotoPreview(URL.createObjectURL(webp));
    } catch (error) {
      if (commentPhotoPick.current !== generation) return;
      setCommentPhotoError(error instanceof Error ? error.message : "unreadable");
    } finally {
      if (commentPhotoPick.current === generation) setCommentPhotoPhase("idle");
    }
  };

  const submitComment = async () => {
    const body = commentText.trim();
    if (!body && !commentPhoto) return;
    if (commentPhotoPhase !== "idle") return;
    let photoUrl: string | undefined;
    try {
      if (commentPhoto) {
        setCommentPhotoPhase("uploading");
        const blob = commentPhoto;
        photoUrl = await runWithCaptcha("image_upload", (token) =>
          uploadCommentImage({
            eventId: event.id,
            guestEditToken,
            blob,
            captchaToken: token,
          })
        );
      }
    } catch {
      setCommentPhotoPhase("idle");
      setCommentPhotoError("upload_failed");
      return;
    }
    setCommentPhotoPhase("idle");
    startTransition(async () => {
      const result = await runWithCaptcha("comment", (token) =>
        addComment(
          {
            eventId: event.id,
            guestName: selfAuthorName,
            body,
            photoUrl,
            guestEditToken: guestEditToken ?? undefined,
          },
          token
        )
      );
      if (result.success) {
        setCommentText("");
        clearCommentPhoto();
        setCommentPhotoError(null);
        setEvent((e) => ({
          ...e,
          comments: [
            {
              id: result.id!,
              guestName: selfAuthorName,
              body,
              photoUrl: photoUrl ?? null,
              createdAt: new Date(),
              replies: [],
            },
            ...e.comments,
          ],
        }));
        setFeedPage(1);
      } else {
        setCommentPhotoError("upload_failed");
      }
    });
  };

  const submitReply = async (parentId: string) => {
    if (!replyText.trim()) return;
    const name = selfAuthorName;

    startTransition(async () => {
      const result = await runWithCaptcha("comment", (token) =>
        addComment(
          {
            eventId: event.id,
            guestName: name,
            body: replyText.trim(),
            guestEditToken: guestEditToken ?? undefined,
            parentId,
          },
          token
        )
      );

      if (result.success) {
        setReplyText("");
        setReplyingToId(null);
        setEvent((e) => ({
          ...e,
          comments: e.comments.map((c) => {
            if (c.id === parentId) {
              return {
                ...c,
                replies: [
                  ...c.replies,
                  {
                    id: result.id!,
                    guestName: name,
                    body: replyText.trim(),
                    createdAt: new Date(),
                  },
                ],
              };
            }
            return c;
          }),
        }));
        setFeedPage(1);
      } else {
        alert(result.error || translate("failedAddReply"));
      }
    });
  };

  const commitInfoSection = async () => {
    if (!sectionDraft.content.trim() && !sectionDraft.url.trim()) return;
    startTransition(async () => {
      const result = await runWithCaptcha("event_content", (token) =>
        addInfoSection(
          {
            eventId: event.id,
            type: sectionDraft.iconKey,
            title: sectionDraft.title.trim() || null,
            content: sectionDraft.content,
            url: sectionDraft.url || null,
            order: event.infoSections.length,
          },
          token
        )
      );
      if (result.success) {
        setEvent((e) => ({
          ...e,
          infoSections: [
            ...e.infoSections,
            {
              id: result.id!,
              type: sectionDraft.iconKey,
              title: sectionDraft.title.trim() || null,
              content: sectionDraft.content,
              url: sectionDraft.url || null,
              order: e.infoSections.length,
            },
          ],
          activityEvents: result.activityEvent
            ? [result.activityEvent, ...e.activityEvents]
            : e.activityEvents,
        }));
        setAddingSection(false);
        setSectionDraft({ iconKey: ICON_SET[0].key, content: "", url: "", title: "" });
      }
    });
  };

  const deleteSection = (id: string) => {
    const section = event.infoSections.find((s) => s.id === id);
    if (!section || deletingSectionIds.current.has(id)) return;
    deletingSectionIds.current.add(id);
    // Optimistically hide; commit to DB after 5s unless undone
    setEvent((e) => ({ ...e, infoSections: e.infoSections.filter((s) => s.id !== id) }));
    if (pendingDelete) {
      clearTimeout(pendingDelete.timer);
      const previousId = pendingDelete.id;
      startTransition(() => {
        removeInfoSection(previousId).catch(() => {
          deletingSectionIds.current.delete(previousId);
        });
      });
    }
    const timer = setTimeout(() => {
      startTransition(async () => {
        try {
          const result = await removeInfoSection(id);
          if (result?.activityEvent) {
            setEvent((e) => ({
              ...e,
              activityEvents: [result.activityEvent!, ...e.activityEvents],
            }));
          }
        } catch {
          deletingSectionIds.current.delete(id);
          setEvent((e) =>
            e.infoSections.some((s) => s.id === id)
              ? e
              : {
                  ...e,
                  infoSections: [...e.infoSections, section].sort((a, b) => a.order - b.order),
                }
          );
        }
      });
      setPendingDelete(null);
    }, 5000);
    setPendingDelete({ id, section, timer });
  };

  const undoDeleteSection = () => {
    if (!pendingDelete) return;
    clearTimeout(pendingDelete.timer);
    deletingSectionIds.current.delete(pendingDelete.id);
    setEvent((e) => ({
      ...e,
      infoSections: [...e.infoSections, pendingDelete.section].sort((a, b) => a.order - b.order),
    }));
    setPendingDelete(null);
  };

  const startEditSection = (sec: EventData["infoSections"][number]) => {
    setEditingSection(sec.id);
    setEditDraft({
      iconKey: resolveIconKey(sec.type),
      content: sec.content,
      url: sec.url ?? "",
      title: sec.title ?? "",
    });
  };

  const commitEditSection = async (id: string) => {
    if (!editDraft.content.trim() && !editDraft.url.trim()) return;
    startTransition(async () => {
      await runWithCaptcha("event_content", (token) =>
        updateInfoSection(
          id,
          {
            type: editDraft.iconKey,
            title: editDraft.title.trim() || null,
            content: editDraft.content,
            url: editDraft.url || null,
          },
          token
        )
      );
      setEvent((e) => ({
        ...e,
        infoSections: e.infoSections.map((s) =>
          s.id === id
            ? {
                ...s,
                type: editDraft.iconKey,
                title: editDraft.title.trim() || null,
                content: editDraft.content,
                url: editDraft.url || null,
              }
            : s
        ),
      }));
      setEditingSection(null);
    });
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= event.infoSections.length) return;

    startTransition(async () => {
      const newSections = [...event.infoSections];
      // Swap
      const temp = newSections[index];
      newSections[index] = newSections[newIndex];
      newSections[newIndex] = temp;

      // Reassign order properties optimistically
      const orderedSections = newSections.map((sec, idx) => ({ ...sec, order: idx }));

      setEvent((e) => ({
        ...e,
        infoSections: orderedSections,
      }));

      const result = await reorderInfoSections(
        event.id,
        orderedSections.map((s) => s.id)
      );
      if (!result.success) {
        // Revert to original on failure
        setEvent((e) => ({ ...e, infoSections: event.infoSections }));
      }
    });
  };

  const postUpdate = async () => {
    if (!updateDraft.trim() || isPostingUpdate) return;
    setIsPostingUpdate(true);
    setNotificationFeedback(null);
    try {
      const result = await runWithCaptcha("event_update", (token) =>
        addEventUpdate(event.id, updateDraft.trim(), notifyOnUpdate, token)
      );
      if (result.success) {
        setNotificationFeedback(result.notifications);
        setEvent((e) => ({
          ...e,
          updates: [
            {
              id: result.id!,
              body: updateDraft.trim(),
              notifyGuests: notifyOnUpdate,
              createdAt: result.createdAt!,
            },
            ...e.updates,
          ],
        }));
        setUpdateDraft("");
        setFeedPage(1);
      }
    } finally {
      setIsPostingUpdate(false);
    }
  };

  const removeUpdate = (id: string) => {
    startTransition(async () => {
      await deleteEventUpdate(id);
      setEvent((e) => ({ ...e, updates: e.updates.filter((u) => u.id !== id) }));
    });
  };

  const claimItem = async (itemId: string, name: string) => {
    const result = await claimPotluckItem(itemId, name, claimQty, guestEditToken ?? undefined);
    if (result.success && result.claim) {
      // Cast the claim to match the type expected in claims array (Date for createdAt)
      const newClaim = {
        ...result.claim,
        createdAt: new Date(result.claim.createdAt),
      };
      setEvent((e) => ({
        ...e,
        potluckItems: e.potluckItems.map((i) =>
          i.id === itemId ? { ...i, claims: [...i.claims, newClaim] } : i
        ),
        activityEvents: result.activityEvent
          ? [result.activityEvent, ...e.activityEvents]
          : e.activityEvents,
      }));
      setClaimingItemId(null);
      setClaimName("");
      setClaimQty(1);
    }
  };

  const unclaimItem = async (itemId: string, name: string) => {
    const result = await unclaimPotluckItem(itemId, name, guestEditToken ?? undefined);
    if (result.success) {
      setEvent((e) => ({
        ...e,
        potluckItems: e.potluckItems.map((i) =>
          i.id === itemId ? { ...i, claims: i.claims.filter((c) => c.guestName !== name) } : i
        ),
        activityEvents: result.activityEvent
          ? [result.activityEvent, ...e.activityEvents]
          : e.activityEvents,
      }));
    }
  };

  const handleVote = async (pollId: string, pollOptionId: string, isVoted: boolean) => {
    const voter = isHost ? "Host" : guestName;
    if (!voter) return;

    // Optimistic Update
    setEvent((e) => {
      const updatedPolls = e.polls.map((p) => {
        if (p.id !== pollId) return p;

        const updatedOptions = p.options.map((opt) => {
          if (isVoted) {
            if (!p.multiChoice && opt.id !== pollOptionId) {
              return {
                ...opt,
                votes: opt.votes.filter((v) => v.voterName !== voter),
              };
            }
            if (opt.id === pollOptionId) {
              const alreadyVoted = opt.votes.some((v) => v.voterName === voter);
              return {
                ...opt,
                votes: alreadyVoted
                  ? opt.votes
                  : [
                      ...opt.votes,
                      { id: `temp-vote-${Date.now()}`, voterName: voter, createdAt: new Date() },
                    ],
              };
            }
          } else {
            if (opt.id === pollOptionId) {
              return {
                ...opt,
                votes: opt.votes.filter((v) => v.voterName !== voter),
              };
            }
          }
          return opt;
        });

        return { ...p, options: updatedOptions };
      });

      return { ...e, polls: updatedPolls };
    });

    try {
      await castVote(pollId, pollOptionId, voter, isVoted, guestEditToken ?? undefined);
    } catch (err) {
      console.error(translate("failedCastVote"), err);
    }
  };

  const handleAddPollOption = async (pollId: string) => {
    const optionText = newPollOptionTexts[pollId]?.trim();
    if (!optionText) return;

    const voter = isHost ? "Host" : guestName;
    if (!voter) return;

    startTransition(async () => {
      try {
        const result = await runWithCaptcha("poll_option", (token) =>
          addPollOption(pollId, optionText, voter, guestEditToken ?? undefined, token)
        );
        if (result.success) {
          setEvent((e) => {
            const updatedPolls = e.polls.map((p) => {
              if (p.id !== pollId) return p;
              return {
                ...p,
                options: [
                  ...p.options,
                  {
                    id: result.id!,
                    text: optionText,
                    creatorName: isHost ? null : voter,
                    createdAt: new Date(),
                    votes: [],
                  },
                ],
              };
            });
            return { ...e, polls: updatedPolls };
          });

          setNewPollOptionTexts((prev) => ({ ...prev, [pollId]: "" }));
        }
      } catch (err) {
        console.error(translate("failedAddOption"), err);
      }
    });
  };

  const removeActivityEvent = (id: string) => {
    setEvent((e) => ({ ...e, activityEvents: e.activityEvents.filter((a) => a.id !== id) }));
    deleteActivityEvent(id).catch((err) =>
      console.error(translate("failedDeleteActivityEvent"), err)
    );
  };

  const handleApprove = (rsvpId: string, message?: string) => {
    startTransition(async () => {
      const result = await runWithCaptcha("rsvp_moderation", (token) =>
        approveRsvp(rsvpId, message, token)
      );
      if (result.success) {
        const pending = event.pendingRsvps.find((r) => r.id === rsvpId);
        setEvent((e) => ({
          ...e,
          pendingRsvps: e.pendingRsvps.filter((r) => r.id !== rsvpId),
          rsvps: pending
            ? [
                ...e.rsvps,
                {
                  id: pending.id,
                  guestName: pending.guestName,
                  status: pending.status,
                  plusOneCount: pending.plusOneCount,
                  note: null,
                  createdAt: pending.createdAt,
                },
              ]
            : e.rsvps,
        }));
      }
    });
  };

  const handleDecline = (rsvpId: string, message?: string) => {
    startTransition(async () => {
      const result = await runWithCaptcha("rsvp_moderation", (token) =>
        declineRsvp(rsvpId, message, token)
      );
      if (result.success) {
        setEvent((e) => ({ ...e, pendingRsvps: e.pendingRsvps.filter((r) => r.id !== rsvpId) }));
      }
    });
  };

  // ── Styles ──────────────────────────────────────────────────────────────────

  const S = buildStyles(t);

  // ── Render ───────────────────────────────────────────────────────────────────

  S.page.background = "transparent";
  S.page.color = "#F0EDE8";
  S.container.padding = "12px 16px 120px";

  const confirmHref = `/e/${event.slug}/rsvp?status=GOING${guestEditToken ? `&token=${guestEditToken}` : ""}`;

  return (
    <PublicationProvider>
      <div style={S.page} data-publication="stardust">
        <style>{`
        .chip-button {
          transition: all 0.2s ease !important;
        }
        .chip-button:hover {
          opacity: 0.85 !important;
          transform: scale(1.03) !important;
        }
        .chip-button:active {
          transform: scale(0.97) !important;
        }
      `}</style>
        {/* ── Top nav ── */}

        <div style={S.container}>
          <EventHero
            event={event}
            setEvent={setEvent}
            detailsRef={detailsRef}
            titleRef={titleRef}
            fileInputRef={fileInputRef}
            renderAvatar={renderAvatar}
            isUploading={isUploading}
            isPending={isPending}
            t={t}
            save={save}
            uploadStatus={uploadStatus}
            handleCoverRemove={handleCoverRemove}
            handleCoverUpload={handleCoverUpload}
            isHost={isHost}
            coverUploadEnabled={coverUploadEnabled}
            confirmHref={confirmHref}
          >
            <InfoSectionsBlock
              event={event}
              t={t}
              S={S}
              isHost={isHost}
              pendingDelete={pendingDelete}
              addingSection={addingSection}
              setAddingSection={setAddingSection}
              sectionDraft={sectionDraft}
              setSectionDraft={setSectionDraft}
              editingSection={editingSection}
              setEditingSection={setEditingSection}
              editDraft={editDraft}
              setEditDraft={setEditDraft}
              getChipStyle={getChipStyle}
              commitInfoSection={commitInfoSection}
              deleteSection={deleteSection}
              undoDeleteSection={undoDeleteSection}
              startEditSection={startEditSection}
              commitEditSection={commitEditSection}
              moveSection={moveSection}
            />
          </EventHero>

          {/* ── Desktop-First Asymmetric 2-Column Grid ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mt-8">
            {/* Main Column (Left, 8 cols out of 12) */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              <EventPhotosBlock
                event={event}
                isHost={isHost}
                isApprovedGuest={isApprovedGuest}
                guestEditToken={guestEditToken}
                guestRsvpId={guestRsvpId}
                theme={t}
                canComment={
                  event.commentsEnabled && (isHost || isApprovedGuest || canViewerComment)
                }
                authorName={selfAuthorName}
              />

              <PollsSection
                event={event}
                isPending={isPending}
                t={t}
                S={S}
                isHost={isHost}
                rsvpStatus={rsvpStatus}
                rsvpDone={rsvpDone}
                guestName={guestName}
                isPendingGuest={isPendingGuest}
                newPollOptionTexts={newPollOptionTexts}
                setNewPollOptionTexts={setNewPollOptionTexts}
                pendingNoticeStyle={pendingNoticeStyle}
                handleVote={handleVote}
                handleAddPollOption={handleAddPollOption}
              />

              <PotluckSection
                event={event}
                t={t}
                S={S}
                isHost={isHost}
                rsvpStatus={rsvpStatus}
                guestName={guestName}
                isPendingGuest={isPendingGuest}
                pendingNoticeStyle={pendingNoticeStyle}
                claimingItemId={claimingItemId}
                setClaimingItemId={setClaimingItemId}
                claimName={claimName}
                setClaimName={setClaimName}
                claimQty={claimQty}
                setClaimQty={setClaimQty}
                claimItem={claimItem}
                unclaimItem={unclaimItem}
              />

              <GuestListSection
                event={event}
                renderAvatar={renderAvatar}
                t={t}
                isHost={isHost}
                going={going}
                maybe={maybe}
                no={no}
                totalGoing={totalGoing}
              />

              <ActivityFeed
                event={event}
                renderAvatar={renderAvatar}
                isPending={isPending}
                t={t}
                S={S}
                isHost={isHost}
                isPendingGuest={isPendingGuest}
                isApprovedGuest={isApprovedGuest}
                isAdminBypass={isAdminBypass}
                canViewerComment={canViewerComment}
                selfAuthorName={selfAuthorName}
                pendingNoticeStyle={pendingNoticeStyle}
                guestRsvpId={guestRsvpId}
                commentText={commentText}
                setCommentText={setCommentText}
                commentPhotoPreview={commentPhotoPreview}
                commentPhotoPhase={commentPhotoPhase}
                commentPhotoError={commentPhotoError}
                pickCommentPhoto={pickCommentPhoto}
                clearCommentPhoto={clearCommentPhoto}
                replyingToId={replyingToId}
                setReplyingToId={setReplyingToId}
                replyText={replyText}
                setReplyText={setReplyText}
                feedPage={feedPage}
                setFeedPage={setFeedPage}
                updateDraft={updateDraft}
                setUpdateDraft={setUpdateDraft}
                notifyOnUpdate={notifyOnUpdate}
                setNotifyOnUpdate={setNotifyOnUpdate}
                isPostingUpdate={isPostingUpdate}
                notificationFeedback={notificationFeedback}
                submitComment={submitComment}
                submitReply={submitReply}
                postUpdate={postUpdate}
                removeUpdate={removeUpdate}
                removeActivityEvent={removeActivityEvent}
              />
            </div>

            {/* Sticky Sidebar Rail (Right, 4 cols out of 12) */}
            <div className="lg:col-span-4 flex flex-col gap-6 lg:sticky lg:top-24">
              <RsvpSection
                event={event}
                t={t}
                isHost={isHost}
                guestEditToken={guestEditToken}
                rsvpStatus={rsvpStatus}
                rsvpDone={rsvpDone}
                rsvpApproved={guestRsvp?.approved ?? true}
              />

              <FeeCard
                tiers={parseFeeTiers(event.feeTiers)}
                isHost={isHost}
                recordedTotal={recordedFees}
                onSave={(tiers: FeeTier[]) => {
                  startTransition(async () => {
                    await runWithCaptcha("event_edit", (token) =>
                      saveFeeTiers(event.id, tiers, token)
                    );
                    setEvent((current) => ({ ...current, feeTiers: tiers }));
                  });
                }}
              />

              <PendingApprovalsCard
                event={event}
                renderAvatar={renderAvatar}
                isPending={isPending}
                t={t}
                isHost={isHost}
                setActiveApproval={setActiveApproval}
              />

              <GuestSharingCard
                event={event}
                t={t}
                isHost={isHost}
                eventLinkCopied={eventLinkCopied}
                setEventLinkCopied={setEventLinkCopied}
                setShowShareQr={setShowShareQr}
              />
            </div>
          </div>

          <p
            style={{
              textAlign: "center",
              marginTop: "64px",
              fontSize: "12px",
              color: t.textMuted,
              opacity: 0.6,
            }}
            className="font-mono uppercase tracking-wider"
          >
            Invita &bull; Encuentros y Celebraciones
          </p>
        </div>

        {/* ── Host Bar ── */}
        {isHost && (
          <HostBar
            eventId={event.id}
            eventSlug={event.slug}
            theme={t}
            visibility={event.visibility}
            channelConfig={channelConfig}
          />
        )}

        <ShareQrModal
          t={t}
          showShareQr={showShareQr}
          setShowShareQr={setShowShareQr}
          qrDataUrl={qrDataUrl}
          setQrDataUrl={setQrDataUrl}
        />

        <ApprovalMessageModal
          t={t}
          S={S}
          activeApproval={activeApproval}
          setActiveApproval={setActiveApproval}
          approvalMessage={approvalMessage}
          setApprovalMessage={setApprovalMessage}
          handleApprove={handleApprove}
          handleDecline={handleDecline}
        />
      </div>
    </PublicationProvider>
  );
}
