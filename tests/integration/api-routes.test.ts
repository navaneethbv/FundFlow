import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { encryptSecret } from "@/lib/crypto";

// Mocking Route Handler dependencies
const mockSyncAllForUser = vi.fn();
const mockRefreshRecurringForUser = vi.fn();
const mockSyncItemTransactions = vi.fn();
const mockSyncInvestmentsForUser = vi.fn();

vi.mock("@/lib/sync", () => ({
  syncAllForUser: (...args: unknown[]) => mockSyncAllForUser(...args),
  syncItemTransactions: (...args: unknown[]) => mockSyncItemTransactions(...args),
}));

vi.mock("@/lib/recurring", () => ({
  refreshRecurringForUser: (...args: unknown[]) => mockRefreshRecurringForUser(...args),
}));

vi.mock("@/lib/investment-sync", () => ({
  syncInvestmentsForUser: (...args: unknown[]) => mockSyncInvestmentsForUser(...args),
}));

const mockLinkTokenCreate = vi.fn();
const mockLinkTokenGet = vi.fn();
const mockItemPublicTokenExchange = vi.fn();
const mockItemGet = vi.fn();
const mockInstitutionsGetById = vi.fn();
const mockItemRemove = vi.fn();
const mockAccountsGet = vi.fn();

vi.mock("@/lib/plaid", () => ({
  getPlaidClient: () => ({
    linkTokenCreate: mockLinkTokenCreate,
    linkTokenGet: mockLinkTokenGet,
    itemPublicTokenExchange: mockItemPublicTokenExchange,
    itemGet: mockItemGet,
    institutionsGetById: mockInstitutionsGetById,
    itemRemove: mockItemRemove,
    accountsGet: mockAccountsGet,
  }),
}));

let mockDeleteUserError: Error | null = null;
let mockSupabaseFromError: Error | null = null;
let mockCronActiveUserIds: string[] | null = null;
vi.mock("@/lib/supabase/service", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/supabase/service")>();
  return {
    ...original,
    createServiceClient: () => {
      const client = original.createServiceClient();
      const originalDelete = client.auth.admin.deleteUser.bind(client.auth.admin);
      client.auth.admin.deleteUser = async (id: string) => {
        if (mockDeleteUserError) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return { data: { user: null }, error: mockDeleteUserError } as any;
        }
        return originalDelete(id);
      };

      const originalFrom = client.from.bind(client);
      client.from = (table: string) => {
        if (table === "plaid_items" && mockCronActiveUserIds !== null) {
          const builder = {
            select: () => builder,
            eq: () => Promise.resolve({
              data: mockCronActiveUserIds!.map((user_id) => ({ user_id })),
              error: null,
            }),
          };
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return builder as any;
        }
        if (mockSupabaseFromError) {
          const builder = {
            select: () => builder,
            eq: () => builder,
            delete: () => builder,
            single: () => builder,
            maybeSingle: () => builder,
            order: () => builder,
            lt: () => Promise.resolve({ data: null, error: mockSupabaseFromError }),
            then: (onfulfilled?: (value: unknown) => unknown) => {
              const res = Promise.resolve({ data: null, error: mockSupabaseFromError });
              return onfulfilled ? res.then(onfulfilled) : res;
            },
          };
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return builder as any;
        }
        return originalFrom(table);
      };

      return client;
    },
  };
});

let mockExportRowsError: Error | null = null;
vi.mock("@/lib/export", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/export")>();
  return {
    ...original,
    fetchPrivacySafeRows: async (supabase: SupabaseClient, userId: string) => {
      if (mockExportRowsError) throw mockExportRowsError;
      return original.fetchPrivacySafeRows(supabase, userId);
    },
  };
});

// Mock requireUser and requireAdmin
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let activeUser: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let activeSupabaseClient: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let activeAdminUser: any = null;

vi.mock("@/lib/http", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/http")>();
  return {
    ...original,
    requireUser: async () => {
      if (!activeUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      return { user: activeUser, supabase: activeSupabaseClient };
    },
    requireAdmin: async () => {
      if (!activeUser) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (!activeAdminUser) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      return { user: activeUser, supabase: activeSupabaseClient };
    },
  };
});

// Import API routes
import { GET as cronSyncGet } from "@/app/api/cron/sync/route";
import { GET as exportCsvGet } from "@/app/api/export/csv/route";
import { DELETE as accountDelete } from "@/app/api/account/route";
import { POST as plaidDisconnectPost } from "@/app/api/plaid/disconnect/route";
import { POST as plaidLinkTokenPost } from "@/app/api/plaid/link-token/route";
import { POST as plaidSyncPost } from "@/app/api/plaid/sync/route";
import { POST as plaidExchangePost } from "@/app/api/plaid/exchange/route";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
const run = Boolean(url && publishable && secret);
const suite = run ? describe : describe.skip;

suite("API routes integration", () => {
  if (!run) return;

  const admin = createClient(url!, secret!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const stamp = Date.now();
  let tempUserId = "";
  let tempUserClient: ReturnType<typeof createClient>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let tempUserObj: any;

  beforeAll(async () => {
    // Create temporary user
    const { data, error } = await admin.auth.admin.createUser({
      email: `api-t-${stamp}@example.com`,
      password: "Password123!",
      email_confirm: true,
    });
    if (error) throw error;
    tempUserId = data.user.id;
    tempUserObj = data.user;

    // Login to get user-scoped Supabase client
    tempUserClient = createClient(url!, publishable!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signInError } = await tempUserClient.auth.signInWithPassword({
      email: `api-t-${stamp}@example.com`,
      password: "Password123!",
    });
    if (signInError) throw signInError;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (tempUserId) {
      await admin.auth.admin.deleteUser(tempUserId);
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockCronActiveUserIds = null;
    mockSyncInvestmentsForUser.mockResolvedValue({
      outcome: "synced",
      holdingsSynced: 0,
    });
    activeUser = null;
    activeSupabaseClient = null;
    activeAdminUser = null;
  });

  describe("Authentication Guard", () => {
    it("returns 401 for unauthenticated requests", async () => {
      const req = new NextRequest("http://localhost/api/plaid/sync", { method: "POST" });
      const resp = await plaidSyncPost(req);
      expect(resp.status).toBe(401);
      const json = await resp.json();
      expect(json.error).toBe("Unauthorized");
    });
  });

  describe("/api/cron/sync", () => {
    it("returns 401 with missing or wrong CRON_SECRET authorization", async () => {
      const req = new NextRequest("http://localhost/api/cron/sync", {
        headers: { authorization: "Bearer wrong-secret" },
      });
      const resp = await cronSyncGet(req);
      expect(resp.status).toBe(401);
    });

    it(
      "runs successfully and returns synced user count with correct secret",
      async () => {
        mockSyncAllForUser.mockResolvedValue({ added: 1, modified: 0, removed: 0 });
        mockRefreshRecurringForUser.mockResolvedValue(0);

        // Seed an active item so the cron has a user to sync
        const enc = encryptSecret("dummy-cron-token");
        const { data: item } = await admin.from("plaid_items").insert({
          user_id: tempUserId,
          plaid_item_id: `cron-item-${stamp}`,
          access_token_ciphertext: enc.ciphertext,
          access_token_iv: enc.iv,
          access_token_tag: enc.tag,
          status: "active",
        }).select("id").single();

        const req = new NextRequest("http://localhost/api/cron/sync", {
          headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
        });
        const resp = await cronSyncGet(req);
        expect(resp.status).toBe(200);

        const json = await resp.json();
        expect(json.ok).toBe(true);
        expect(json.users).toBeGreaterThanOrEqual(1);

        // Clean up item
        await admin.from("plaid_items").delete().eq("id", item!.id);
      },
      60000,
    );

    it("reports a partial failure when one user's sync throws", async () => {
      mockSyncAllForUser.mockRejectedValue(new Error("Per-user sync failure"));
      mockCronActiveUserIds = [tempUserId];

      const req = new NextRequest("http://localhost/api/cron/sync", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      });
      const resp = await cronSyncGet(req);
      expect(resp.status).toBe(207);

      const json = await resp.json();
      expect(json.ok).toBe(false);
      expect(json.users).toBe(1);
      expect(json.synced).toBe(0); // sync failed for this user
    }, 60000);

    it("returns 500 when Supabase query for active items fails", async () => {
      mockSupabaseFromError = new Error("Database select failure");

      const req = new NextRequest("http://localhost/api/cron/sync", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      });
      const resp = await cronSyncGet(req);
      expect(resp.status).toBe(500);

      mockSupabaseFromError = null; // reset
    });
  });

  describe("/api/export/csv", () => {
    it("returns 403 if exporting is disabled in profile settings", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      // Update profile setting to false
      await admin
        .from("profiles")
        .update({ ai_export_enabled: false })
        .eq("id", tempUserId);

      const req = new NextRequest("http://localhost/api/export/csv");
      const resp = await exportCsvGet(req);
      expect(resp.status).toBe(403);
      const json = await resp.json();
      expect(json.error).toContain("disabled in your settings");
    });

    it("returns 200 and CSV content if export is enabled", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      // Update profile setting to true
      await admin
        .from("profiles")
        .update({ ai_export_enabled: true })
        .eq("id", tempUserId);

      // Seed a transaction
      const enc = encryptSecret("dummy-csv-token");
      const { data: item } = await admin
        .from("plaid_items")
        .insert({
          user_id: tempUserId,
          plaid_item_id: `csv-item-${stamp}`,
          access_token_ciphertext: enc.ciphertext,
          access_token_iv: enc.iv,
          access_token_tag: enc.tag,
        })
        .select("id")
        .single();

      const { data: account } = await admin
        .from("accounts")
        .insert({
          user_id: tempUserId,
          plaid_item_id: item!.id,
          plaid_account_id: `csv-acct-${stamp}`,
          name: "Checking",
        })
        .select("id")
        .single();

      await admin.from("transactions").insert({
        user_id: tempUserId,
        account_id: account!.id,
        plaid_transaction_id: `csv-txn-${stamp}`,
        amount: 25.5,
        date: "2026-06-01",
        merchant_name: "Whole Foods",
        pfc_primary: "FOOD_AND_DRINK",
      });

      const req = new NextRequest("http://localhost/api/export/csv");
      const resp = await exportCsvGet(req);
      expect(resp.status).toBe(200);
      expect(resp.headers.get("Content-Type")).toContain("text/csv");

      const body = await resp.text();
      expect(body).toContain("date,merchant,amount,category");
      expect(body).toContain("Whole Foods");
      expect(body).toContain("25.5");

      // Verify that audit log and export records were created
      const { data: exports } = await admin
        .from("data_exports")
        .select("id")
        .eq("user_id", tempUserId);
      expect(exports).toHaveLength(1);

      // Clean up item & account (cascades transactions)
      await admin.from("plaid_items").delete().eq("id", item!.id);
    });

    it("returns 500 when fetchPrivacySafeRows throws an error", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      mockExportRowsError = new Error("Export failure");

      const req = new NextRequest("http://localhost/api/export/csv");
      const resp = await exportCsvGet(req);
      expect(resp.status).toBe(500);

      mockExportRowsError = null; // reset
    });
  });

  describe("/api/plaid/link-token", () => {
    it("returns the created link token", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      mockLinkTokenCreate.mockResolvedValue({
        data: { link_token: "link-sandbox-12345" },
      });

      const req = new NextRequest("http://localhost/api/plaid/link-token", {
        method: "POST",
      });
      const resp = await plaidLinkTokenPost(req);
      expect(resp.status).toBe(200);

      const json = await resp.json();
      expect(json.link_token).toBe("link-sandbox-12345");
      expect(mockLinkTokenCreate).toHaveBeenCalledWith({
        user: { client_user_id: tempUserId },
        client_name: "FundFlow",
        products: ["transactions"],
        optional_products: ["investments"],
        country_codes: ["US"],
        language: "en",
        transactions: {
          days_requested: 730,
        },
      });
    });

    it("returns link token in update mode for existing item", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      const enc = encryptSecret("reconnect-token");
      const { data: item } = await admin.from("plaid_items").insert({
        user_id: tempUserId,
        plaid_item_id: `reconnect-item-${stamp}`,
        access_token_ciphertext: enc.ciphertext,
        access_token_iv: enc.iv,
        access_token_tag: enc.tag,
        status: "error",
      }).select("id").single();

      mockLinkTokenCreate.mockResolvedValue({
        data: { link_token: "link-reconnect-12345" },
      });

      const req = new NextRequest("http://localhost/api/plaid/link-token", {
        method: "POST",
        body: JSON.stringify({ item_id: item!.id }),
      });
      const resp = await plaidLinkTokenPost(req);
      expect(resp.status).toBe(200);

      const json = await resp.json();
      expect(json.link_token).toBe("link-reconnect-12345");
      expect(mockLinkTokenCreate).toHaveBeenCalledWith({
        user: { client_user_id: tempUserId },
        client_name: "FundFlow",
        country_codes: ["US"],
        language: "en",
        access_token: "reconnect-token",
      });

      await admin.from("plaid_items").delete().eq("id", item!.id);
    });

    it("returns 404 for update mode with non-existent item", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      const req = new NextRequest("http://localhost/api/plaid/link-token", {
        method: "POST",
        body: JSON.stringify({ item_id: "00000000-0000-0000-0000-000000000000" }),
      });
      const resp = await plaidLinkTokenPost(req);
      expect(resp.status).toBe(404);
    });

    it("returns 500 when Plaid client linkTokenCreate throws", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      mockLinkTokenCreate.mockRejectedValue(new Error("Plaid API Error"));

      const req = new NextRequest("http://localhost/api/plaid/link-token", {
        method: "POST",
      });
      const resp = await plaidLinkTokenPost(req);
      expect(resp.status).toBe(500);
    });
  });

  describe("/api/plaid/sync", () => {
    it("successfully syncs transactions on demand", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      mockSyncAllForUser.mockResolvedValue({ added: 3, modified: 1, removed: 0 });
      mockRefreshRecurringForUser.mockResolvedValue(2);

      const req = new NextRequest("http://localhost/api/plaid/sync", { method: "POST" });
      const resp = await plaidSyncPost(req);
      expect(resp.status).toBe(200);

      const json = await resp.json();
      expect(json.ok).toBe(true);
      expect(json.added).toBe(3);
      expect(json.recurring_streams).toBe(2);
    });

    it("handles auto-refresh correctly and rates limits subsequent auto requests", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      mockSyncAllForUser.mockResolvedValue({ added: 1, modified: 0, removed: 0 });

      // First auto sync request (should run)
      const req1 = new NextRequest("http://localhost/api/plaid/sync", {
        method: "POST",
        body: JSON.stringify({ source: "auto" }),
      });
      const resp1 = await plaidSyncPost(req1);
      expect(resp1.status).toBe(200);
      const json1 = await resp1.json();
      expect(json1.ok).toBe(true);
      expect(json1.skipped).toBeUndefined();

      // Second auto sync request (should be skipped due to rate limit/window)
      const req2 = new NextRequest("http://localhost/api/plaid/sync", {
        method: "POST",
        body: JSON.stringify({ source: "auto" }),
      });
      const resp2 = await plaidSyncPost(req2);
      expect(resp2.status).toBe(200);
      const json2 = await resp2.json();
      expect(json2.ok).toBe(true);
      expect(json2.skipped).toBe(true);
    });

    it("returns 429 when manual sync is rate limited", async () => {
      activeUser = { ...tempUserObj, id: `rate-limit-user-${stamp}` };
      activeSupabaseClient = tempUserClient;

      mockSyncAllForUser.mockResolvedValue({ added: 0, modified: 0, removed: 0 });

      // Make 7 requests to trigger the 6/min rate limit
      for (let i = 0; i < 6; i++) {
        const req = new NextRequest("http://localhost/api/plaid/sync", { method: "POST" });
        await plaidSyncPost(req);
      }

      const reqLimit = new NextRequest("http://localhost/api/plaid/sync", { method: "POST" });
      const respLimit = await plaidSyncPost(reqLimit);
      expect(respLimit.status).toBe(429);
    });

    it("returns 500 when syncAllForUser throws an error", async () => {
      activeUser = { ...tempUserObj, id: `sync-err-user-${stamp}` };
      activeSupabaseClient = tempUserClient;

      mockSyncAllForUser.mockRejectedValue(new Error("Sync Error"));

      const req = new NextRequest("http://localhost/api/plaid/sync", { method: "POST" });
      const resp = await plaidSyncPost(req);
      expect(resp.status).toBe(500);
    });
  });

  describe("/api/plaid/disconnect", () => {
    it("fails with 400 when item_id is missing", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      const req = new NextRequest("http://localhost/api/plaid/disconnect", {
        method: "POST",
        body: JSON.stringify({}),
      });
      const resp = await plaidDisconnectPost(req);
      expect(resp.status).toBe(400);
    });

    it("fails with 404 if item does not exist", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      const req = new NextRequest("http://localhost/api/plaid/disconnect", {
        method: "POST",
        body: JSON.stringify({ item_id: "00000000-0000-0000-0000-000000000000" }),
      });
      const resp = await plaidDisconnectPost(req);
      expect(resp.status).toBe(404);
    });

    it("disconnects the item and deletes local records", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      // Seed item
      const enc = encryptSecret("dummy-disconnect-token");
      const { data: item } = await admin
        .from("plaid_items")
        .insert({
          user_id: tempUserId,
          plaid_item_id: `disc-item-${stamp}`,
          institution_name: "Mock Bank",
          access_token_ciphertext: enc.ciphertext,
          access_token_iv: enc.iv,
          access_token_tag: enc.tag,
        })
        .select("id")
        .single();

      mockItemRemove.mockResolvedValue({ data: {} });

      const req = new NextRequest("http://localhost/api/plaid/disconnect", {
        method: "POST",
        body: JSON.stringify({ item_id: item!.id }),
      });
      const resp = await plaidDisconnectPost(req);
      expect(resp.status).toBe(200);

      // Verify it was deleted from DB
      const { data: deletedItem } = await admin
        .from("plaid_items")
        .select("id")
        .eq("id", item!.id)
        .maybeSingle();

      expect(deletedItem).toBeNull();
    });

    it("fails with 400 when body is not valid JSON", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      const req = new NextRequest("http://localhost/api/plaid/disconnect", {
        method: "POST",
        body: "invalid-json-content",
      });
      const resp = await plaidDisconnectPost(req);
      expect(resp.status).toBe(400);
      const json = await resp.json();
      expect(json.error).toContain("Invalid JSON body");
    });

    it("keeps the item for a retry when Plaid itemRemove fails", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      // Seed item
      const enc = encryptSecret("dummy-disconnect-token-fail");
      const { data: item } = await admin
        .from("plaid_items")
        .insert({
          user_id: tempUserId,
          plaid_item_id: `disc-item-fail-${stamp}`,
          institution_name: "Mock Bank Fail",
          access_token_ciphertext: enc.ciphertext,
          access_token_iv: enc.iv,
          access_token_tag: enc.tag,
        })
        .select("id")
        .single();

      // Mock itemRemove to fail
      mockItemRemove.mockRejectedValue(new Error("Plaid itemRemove error"));

      const req = new NextRequest("http://localhost/api/plaid/disconnect", {
        method: "POST",
        body: JSON.stringify({ item_id: item!.id }),
      });
      const resp = await plaidDisconnectPost(req);
      expect(resp.status).toBe(503);

      // Deleting it here would strand a live connection at Plaid
      const { data: deletedItem } = await admin
        .from("plaid_items")
        .select("id")
        .eq("id", item!.id)
        .maybeSingle();

      expect(deletedItem).not.toBeNull();
    });

    it("returns 500 when Supabase query for deleting item fails", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      // Seed item
      const enc = encryptSecret("dummy-disconnect-token-dbfail");
      const { data: item } = await admin
        .from("plaid_items")
        .insert({
          user_id: tempUserId,
          plaid_item_id: `disc-item-dbfail-${stamp}`,
          institution_name: "Mock Bank DB Fail",
          access_token_ciphertext: enc.ciphertext,
          access_token_iv: enc.iv,
          access_token_tag: enc.tag,
        })
        .select("id")
        .single();

      mockItemRemove.mockResolvedValue({ data: {} });
      mockSupabaseFromError = new Error("DB delete error");

      const req = new NextRequest("http://localhost/api/plaid/disconnect", {
        method: "POST",
        body: JSON.stringify({ item_id: item!.id }),
      });
      const resp = await plaidDisconnectPost(req);
      expect(resp.status).toBe(500);

      mockSupabaseFromError = null; // reset

      // Cleanup
      await admin.from("plaid_items").delete().eq("id", item!.id);
    });
  });

  describe("/api/plaid/exchange", () => {
    it("fails with 400 when public_token is missing", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      const req = new NextRequest("http://localhost/api/plaid/exchange", {
        method: "POST",
        body: JSON.stringify({}),
      });
      const resp = await plaidExchangePost(req);
      expect(resp.status).toBe(400);
    });

    it("successfully exchanges public token and stores item + initial sync", async () => {
      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      // Bind a link token record for this user so the exchange step-up passes.
      const { hashLinkToken } = await import("@/lib/plaid-service");
      const { error: ltError } = await admin.from("plaid_link_tokens").insert({
        user_id: tempUserId,
        token_hash: hashLinkToken("link-sandbox-abc"),
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      });
      expect(ltError).toBeNull();

      mockLinkTokenGet.mockResolvedValue({ data: { link_sessions: [] } });
      mockItemPublicTokenExchange.mockResolvedValue({
        data: { access_token: `access-ex-${stamp}`, item_id: `plaid-item-ex-${stamp}` },
      });
      mockItemGet.mockResolvedValue({
        data: { item: { institution_id: `ins-ex-${stamp}` } },
      });
      mockInstitutionsGetById.mockResolvedValue({
        data: { institution: { name: "Exchange Bank" } },
      });
      mockAccountsGet.mockResolvedValue({
        data: { accounts: [] },
      });
      mockSyncItemTransactions.mockResolvedValue({ added: 0, modified: 0, removed: 0 });

      const req = new NextRequest("http://localhost/api/plaid/exchange", {
        method: "POST",
        body: JSON.stringify({
          public_token: "public-sandbox-abc",
          link_token: "link-sandbox-abc",
        }),
      });
      const resp = await plaidExchangePost(req);
      expect(resp.status).toBe(200);

      const json = await resp.json();
      expect(json.ok).toBe(true);
      expect(json.institution_name).toBe("Exchange Bank");

      // Verify item exists in database
      const { data: item } = await admin
        .from("plaid_items")
        .select("id, status")
        .eq("plaid_item_id", `plaid-item-ex-${stamp}`)
        .single();

      expect(item).toBeTruthy();
      expect(item!.status).toBe("active");

      // Clean up item
      await admin.from("plaid_items").delete().eq("id", item!.id);
    });
  });

  describe("/api/account DELETE", () => {
    it("deletes user account and cascades DB deletion", async () => {
      // We will create a brand new temporary user just for deletion test
      const { data: delUser } = await admin.auth.admin.createUser({
        email: `api-del-${stamp}@example.com`,
        password: "Password123!",
        email_confirm: true,
      });

      const delUserClient = createClient(url!, publishable!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await delUserClient.auth.signInWithPassword({
        email: `api-del-${stamp}@example.com`,
        password: "Password123!",
      });

      const enc = encryptSecret("dummy-del-token");
      await admin
        .from("plaid_items")
        .insert({
          user_id: delUser.user!.id,
          plaid_item_id: `del-item-${stamp}`,
          access_token_ciphertext: enc.ciphertext,
          access_token_iv: enc.iv,
          access_token_tag: enc.tag,
        });

      mockItemRemove.mockResolvedValue({ data: {} });

      activeUser = delUser.user!;
      activeSupabaseClient = delUserClient;

      const req = new NextRequest("http://localhost/api/account", {
        method: "DELETE",
        body: JSON.stringify({ method: "password", code: "Password123!" }),
      });
      const resp = await accountDelete(req);
      expect(resp.status).toBe(200);

      // Verify user deleted in Supabase auth
      const { data: userCheck } = await admin.auth.admin.getUserById(delUser.user!.id).catch(() => ({ data: { user: null } }));
      expect(userCheck.user).toBeNull();
    });

    it("blocks account deletion if plaid.itemRemove fails", async () => {
      const { data: delUser } = await admin.auth.admin.createUser({
        email: `api-del-fail-${stamp}@example.com`,
        password: "Password123!",
        email_confirm: true,
      });

      const delUserClient = createClient(url!, publishable!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await delUserClient.auth.signInWithPassword({
        email: `api-del-fail-${stamp}@example.com`,
        password: "Password123!",
      });

      const enc = encryptSecret("dummy-del-token");
      await admin
        .from("plaid_items")
        .insert({
          user_id: delUser.user!.id,
          plaid_item_id: `del-item-fail-${stamp}`,
          access_token_ciphertext: enc.ciphertext,
          access_token_iv: enc.iv,
          access_token_tag: enc.tag,
        });

      // Mock itemRemove to fail
      mockItemRemove.mockRejectedValue(new Error("Plaid remove failed"));

      activeUser = delUser.user!;
      activeSupabaseClient = delUserClient;

      const req = new NextRequest("http://localhost/api/account", {
        method: "DELETE",
        body: JSON.stringify({ method: "password", code: "Password123!" }),
      });
      try {
        const resp = await accountDelete(req);
        expect(resp.status).toBe(503);

        // Keep the account available so the user can retry after the bank connection is removed.
        const { data: userCheck } = await admin.auth.admin.getUserById(delUser.user!.id);
        expect(userCheck.user?.id).toBe(delUser.user!.id);
      } finally {
        mockItemRemove.mockResolvedValue({ data: {} });
        await admin.auth.admin.deleteUser(delUser.user!.id);
      }
    });

    it("returns 500 when Supabase deleteUser fails", async () => {
      mockDeleteUserError = new Error("Supabase auth deletion error");

      activeUser = tempUserObj;
      activeSupabaseClient = tempUserClient;

      const req = new NextRequest("http://localhost/api/account", {
        method: "DELETE",
        body: JSON.stringify({ method: "password", code: "Password123!" }),
      });
      const resp = await accountDelete(req);
      expect(resp.status).toBe(500);

      mockDeleteUserError = null; // reset
    });
  });
});
