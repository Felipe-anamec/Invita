import { getRequestTranslator } from "@/i18n/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createEvent } from "@/app/actions/createEvent";
import LocationSelector from "@/components/event/LocationSelector";
import { APP_SHELL } from "@/lib/theme";
import { getSessionUser } from "@/lib/session-user";
import {
  AppButton,
  AppCard,
  AppInput,
  FormField,
  appInputStyle,
} from "@/components/ui/AppPrimitives";
import { CaptchaForm } from "@/components/ui/CaptchaForm";
import { EventScheduleFields } from "@/components/event/EventScheduleFields";
import { EventCommunityNotice } from "@/components/event/EventCommunityNotice";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getRequestTranslator();
  return { title: tr("Ui.Dashboard.newEventMetadataTitle") };
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <AppCard
      style={{
        padding: "20px",
        marginBottom: "14px",
      }}
    >
      <h2
        style={{
          fontSize: "14px",
          fontWeight: 700,
          color: APP_SHELL.textMuted,
          textTransform: "none",
          letterSpacing: "0.02em",
          marginBottom: "16px",
        }}
      >
        {title}
      </h2>
      {children}
    </AppCard>
  );
}

export default async function NewEventPage() {
  const tr = await getRequestTranslator();

  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role === "GUEST") redirect("/auth/sign-in");

  return (
    <div style={{ maxWidth: "1040px", margin: "0 auto", padding: "32px 16px 80px" }}>
      <style>{`
        .event-new-grid { display: grid; grid-template-columns: 1fr; gap: 16px; align-items: start; }
        @media (min-width: 900px) {
          .event-new-grid { grid-template-columns: 1fr 1fr; }
        }
        .event-description {
          width: 100%;
          max-width: 100%;
          box-sizing: border-box;
          display: block;
          appearance: none;
          -webkit-appearance: none;
          background-color: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 10px;
          color: #f0ede8;
          padding: 10px 14px;
          font-size: 14px;
          font-family: inherit;
          line-height: 1.45;
          outline: none;
          resize: vertical;
        }
        .event-description::placeholder {
          color: rgba(240, 237, 232, 0.45);
        }
      `}</style>
      <CaptchaForm action={createEvent} captchaAction="event_create">
        <input type="hidden" name="timezone" value="America/Santiago" />
        <div className="event-new-grid">
          <div>
            <Card title={tr("Ui.Dashboard.eventDetails")}>
              <FormField label={tr("Ui.Dashboard.eventName")} style={{ marginBottom: "14px" }}>
                <AppInput name="title" required placeholder={tr("Ui.Dashboard.wineNightAtJaneS")} />
              </FormField>
              <FormField label={tr("Ui.Dashboard.description")} style={{ marginBottom: "0" }}>
                <textarea
                  name="description"
                  className="event-description"
                  placeholder={tr("Ui.Dashboard.comeHangOutBringABottleToShare")}
                  rows={4}
                  style={{
                    ...appInputStyle,
                    width: "100%",
                    resize: "vertical",
                    appearance: "none",
                    WebkitAppearance: "none",
                    backgroundColor: "rgba(255, 255, 255, 0.06)",
                    border: "1px solid rgba(255, 255, 255, 0.14)",
                    borderRadius: "10px",
                  }}
                />
              </FormField>
            </Card>

            <Card title={tr("Ui.Dashboard.dateTime")}>
              <EventScheduleFields
                dateLabel={tr("Ui.Dashboard.date")}
                timeLabel={tr("Ui.Dashboard.time")}
              />
            </Card>

            <Card title="Aviso para los vecinos">
              <EventCommunityNotice />
            </Card>
          </div>
          <div>
            <Card title={tr("Ui.Dashboard.location")}>
              <LocationSelector />
            </Card>

            <Card title={tr("Ui.Dashboard.visibility")}>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {(
                  [
                    [
                      "UNLISTED",
                      tr("Ui.Dashboard.unlisted"),
                      tr("Ui.Dashboard.unlistedDescription"),
                    ],
                    ["PUBLIC", tr("Ui.Dashboard.public"), tr("Ui.Dashboard.publicDescription")],
                    ["PRIVATE", tr("Ui.Dashboard.private"), tr("Ui.Dashboard.privateDescription")],
                  ] as const
                ).map(([val, label, desc]) => (
                  <label
                    key={val}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "12px",
                      padding: "12px",
                      background: APP_SHELL.cardBg,
                      border: `1px solid ${APP_SHELL.cardBorder}`,
                      borderRadius: "12px",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="visibility"
                      value={val}
                      defaultChecked={val === "UNLISTED"}
                      style={{ marginTop: "2px", accentColor: APP_SHELL.accent }}
                    />
                    <div>
                      <div
                        style={{ fontSize: "14px", fontWeight: 600, color: APP_SHELL.textPrimary }}
                      >
                        {label}
                      </div>
                      <div
                        style={{ fontSize: "12px", color: APP_SHELL.textMuted, marginTop: "2px" }}
                      >
                        {desc}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </Card>
          </div>
        </div>

        <AppButton
          type="submit"
          style={{
            width: "100%",
            marginTop: "16px",
            padding: "15px",
            fontSize: "16px",
          }}
        >
          {tr("Ui.Dashboard.createEvent")}
        </AppButton>
      </CaptchaForm>
    </div>
  );
}
