import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the request-locale boundary; translation rendering remains the real English ICU catalog.
vi.mock("@/i18n/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/i18n/server")>();
  return { ...actual, getRequestTranslator: () => actual.getTranslator("en-US") };
});

const {
  mockUserFindUnique,
  mockUserUpdate,
  mockMagicTokenCreate,
  mockMagicTokenUpdateMany,
  mockGetSession,
  mockSendMagicLinkEmail,
  mockSendMagicLinkSms,
  mockUserFindFirst,
  mockCancelUserDeletion,
  mockScheduleUserDeletion,
} = vi.hoisted(() => ({
  mockUserFindUnique: vi.fn(),
  mockUserUpdate: vi.fn(),
  mockMagicTokenCreate: vi.fn(),
  mockMagicTokenUpdateMany: vi.fn(),
  mockGetSession: vi.fn(),
  mockSendMagicLinkEmail: vi.fn(),
  mockSendMagicLinkSms: vi.fn(),
  mockUserFindFirst: vi.fn(),
  mockCancelUserDeletion: vi.fn(),
  mockScheduleUserDeletion: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: {
      findUnique: mockUserFindUnique,
      update: mockUserUpdate,
      findFirst: mockUserFindFirst,
    },
    magicToken: {
      create: mockMagicTokenCreate,
      updateMany: mockMagicTokenUpdateMany,
    },
  },
}));

vi.mock("@/lib/session", () => ({ getSession: mockGetSession }));
vi.mock("@/lib/email", () => ({ sendMagicLinkEmail: mockSendMagicLinkEmail }));
vi.mock("@/lib/sms", () => ({ sendMagicLinkSms: mockSendMagicLinkSms }));
vi.mock("@/lib/account-deletion", () => ({
  scheduleUserDeletion: mockScheduleUserDeletion,
  cancelUserDeletion: mockCancelUserDeletion,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  updateProfileSettings,
  getUserProfile,
  cancelMyAccountDeletion,
} from "@/app/actions/profile";

describe("app/actions/profile.ts", () => {
  const USER_ID = "user-123";
  const USER_EMAIL = "user@example.com";
  const USER_PHONE = "+15555555555";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("updateProfileSettings", () => {
    it("throws error if unauthorized", async () => {
      mockGetSession.mockResolvedValue(null);
      await expect(updateProfileSettings({ name: "New Name" })).rejects.toThrow("Unauthorized");
    });

    it("updates name and avatar immediately", async () => {
      mockGetSession.mockResolvedValue({ userId: USER_ID, email: USER_EMAIL, role: "HOST" });
      mockUserFindUnique.mockResolvedValue({
        id: USER_ID,
        name: "Old Name",
        email: USER_EMAIL,
        phone: USER_PHONE,
      });

      const res = await updateProfileSettings({
        name: "New Name",
        avatarUrl: "/uploads/avatar.jpg",
      });

      expect(res.success).toBe(true);
      expect(mockUserUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: USER_ID },
          data: {
            name: "New Name",
            avatarUrl: "/uploads/avatar.jpg",
          },
        })
      );
    });

    it("does not change the email address", async () => {
      mockGetSession.mockResolvedValue({ userId: USER_ID, email: USER_EMAIL, role: "HOST" });
      mockUserFindUnique.mockResolvedValue({
        id: USER_ID,
        name: "Name",
        email: USER_EMAIL,
        phone: USER_PHONE,
        unitNumber: "305",
      });

      const res = await updateProfileSettings({
        name: "Name",
        unitNumber: "1517",
      });

      expect(res.success).toBe(true);
      expect(res.messages).toEqual([]);
      expect(mockMagicTokenCreate).not.toHaveBeenCalled();
      expect(mockUserUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({ unitNumber: "1517" }),
        })
      );
    });
  });

  describe("getUserProfile", () => {
    it("returns null when no session", async () => {
      mockGetSession.mockResolvedValue(null);
      const result = await getUserProfile();
      expect(result).toBeNull();
    });

    it("returns user data including notifications", async () => {
      mockGetSession.mockResolvedValue({ userId: USER_ID, email: USER_EMAIL, role: "HOST" });
      const mockUser = { id: USER_ID, name: "Joe", email: USER_EMAIL, phone: null, role: "HOST" };
      mockUserFindUnique.mockResolvedValue(mockUser);

      const result = await getUserProfile();
      expect(result).toEqual(mockUser);
    });
  });

  describe("updateProfileSettings — phone change and duplicate rejection", () => {
    beforeEach(() => {
      mockGetSession.mockResolvedValue({ userId: USER_ID, email: USER_EMAIL, role: "HOST" });
    });

    it("saves a department number once and ignores a later change", async () => {
      mockUserFindUnique.mockResolvedValue({
        id: USER_ID,
        name: "Name",
        email: USER_EMAIL,
        phone: USER_PHONE,
        unitNumber: null,
      });

      const res = await updateProfileSettings({
        name: "Name",
        unitNumber: "305",
      });

      expect(res.success).toBe(true);
      expect(mockUserUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ unitNumber: "305" }),
        })
      );
    });

    it("rejects a department number that is not 3 or 4 digits", async () => {
      mockUserFindUnique.mockResolvedValue({
        id: USER_ID,
        name: "Name",
        email: USER_EMAIL,
        phone: USER_PHONE,
        unitNumber: null,
      });

      await expect(
        updateProfileSettings({
          name: "Name",
          unitNumber: "12",
        })
      ).rejects.toThrow();
    });
  });

  describe("cancelMyAccountDeletion", () => {
    it("throws error if unauthorized", async () => {
      mockGetSession.mockResolvedValue(null);
      await expect(cancelMyAccountDeletion()).rejects.toThrow("Unauthorized");
    });

    it("cancels account deletion for the current user", async () => {
      mockGetSession.mockResolvedValue({ userId: USER_ID, email: USER_EMAIL, role: "HOST" });
      mockCancelUserDeletion.mockResolvedValue(undefined);

      const res = await cancelMyAccountDeletion();

      expect(res.success).toBe(true);
      expect(mockCancelUserDeletion).toHaveBeenCalledWith(USER_ID);
    });
  });
});
