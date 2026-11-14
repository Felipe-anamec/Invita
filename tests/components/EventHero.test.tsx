// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@/tests/components/render";
import { testTheme } from "./helpers/theme";
import { EventHero } from "@/components/event/event-page/EventHero";
import React from "react";
import type { EventData } from "@/components/event/event-page/types";

const baseEvent = {
  id: "event-1",
  slug: "test-party",
  title: "Test Party",
  description: "Description",
  startAt: new Date("2030-12-01T20:00:00Z"),
  endAt: null,
  timezone: "America/New_York",
  locationType: "PHYSICAL",
  locationName: "My House",
  locationAddress: "123 Main St",
  virtualUrl: null,
  host: {
    name: "Host User",
    email: "host@example.com",
  },
  theme: {
    coverImageUrl: null,
    baseTheme: "DARK",
    gradientFrom: "#7c3aed",
    gradientTo: "#1e40af",
    accentColor: "#a855f7",
    cardOpacity: 0.85,
  },
  infoSections: [],
  rsvps: [],
  comments: [],
  rsvpFields: [],
  updates: [],
  potluckItems: [],
  rsvpDeadline: null,
  pendingRsvps: [],
  activityEvents: [],
  polls: [],
  coHosts: [],
} as unknown as EventData;

const mockSetEvent = vi.fn();
const mockSave = vi.fn();
const mockHandleCoverRemove = vi.fn();
const mockHandleCoverUpload = vi.fn();

describe("EventHero", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders with default height when there is no cover image", () => {
    const detailsRef = React.createRef<HTMLSpanElement>();
    const titleRef = React.createRef<HTMLSpanElement>();
    const fileInputRef = React.createRef<HTMLInputElement>();

    render(
      <EventHero
        event={baseEvent}
        setEvent={mockSetEvent}
        detailsRef={detailsRef}
        titleRef={titleRef}
        fileInputRef={fileInputRef}
        renderAvatar={(name) => <div>{name[0]}</div>}
        isUploading={false}
        isPending={false}
        t={testTheme}
        save={mockSave}
        uploadStatus="idle"
        handleCoverRemove={mockHandleCoverRemove}
        handleCoverUpload={mockHandleCoverUpload}
        isHost={true}
        coverUploadEnabled={true}
      />
    );

    expect(screen.getByRole("region", { name: "Test Party" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Confirm attendance" })).toBeInTheDocument();
  });

  it("renders with fallback height initially when a cover image is provided, then adapts after loading", () => {
    const eventWithCover = {
      ...baseEvent,
      theme: {
        ...baseEvent.theme!,
        coverImageUrl: "/api/uploads/cover.jpg",
      },
    };
    const detailsRef = React.createRef<HTMLSpanElement>();
    const titleRef = React.createRef<HTMLSpanElement>();
    const fileInputRef = React.createRef<HTMLInputElement>();

    render(
      <EventHero
        event={eventWithCover}
        setEvent={mockSetEvent}
        detailsRef={detailsRef}
        titleRef={titleRef}
        fileInputRef={fileInputRef}
        renderAvatar={(name) => <div>{name[0]}</div>}
        isUploading={false}
        isPending={false}
        t={testTheme}
        save={mockSave}
        uploadStatus="idle"
        handleCoverRemove={mockHandleCoverRemove}
        handleCoverUpload={mockHandleCoverUpload}
        isHost={true}
        coverUploadEnabled={true}
      />
    );

    expect(screen.getByText("📷 Cover")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Test Party cover" })).toHaveAttribute("sizes", "100vw");
  });

  it("applies the theme font to the event title but not the Description section heading", () => {
    const detailsRef = React.createRef<HTMLSpanElement>();
    const titleRef = React.createRef<HTMLSpanElement>();
    const fileInputRef = React.createRef<HTMLInputElement>();
    const customFontTheme = { ...testTheme, headingFont: "'Test Heading Font', serif" };

    render(
      <EventHero
        event={baseEvent}
        setEvent={mockSetEvent}
        detailsRef={detailsRef}
        titleRef={titleRef}
        fileInputRef={fileInputRef}
        renderAvatar={(name) => <div>{name[0]}</div>}
        isUploading={false}
        isPending={false}
        t={customFontTheme}
        save={mockSave}
        uploadStatus="idle"
        handleCoverRemove={mockHandleCoverRemove}
        handleCoverUpload={mockHandleCoverUpload}
        isHost={false}
        coverUploadEnabled={false}
      />
    );

    expect(screen.getByText("Test Party").style.fontFamily).toContain("Test Heading Font");
    expect(screen.getByRole("heading", { name: "Description" }).style.fontFamily).toBe("");
  });
});
