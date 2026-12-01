import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/auth/callback/route";

const mockExchangeCodeForSession = vi.fn();
const mockGetClaims = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: mockGetClaims,
      exchangeCodeForSession: mockExchangeCodeForSession,
    },
  }),
}));

vi.mock("@/lib/log", () => ({
  logError: vi.fn(),
}));

describe("app/auth/callback/route GET", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to login with missing_code when code is missing", async () => {
    const req = new NextRequest("https://app.fundflow.test/auth/callback");
    const res = await GET(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://app.fundflow.test/login?error=missing_code");
    expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("redirects to login with confirmation_failed when exchange fails", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({ error: new Error("invalid code") });
    const req = new NextRequest("https://app.fundflow.test/auth/callback?code=bad-code");
    const res = await GET(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://app.fundflow.test/login?error=confirmation_failed");
    expect(mockExchangeCodeForSession).toHaveBeenCalledWith("bad-code");
  });

  it("redirects to /dashboard on successful session exchange", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({ data: { session: {} }, error: null });
    const req = new NextRequest("https://app.fundflow.test/auth/callback?code=good-code");
    const res = await GET(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://app.fundflow.test/dashboard");
    expect(mockExchangeCodeForSession).toHaveBeenCalledWith("good-code");
  });

  it("sends an invalid reset link back to the recovery request form", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({ error: new Error("invalid code") });
    const res = await GET(new NextRequest(
      "https://app.fundflow.test/auth/callback?code=bad-code&next=%2Freset-password",
    ));
    expect(res.headers.get("location")).toBe("https://app.fundflow.test/login?error=reset_link_invalid");
  });

  it.each([
    ["recovery", "/reset-password"],
    ["oauth", "/settings?section=security"],
  ])("handles the old reset destination for a %s session", async (method, destination) => {
    mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });
    mockGetClaims.mockResolvedValueOnce({
      data: { claims: { amr: [{ method, timestamp: Math.floor(Date.now() / 1000) }] } },
      error: null,
    });
    const res = await GET(new NextRequest(
      "https://app.fundflow.test/auth/callback?code=good-code&next=%2Fsettings%3Fsection%3Dsecurity",
    ));
    expect(res.headers.get("location")).toBe(`https://app.fundflow.test${destination}`);
  });
});
