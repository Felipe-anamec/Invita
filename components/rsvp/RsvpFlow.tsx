"use client";

import { useTranslations, useLocale } from "next-intl";

import { useEffect, useState, useTransition } from "react";
import { addRSVP, lookupDepartmentQuota, updateRSVP, updateRsvpAsHost } from "@/app/actions/event";
import type { ResolvedTheme } from "@/lib/theme";
import { Check } from "lucide-react";
import { EventAtmosphere } from "@/components/event/EventAtmosphere";
import type { EffectConfig } from "@/lib/effects";
import {
  RSVP_RESPONSE_STATUSES,
  RSVP_STATUS_EMOJIS,
  RsvpStatusChoice,
  type RsvpResponseStatus,
} from "./status";
import { useCaptcha } from "@/components/ui/CaptchaProvider";
import { formatClp, parseFeeTiers, parseStoredFeeCounts, storedFeeSummary } from "@/lib/fees";
import { departmentGuestLimit } from "@/lib/department-limit";

type SessionUser = {
  email: string;
  name: string | null;
  unitNumber?: string | null;
  avatarUrl: string | null;
  role: "GUEST" | "HOST" | "ADMIN";
};

type RsvpField = {
  id: string;
  label: string;
  fieldType: string;
  required: boolean;
  options: string | null;
};

const parseOptions = (optionsStr: string | null): string[] => {
  if (!optionsStr) return [];
  try {
    const parsed = JSON.parse(optionsStr);
    if (Array.isArray(parsed)) {
      return parsed.map(String);
    }
  } catch {
    // Fall back to newline splitting
  }
  return optionsStr
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
};

type EventData = {
  id: string;
  slug: string;
  title: string;
  startAt: Date;
  endAt: Date | null;
  timezone: string;
  locationName: string | null;
  plusOneAllowed: boolean;
  plusOneMax: number;
  plusOneNamesRequired: boolean;
  maybeEnabled: boolean;
  questionnaireEnabled: boolean;
  rsvpFields: RsvpField[];
  feeTiers?: unknown;
  communityNoticeEnabled?: boolean;
  communityNotice?: string | null;
  polls?: { id: string; question: string }[];
  potluckItems?: { id: string; label: string }[];
};

type ExistingRsvp = {
  id: string;
  editToken: string;
  guestName: string;
  unitNumber?: string | null;
  status: "GOING" | "MAYBE" | "NO";
  plusOneCount: number;
  note: string | null;
  plusOneGuests: { name: string; order: number; feeLabel?: string | null }[];
  feeLabel?: string | null;
  feeCounts?: unknown;
  answers: { rsvpFieldId: string; value: string }[];
  /** Whether the RSVP row has an email or phone; the contact itself stays server-side. */
  hasContact: boolean;
  responded: boolean;
};

export function RsvpFlow({
  event,
  theme,
  effect = null,
  initialStatus,
  existingRsvp,
  returnPath,
  sessionUser = null,
  departmentQuota,
  channelConfig = { email: true, sms: true },
  organizerOverride = false,
  readOnlyReason,
}: {
  event: EventData;
  theme: ResolvedTheme;
  effect?: EffectConfig | null;
  initialStatus?: "GOING" | "MAYBE" | "NO";
  existingRsvp?: ExistingRsvp;
  returnPath?: string;
  sessionUser?: SessionUser | null;
  departmentQuota?: { limit: number; used: number };
  channelConfig?: { email: boolean; sms: boolean };
  organizerOverride?: boolean;
  readOnlyReason?: string;
}) {
  const notificationText = useTranslations("Ui.Notifications");
  const translate = useTranslations("Ui.Rsvp.RsvpFlow");
  const statusLabel = useTranslations("Ui.Rsvp.status");
  const locale = useLocale();

  const t = theme;
  const isEdit = !!existingRsvp;
  // An invited guest answers for the first time through their edit link. Pin
  // that at mount: the post-submit refresh marks the RSVP responded, which must
  // not flip the done screen to "updated".
  const [firstResponse] = useState(isEdit && !organizerOverride && !existingRsvp?.responded);
  const showUpdateCopy = isEdit && !firstResponse;

  const [step, setStep] = useState(1);
  const [status, setStatus] = useState<RsvpResponseStatus>(
    initialStatus ?? existingRsvp?.status ?? "GOING"
  );
  const accountName = sessionUser?.name?.trim() ?? "";
  const accountEmail = sessionUser?.email?.trim() ?? "";
  const accountUnit =
    sessionUser?.unitNumber && /^\d{3,4}$/.test(sessionUser.unitNumber)
      ? sessionUser.unitNumber
      : "";
  const feeTiers = parseFeeTiers(event.feeTiers);
  const [name, setName] = useState(existingRsvp?.guestName || accountName);
  const [unitNumber, setUnitNumber] = useState(existingRsvp?.unitNumber || accountUnit);
  const [email, setEmail] = useState(accountEmail);
  const [phone, setPhone] = useState("");
  const [plusOneNames, setPlusOneNames] = useState<string[]>([]);
  const [feeCounts, setFeeCounts] = useState<Record<string, number>>(() => {
    const initial = Object.fromEntries(feeTiers.map((tier) => [tier.label, 0]));
    for (const row of parseStoredFeeCounts(existingRsvp?.feeCounts)) {
      if (row.label in initial) initial[row.label] = row.count;
    }
    return initial;
  });
  const [quota, setQuota] = useState(
    departmentQuota ?? { limit: departmentGuestLimit(event), used: 0 }
  );
  const [answers, setAnswers] = useState<Record<string, string>>(
    existingRsvp
      ? Object.fromEntries(existingRsvp.answers.map((a) => [a.rsvpFieldId, a.value]))
      : {}
  );
  const [done, setDone] = useState(false);
  // After a create, the Server Action's automatic page refresh re-requests the
  // RSC payload with the new ?token= URL, so `existingRsvp` arrives on the next
  // render and flips `isEdit` while the success screen is showing. This flag
  // pins the "You're in!" heading for the RSVP created in this mount.
  const [justCreated, setJustCreated] = useState(false);
  const [savedEditToken, setSavedEditToken] = useState(existingRsvp?.editToken ?? "");
  const [linkCopied, setLinkCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { runWithCaptcha } = useCaptcha();

  // Edit links reach guests through the contact on file (invitation or
  // confirmation), so only a contactless RSVP needs the copy-link fallback.
  const contactOnFile = existingRsvp ? existingRsvp.hasContact : !!(email.trim() || phone.trim());

  const hasQuestionnaire = status !== "NO" && event.rsvpFields.length > 0;
  const maxStep = hasQuestionnaire ? 2 : 1;

  const feesApply = feeTiers.length > 0 && status === "GOING";
  const remaining = Math.max(0, quota.limit - quota.used);
  const clampedFeeCounts = (() => {
    const next = { ...feeCounts };
    let used = 0;
    for (const tier of feeTiers) {
      const room = Math.max(0, remaining - used);
      const count = Math.min(next[tier.label] ?? 0, room);
      next[tier.label] = count;
      used += count;
    }
    return next;
  })();
  const feeHeadcount = feeTiers.reduce((sum, tier) => sum + (clampedFeeCounts[tier.label] ?? 0), 0);
  const plainHeadcount = 1 + plusOneNames.length;
  const headcount = feesApply ? feeHeadcount : plainHeadcount;
  const plusOneCount = status === "GOING" ? Math.max(0, headcount - 1) : 0;
  const feeCountList = feeTiers.map((tier) => ({
    label: tier.label,
    count: clampedFeeCounts[tier.label] ?? 0,
    amount: tier.amount,
  }));
  const feeRecord = storedFeeSummary(feeCountList.filter((row) => row.count > 0));

  useEffect(() => {
    if (!/^\d{3,4}$/.test(unitNumber)) return;
    let cancelled = false;
    lookupDepartmentQuota(event.id, unitNumber, existingRsvp?.id).then((result) => {
      if (!cancelled && result) setQuota(result);
    });
    return () => {
      cancelled = true;
    };
  }, [event.id, existingRsvp?.id, unitNumber]);

  const setAnswerValue = (fieldId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
  };

  const checkboxToggle = (fieldId: string, opt: string) => {
    const current = (answers[fieldId] ?? "").split(",").filter(Boolean);
    const checked = current.includes(opt);
    const next = checked ? current.filter((x) => x !== opt) : [...current, opt];
    setAnswerValue(fieldId, next.join(","));
  };

  const requiredUnanswered = event.rsvpFields.filter((f) => f.required && !answers[f.id]?.trim());

  const unitIsValid = /^\d{3,4}$/.test(unitNumber);
  const partyFits = status !== "GOING" || (headcount >= 1 && headcount <= remaining);
  const canProceedStep1 = name.trim().length > 0 && unitIsValid && partyFits;

  const handleContinue = () => {
    if (step < maxStep) {
      setStep(2);
      return;
    }
    submit();
  };

  const submit = () => {
    startTransition(async () => {
      setError(null);
      try {
        if (isEdit && existingRsvp) {
          const input = {
            guestName: name.trim(),
            unitNumber,
            status,
            plusOneCount,
            feeCounts: feesApply ? feeCountList : undefined,
            answers,
          };
          const result = await runWithCaptcha("rsvp_edit", (token) =>
            organizerOverride
              ? updateRsvpAsHost(existingRsvp.id, input, token)
              : updateRSVP(existingRsvp.editToken, input, token)
          );
          if (!result.success) {
            setError(result.error ?? translate("somethingWentWrong"));
            return;
          }
        } else {
          const result = await runWithCaptcha("rsvp_create", (token) =>
            addRSVP(
              {
                eventId: event.id,
                guestName: name.trim(),
                unitNumber,
                guestEmail: email.trim() || undefined,
                guestPhone: phone.trim() || undefined,
                status,
                plusOneCount,
                feeCounts: feesApply ? feeCountList : undefined,
                answers,
              },
              token
            )
          );
          if (!result.success) {
            setError(result.error ?? translate("somethingWentWrong"));
            return;
          }
          setJustCreated(true);
          if (result.editToken) {
            setSavedEditToken(result.editToken);
            if (typeof window !== "undefined") {
              const url = new URL(window.location.href);
              url.searchParams.set("token", result.editToken);
              url.searchParams.delete("status");
              window.history.replaceState({}, "", url.toString());
            }
          }
        }
        setDone(true);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : translate("somethingWentWrong"));
      }
    });
  };

  const dateStr = new Date(event.startAt).toLocaleDateString(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: event.timezone,
  });

  if (readOnlyReason && existingRsvp) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: t.pageBg,
          color: t.textPrimary,
          fontFamily: "inherit",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "77px 24px 24px",
          position: "relative",
          overflowX: "hidden",
        }}
      >
        <EventAtmosphere theme={t} effect={effect} />
        <div
          style={{
            width: "100%",
            maxWidth: "440px",
            background: t.cardBg,
            border: `1px solid ${t.cardBorder}`,
            borderRadius: t.cardRadius,
            padding: "28px 24px",
            position: "relative",
            zIndex: 1,
          }}
        >
          <div style={{ fontSize: "36px", marginBottom: "12px" }}>🔒</div>
          <h1 style={{ fontSize: "22px", fontWeight: 800, marginBottom: "8px" }}>
            {translate("rsvpEditingClosed")}
          </h1>
          <p style={{ color: t.textSecondary, fontSize: "14px", lineHeight: 1.6 }}>
            {readOnlyReason}
          </p>
          <div
            style={{
              marginTop: "20px",
              padding: "16px",
              background: "rgba(22, 20, 18, 0.78)",
              backdropFilter: "blur(18px) saturate(1.4)",
              WebkitBackdropFilter: "blur(18px) saturate(1.4)",
              border: "1px solid rgba(255, 255, 255, 0.22)",
              borderRadius: "12px",
            }}
          >
            <div style={{ fontWeight: 700 }}>{existingRsvp.guestName}</div>
            <div style={{ color: t.textSecondary, marginTop: "4px", fontSize: "14px" }}>
              {translate("partySummary", {
                status: statusLabel(existingRsvp.status),
                count: 1 + existingRsvp.plusOneCount,
              })}
            </div>
            {existingRsvp.note && (
              <p style={{ color: t.textMuted, fontSize: "13px", margin: "10px 0 0" }}>
                {existingRsvp.note}
              </p>
            )}
          </div>
          <p>
            <a
              href={`/e/${event.slug}/notifications?token=${existingRsvp.editToken}`}
              style={{ color: t.accentText }}
            >
              {notificationText("manageEvent")}
            </a>
          </p>
          <a
            href={`/e/${event.slug}?token=${existingRsvp.editToken}`}
            style={{
              display: "block",
              textAlign: "center",
              marginTop: "20px",
              color: t.accentText,
              textDecoration: "none",
              fontWeight: 700,
            }}
          >
            {translate("returnEvent")}
          </a>
        </div>
      </div>
    );
  }

  // ── Done screen ────────────────────────────────────────────────────────
  if (done) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: t.pageBg,
          color: t.textPrimary,
          fontFamily: "inherit",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "77px 24px 24px",
          position: "relative",
          overflowX: "hidden",
        }}
      >
        <EventAtmosphere theme={t} effect={effect} />
        <div
          style={{
            width: "100%",
            maxWidth: "400px",
            textAlign: "center",
            position: "relative",
            zIndex: 1,
          }}
        >
          <div style={{ fontSize: "52px", marginBottom: "16px" }}>{RSVP_STATUS_EMOJIS[status]}</div>
          <h2 style={{ fontSize: "22px", fontWeight: 800, marginBottom: "8px" }}>
            {showUpdateCopy && !justCreated
              ? translate("rsvpUpdated")
              : status === "GOING"
                ? translate("re")
                : status === "MAYBE"
                  ? translate("noted")
                  : translate("got")}
          </h2>
          <p style={{ color: t.textSecondary, fontSize: "15px", marginBottom: "28px" }}>
            {status === "GOING"
              ? translate("seeThere")
              : status === "MAYBE"
                ? translate("hopeCanMake")
                : translate("sorryCanTMake")}
          </p>
          {feesApply && feeRecord && (
            <p
              style={{
                color: t.textPrimary,
                fontSize: "14px",
                fontWeight: 700,
                marginTop: "-16px",
                marginBottom: "28px",
              }}
            >
              {feeRecord.summary}
            </p>
          )}
          {savedEditToken && !organizerOverride && (
            <p style={{ fontSize: 14, marginBottom: 24 }}>
              <a
                href={`/e/${event.slug}/notifications?token=${savedEditToken}`}
                style={{ color: t.accentText }}
              >
                {notificationText("manageEvent")}
              </a>
              <br />
              <a
                href={`/e/${event.slug}/rsvp?token=${savedEditToken}`}
                style={{ color: t.accentText }}
              >
                {notificationText("saveEditLink")}
              </a>
            </p>
          )}
          {/* An answer added to an invitation: its private link goes only to the invited contact. */}
          {!savedEditToken && contactOnFile && !organizerOverride && (
            <p
              style={{
                fontSize: "13px",
                color: t.textSecondary,
                margin: "0 0 24px",
                lineHeight: 1.5,
              }}
            >
              {translate("editLinkOnFile")}
            </p>
          )}
          {!contactOnFile && savedEditToken && (
            <div
              style={{
                background: t.inputBg,
                border: `1px solid ${t.cardBorder}`,
                borderRadius: "12px",
                padding: "16px",
                marginBottom: "24px",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  textTransform: "none",
                  color: t.accentText,
                  marginBottom: "8px",
                }}
              >
                {translate(organizerOverride ? "guestEditLink" : "saveEditLink")}
              </div>
              <p
                style={{
                  fontSize: "13px",
                  color: t.textSecondary,
                  margin: "0 0 12px",
                  lineHeight: 1.5,
                }}
              >
                {translate(organizerOverride ? "guestHasNoContact" : "sinceDidnTAddEmailOr")}
              </p>
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    background: t.cardBg,
                    border: `1px solid ${t.inputBorder}`,
                    borderRadius: "10px",
                    color: t.textPrimary,
                    fontFamily: "inherit",
                    fontSize: "12px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                  readOnly
                  value={`${typeof window !== "undefined" ? window.location.origin : ""}/e/${event.slug}?token=${savedEditToken}`}
                />
                <button
                  onClick={() => {
                    if (typeof navigator !== "undefined") {
                      navigator.clipboard.writeText(
                        `${window.location.origin}/e/${event.slug}?token=${savedEditToken}`
                      );
                      setLinkCopied(true);
                      setTimeout(() => setLinkCopied(false), 2000);
                    }
                  }}
                  style={{
                    padding: "8px 12px",
                    background: linkCopied ? "#22c55e" : t.accent,
                    border: "none",
                    borderRadius: "10px",
                    color: "#ffffff",
                    fontFamily: "inherit",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    transition: "all 0.15s ease-in-out",
                  }}
                >
                  {linkCopied ? <Check size={12} /> : null}
                  {linkCopied ? translate("copied") : translate("copy")}
                </button>
              </div>
            </div>
          )}
          {(status === "GOING" || status === "MAYBE") &&
            ((event.polls && event.polls.length > 0) ||
              (event.potluckItems && event.potluckItems.length > 0)) && (
              <div
                style={{
                  background: t.inputBg,
                  border: `1px solid ${t.cardBorder}`,
                  borderRadius: "12px",
                  padding: "16px",
                  marginBottom: "24px",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    textTransform: "none",
                    color: t.accentText,
                    marginBottom: "12px",
                  }}
                >
                  {translate("nextSteps")}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {event.polls && event.polls.length > 0 && (
                    <a
                      href={`/e/${event.slug}${savedEditToken ? `?token=${savedEditToken}` : ""}#polls`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        background: t.cardBg,
                        border: `1px solid ${t.inputBorder}`,
                        borderRadius: "10px",
                        color: t.textPrimary,
                        textDecoration: "none",
                        fontSize: "14px",
                        fontWeight: 600,
                      }}
                    >
                      <span>{translate("votePolls")}</span>
                      <span style={{ color: t.accentText }}>→</span>
                    </a>
                  )}
                  {event.potluckItems && event.potluckItems.length > 0 && (
                    <a
                      href={`/e/${event.slug}${savedEditToken ? `?token=${savedEditToken}` : ""}#potluck`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        background: t.cardBg,
                        border: `1px solid ${t.inputBorder}`,
                        borderRadius: "10px",
                        color: t.textPrimary,
                        textDecoration: "none",
                        fontSize: "14px",
                        fontWeight: 600,
                      }}
                    >
                      <span>{translate("bringSomethingPotluck")}</span>
                      <span style={{ color: t.accentText }}>→</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          <a
            href={
              returnPath ?? `/e/${event.slug}${savedEditToken ? `?token=${savedEditToken}` : ""}`
            }
            style={{
              display: "block",
              background: t.accent,
              color: t.accentFg,
              textDecoration: "none",
              borderRadius: t.btnRadius,
              padding: "14px",
              fontWeight: t.btnFontWeight as React.CSSProperties["fontWeight"],
              fontSize: "15px",
              textAlign: "center",
              boxShadow: t.accentShadow,
            }}
          >
            {returnPath ? translate("backGuestList") : translate("backEvent")}
          </a>
        </div>
      </div>
    );
  }

  // ── Shared layout wrapper ─────────────────────────────────────────────────────
  const S = {
    page: {
      minHeight: "100vh",
      background: t.pageBg,
      color: t.textPrimary,
      fontFamily: "inherit",
      paddingBottom: "80px",
      position: "relative",
      overflowX: "hidden",
    } as React.CSSProperties,
    header: {
      padding: "70px 20px 0",
      maxWidth: "600px",
      margin: "0 auto",
      position: "relative",
      zIndex: 1,
    } as React.CSSProperties,
    body: {
      maxWidth: "600px",
      margin: "0 auto",
      padding: "24px 20px 0",
      position: "relative",
      zIndex: 1,
    } as React.CSSProperties,
    footer: {
      position: "fixed",
      bottom: 0,
      left: 0,
      right: 0,
      background: t.pageBg,
      borderTop: `1px solid ${t.cardBorder}`,
      padding: "14px 20px",
      display: "flex",
      gap: "10px",
      justifyContent: "flex-end",
      zIndex: 50,
    } as React.CSSProperties,
    inp: {
      width: "100%",
      padding: "13px 16px",
      background: "rgba(22, 20, 18, 0.78)",
      backdropFilter: "blur(18px) saturate(1.4)",
      WebkitBackdropFilter: "blur(18px) saturate(1.4)",
      border: "1px solid rgba(255, 255, 255, 0.22)",
      borderRadius: "12px",
      color: t.textPrimary,
      fontFamily: "inherit",
      fontSize: "15px",
      outline: "none",
      boxSizing: "border-box",
      colorScheme: t.textPrimary === "#ffffff" ? "dark" : "light",
    } as React.CSSProperties,
    label: {
      display: "block",
      fontSize: "12px",
      fontWeight: 700,
      textTransform: "none" as const,
      letterSpacing: "0.02em",
      color: t.textMuted,
      marginBottom: "8px",
    },
    group: { marginBottom: "20px" } as React.CSSProperties,
    cancelBtn: {
      padding: "12px 22px",
      background: "transparent",
      border: `1px solid ${t.cardBorder}`,
      borderRadius: t.btnRadius,
      color: t.textMuted,
      fontFamily: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      cursor: "pointer",
    } as React.CSSProperties,
    primaryBtn: {
      padding: "12px 28px",
      background: t.accent,
      border: "none",
      borderRadius: t.btnRadius,
      color: t.accentFg,
      fontFamily: "inherit",
      fontSize: "14px",
      fontWeight: t.btnFontWeight as React.CSSProperties["fontWeight"],
      cursor: "pointer",
      boxShadow: t.accentShadow,
    } as React.CSSProperties,
  };

  // ── Step 1: Details ─────────────────────────────────────────────────────────
  if (step === 1) {
    return (
      <div style={S.page}>
        <EventAtmosphere theme={t} effect={effect} />
        <div style={S.header}>
          <a
            href={`/e/${event.slug}${savedEditToken ? `?token=${savedEditToken}` : ""}`}
            style={{
              color: t.textMuted,
              fontSize: "13px",
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "12px 0",
            }}
          >
            {translate("back")}
          </a>
          {existingRsvp && !organizerOverride && (
            <p>
              <a
                href={`/e/${event.slug}/notifications?token=${existingRsvp.editToken}`}
                style={{ color: t.accentText }}
              >
                {notificationText("manageEvent")}
              </a>
            </p>
          )}
          <div style={{ marginBottom: "20px" }}>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "none",
                letterSpacing: "0.02em",
                color: t.accentText,
                marginBottom: "4px",
              }}
            >
              {showUpdateCopy ? translate("updateRsvp") : translate("rsvp")}
            </div>
            <h1 style={{ fontSize: "22px", fontWeight: 800, margin: "0 0 4px", lineHeight: 1.2 }}>
              {event.title}
            </h1>
            <p style={{ color: t.textSecondary, fontSize: "14px", margin: 0 }}>
              {dateStr}
              {event.locationName ? ` · ${event.locationName}` : ""}
            </p>
          </div>
        </div>

        <div style={S.body}>
          {event.communityNoticeEnabled && event.communityNotice?.trim() && (
            <div
              style={{
                marginBottom: "20px",
                padding: "14px 16px",
                borderRadius: "14px",
                background: "rgba(22, 20, 18, 0.78)",
                backdropFilter: "blur(18px) saturate(1.4)",
                WebkitBackdropFilter: "blur(18px) saturate(1.4)",
                border: "1px solid rgba(243, 196, 182, 0.45)",
                color: t.textPrimary,
                fontSize: "14px",
                lineHeight: 1.55,
                whiteSpace: "pre-wrap",
              }}
            >
              {event.communityNotice.trim()}
            </div>
          )}
          {/* Status buttons */}
          <div style={{ ...S.group }}>
            <div style={{ display: "flex", gap: "10px" }}>
              {RSVP_RESPONSE_STATUSES.filter(
                (responseStatus) => responseStatus !== "MAYBE" || event.maybeEnabled
              ).map((responseStatus) => (
                <RsvpStatusChoice
                  key={responseStatus}
                  status={responseStatus}
                  active={status === responseStatus}
                  theme={t}
                  onClick={() => setStatus(responseStatus)}
                />
              ))}
            </div>
          </div>

          {(!accountName || !accountUnit || (!isEdit && !accountEmail)) && (
            <div style={S.group}>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {!accountName && (
                  <input
                    style={S.inp}
                    placeholder={translate("nameRequired")}
                    aria-label={translate("nameRequired")}
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                )}
                {!accountUnit && (
                  <>
                    <input
                      style={S.inp}
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={4}
                      placeholder="Número de departamento"
                      aria-label="Número de departamento"
                      value={unitNumber}
                      onChange={(e) => setUnitNumber(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    />
                    <span style={{ fontSize: "12px", color: t.textMuted }}>
                      Solo 3 o 4 dígitos, sin letras. Por ejemplo, 305 o 1517.
                      {unitNumber.length > 0 && !unitIsValid ? " Faltan dígitos." : ""}
                    </span>
                  </>
                )}
                {!isEdit && !accountEmail && (
                  <>
                    {channelConfig.email && (
                      <input
                        style={S.inp}
                        type="email"
                        placeholder={translate("emailOptionalUpdates")}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    )}
                    {channelConfig.sms && (
                      <input
                        style={S.inp}
                        type="tel"
                        placeholder={translate("phoneOptionalSmsUpdates")}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {status === "GOING" && remaining < 1 && (
            <p style={{ color: "#f3c4b6", fontSize: "14px", lineHeight: 1.5, margin: "0 0 16px" }}>
              {translate("departmentFull")}
            </p>
          )}

          {status === "GOING" && remaining > 0 && feesApply && (
            <div style={S.group}>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {feeTiers.map((tier) => {
                  const others = feeHeadcount - (clampedFeeCounts[tier.label] ?? 0);
                  const max = Math.max(0, remaining - others);
                  return (
                    <label key={tier.label} style={{ fontSize: "14px", color: t.textPrimary }}>
                      <span style={{ display: "block", marginBottom: "8px", fontWeight: 700 }}>
                        {translate("feeHeadcount", { name: tier.label })}
                        <span style={{ fontWeight: 500, color: t.textMuted }}>
                          {" "}
                          · {formatClp(tier.amount)}
                        </span>
                      </span>
                      <select
                        style={{ ...S.inp, cursor: "pointer" }}
                        aria-label={translate("feeHeadcount", { name: tier.label })}
                        value={clampedFeeCounts[tier.label] ?? 0}
                        onChange={(e) =>
                          setFeeCounts((current) => ({
                            ...current,
                            [tier.label]: Number(e.target.value),
                          }))
                        }
                      >
                        {Array.from({ length: max + 1 }, (_, count) => (
                          <option key={count} value={count}>
                            {count}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
                {feeHeadcount === 0 && (
                  <p style={{ fontSize: "12px", color: t.textMuted, margin: 0 }}>
                    {translate("pickAtLeastOne")}
                  </p>
                )}
                {feeRecord && (
                  <p style={{ fontSize: "13px", fontWeight: 700, margin: 0 }}>
                    {translate("accountTotal", { total: formatClp(feeRecord.total) })}
                  </p>
                )}
              </div>
            </div>
          )}

          {status === "GOING" &&
            remaining > 0 &&
            !feesApply &&
            event.plusOneAllowed &&
            event.plusOneMax > 0 && (
              <div style={S.group}>
                <div style={S.label}>{translate("attendeeCount")}</div>
                <select
                  style={{ ...S.inp, cursor: "pointer" }}
                  value={Math.min(plainHeadcount, remaining)}
                  onChange={(e) => {
                    const count = Math.max(0, parseInt(e.target.value, 10) - 1);
                    setPlusOneNames(Array.from({ length: count }, () => ""));
                  }}
                >
                  {Array.from({ length: remaining }, (_, index) => (
                    <option key={index + 1} value={index + 1}>
                      {translate("partySize", { count: index + 1 })}
                    </option>
                  ))}
                </select>
              </div>
            )}

          {error && (
            <p style={{ color: "#f87171", fontSize: "13px", marginBottom: "16px" }}>{error}</p>
          )}
        </div>

        <div style={S.footer}>
          <a
            href={`/e/${event.slug}${savedEditToken ? `?token=${savedEditToken}` : ""}`}
            style={{
              ...S.cancelBtn,
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            {translate("cancel")}
          </a>
          <button
            onClick={handleContinue}
            disabled={!canProceedStep1 || isPending}
            style={{ ...S.primaryBtn, opacity: !canProceedStep1 || isPending ? 0.5 : 1 }}
          >
            {isPending
              ? translate("saving")
              : step < maxStep
                ? translate("continue")
                : showUpdateCopy
                  ? translate("updateRsvp")
                  : translate("confirmRsvp")}
          </button>
        </div>
      </div>
    );
  }

  // ── Step 2: Questionnaire ──────────────────────────────────────────────────────────
  return (
    <div style={S.page}>
      <EventAtmosphere theme={t} effect={effect} />
      <div style={S.header}>
        <button
          onClick={() => setStep(1)}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            color: t.textMuted,
            fontSize: "13px",
            padding: "12px 0",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            fontFamily: "inherit",
          }}
        >
          {translate("back")}
        </button>
        <div style={{ marginBottom: "8px" }}>
          <h1 style={{ fontSize: "20px", fontWeight: 800, margin: "0 0 4px" }}>
            {translate("questionsHost")}
          </h1>
          <p style={{ color: t.textMuted, fontSize: "13px", margin: 0 }}>
            {translate("onlyHostCanSeeAnswers")}
          </p>
        </div>
      </div>

      <div style={S.body}>
        {event.rsvpFields.map((f) => (
          <div key={f.id} style={{ marginBottom: "20px" }}>
            <label
              style={{
                display: "block",
                fontSize: "14px",
                fontWeight: 600,
                color: t.textSecondary,
                marginBottom: "8px",
              }}
            >
              {f.label}
              {f.required && (
                <span
                  style={{ color: "#ef4444", fontSize: "12px", marginLeft: "4px", fontWeight: 400 }}
                >
                  {translate("required3")}
                </span>
              )}
            </label>
            {f.fieldType === "TEXTAREA" ? (
              <textarea
                style={{ ...S.inp, resize: "none" } as React.CSSProperties}
                rows={3}
                value={answers[f.id] ?? ""}
                onChange={(e) => setAnswerValue(f.id, e.target.value)}
              />
            ) : f.fieldType === "SELECT" ? (
              <select
                style={{ ...S.inp, cursor: "pointer" }}
                value={answers[f.id] ?? ""}
                onChange={(e) => setAnswerValue(f.id, e.target.value)}
              >
                <option value="">{translate("select")}</option>
                {parseOptions(f.options).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : f.fieldType === "CHECKBOX" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {parseOptions(f.options).map((opt) => (
                  <label
                    key={opt}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      cursor: "pointer",
                      fontSize: "14px",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={(answers[f.id] ?? "").split(",").includes(opt)}
                      onChange={() => checkboxToggle(f.id, opt)}
                      style={{ accentColor: t.accent, width: "16px", height: "16px" }}
                    />
                    {opt}
                  </label>
                ))}
              </div>
            ) : (
              <input
                style={S.inp}
                value={answers[f.id] ?? ""}
                onChange={(e) => setAnswerValue(f.id, e.target.value)}
              />
            )}
          </div>
        ))}

        {error && (
          <p style={{ color: "#f87171", fontSize: "13px", marginBottom: "16px" }}>{error}</p>
        )}
      </div>

      <div style={S.footer}>
        <button onClick={() => setStep(1)} style={S.cancelBtn}>
          {translate("back")}
        </button>
        <button
          onClick={submit}
          disabled={requiredUnanswered.length > 0 || isPending}
          style={{ ...S.primaryBtn, opacity: requiredUnanswered.length > 0 || isPending ? 0.5 : 1 }}
        >
          {isPending
            ? translate("saving")
            : showUpdateCopy
              ? translate("updateRsvp")
              : translate("submit")}
        </button>
      </div>
    </div>
  );
}
