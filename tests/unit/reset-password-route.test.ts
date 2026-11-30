import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auth/reset-password/route";

const { requireUser, getClaims, updateUser, checkRateLimit, writeAudit } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getClaims: vi.fn(),
  updateUser: vi.fn(),
  checkRateLimit: vi.fn(),
  writeAudit: vi.fn(),
}));

vi.mock("@/lib/http", () => ({
  requireUser,
  badRequest: (error: string) => NextResponse.json({ error }, { status: 400 }),
  errorResponse: () => NextResponse.json({ error: "Unexpected error" }, { status: 500 }),
}));

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit }));
vi.mock("@/lib/audit", () => ({
  writeAudit,
  getClientIp: () => "127.0.0.1",
}));

const VALID_PHRASE = ["alpha", "bravo", "charlie", "9"].join("-");
const OTHER_PHRASE = ["delta", "echo", "foxtrot", "8"].join("-");

function recoveryClaim(age = 0) {
  return { method: "recovery", timestamp: Math.floor(Date.now() / 1000) - age };
}

function claims(amr: unknown[], sub = "user-1") {
  return { data: { claims: { sub, amr } }, error: null };
}

function request(confirmation = VALID_PHRASE, nextValue = VALID_PHRASE) {
  return new NextRequest("https://app.fundflow.test/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ password: nextValue, confirmation }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  requireUser.mockResolvedValue({
    user: { id: "user-1" },
    supabase: { auth: { getClaims, updateUser } },
  });
  getClaims.mockResolvedValue(claims([recoveryClaim()]));
  updateUser.mockResolvedValue({ error: null });
  checkRateLimit.mockResolvedValue(true);
  writeAudit.mockResolvedValue(undefined);
});

describe("POST /api/auth/reset-password", () => {
  it.each([401, 403])("preserves the authentication and MFA gates (%s)", async (status) => {
    const denied = NextResponse.json({ error: "Access denied" }, { status });
    requireUser.mockResolvedValue(denied);

    expect(await POST(request())).toBe(denied);
    expect(getClaims).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["password sign-in", () => claims([{ method: "password", timestamp: recoveryClaim().timestamp }])],
    ["legacy string claim", () => claims(["recovery"])],
    ["expired recovery", () => claims([recoveryClaim(1801)])],
    ["future recovery", () => claims([recoveryClaim(-60)])],
    ["wrong user", () => claims([recoveryClaim()], "user-2")],
    ["unverifiable claims", () => ({ data: null, error: new Error("Invalid JWT") })],
  ] as const)("rejects %s", async (_label, buildClaims) => {
    getClaims.mockResolvedValue(buildClaims());

    expect((await POST(request())).status).toBe(403);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("rejects passwords below the minimum length", async () => {
    const response = await POST(request("short", "short"));
    expect(response.status).toBe(400);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("rejects a mismatched confirmation", async () => {
    const response = await POST(request(OTHER_PHRASE));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Passwords do not match." });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("uses the current recovery session after MFA to set the password and audits the change", async () => {
    const recovery = recoveryClaim(60);
    getClaims.mockResolvedValue(claims([recovery, { method: "totp", timestamp: recovery.timestamp + 30 }]));
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(updateUser).toHaveBeenCalledExactlyOnceWith({ password: VALID_PHRASE });
    expect(writeAudit).toHaveBeenCalledWith({
      userId: "user-1",
      action: "password_reset",
      ip: "127.0.0.1",
    });
  });

  it("limits password update attempts", async () => {
    checkRateLimit.mockResolvedValue(false);
    expect((await POST(request())).status).toBe(429);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["weak_password", 400, "Choose a stronger password and try again."],
    ["same_password", 400, "Choose a password different from your current password."],
    ["unknown", 502, "Could not update your password. Try again."],
  ])("handles %s without exposing provider details", async (code, status, message) => {
    updateUser.mockResolvedValue({ error: { code, message: "Internal provider response" } });
    const response = await POST(request());

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: message });
  });
});
