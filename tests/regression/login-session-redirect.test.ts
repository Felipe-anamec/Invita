// A signed-in browser that opens the login URL must land on the dashboard.
// The form is only for a request with no active session.

import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionUser, redirect } = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("@/lib/session-user", () => ({ getSessionUser }));
vi.mock("@/lib/auth", () => ({ isOpenRegistrationActive: async () => false }));
vi.mock("@/lib/captcha", () => ({ getCaptchaSiteKey: () => null }));
vi.mock("@/components/ui/CaptchaProvider", () => ({
  CaptchaProvider: ({ children }: { children: unknown }) => children,
}));
vi.mock("@/app/auth/sign-in/SignInForm", () => ({ default: () => null }));
vi.mock("@/i18n/server", () => ({
  getRequestTranslator: async () => (key: string) => key,
}));

import SignInPage from "@/app/auth/sign-in/page";
import LoginPage from "@/app/login/page";

const session = {
  id: "user-1",
  email: "host@example.com",
  name: "Host",
  avatarUrl: null,
  preferredLocale: "es-ES",
  role: "HOST" as const,
};

describe("login with an existing session", () => {
  beforeEach(() => {
    getSessionUser.mockReset();
    redirect.mockClear();
  });

  it("sends /login to the dashboard when the browser already has a session", async () => {
    getSessionUser.mockResolvedValue(session);
    await expect(LoginPage()).rejects.toThrow("REDIRECT:/dashboard");
  });

  it("sends /login to the sign-in form when there is no session", async () => {
    getSessionUser.mockResolvedValue(null);
    await expect(LoginPage()).rejects.toThrow("REDIRECT:/auth/sign-in");
  });

  it("sends /auth/sign-in to the dashboard when the browser already has a session", async () => {
    getSessionUser.mockResolvedValue(session);
    await expect(SignInPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "REDIRECT:/dashboard"
    );
  });

  it("renders the sign-in form when there is no session", async () => {
    getSessionUser.mockResolvedValue(null);
    const page = await SignInPage({ searchParams: Promise.resolve({ redirect: "/e/fiesta" }) });
    expect(redirect).not.toHaveBeenCalled();
    expect(page).toBeTruthy();
  });
});
