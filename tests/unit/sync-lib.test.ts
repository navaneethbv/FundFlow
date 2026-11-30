import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockTransactionsSync = vi.fn();
vi.mock("@/lib/plaid", () => ({
  getPlaidClient: () => ({
    transactionsSync: (...args: unknown[]) => mockTransactionsSync(...args),
  }),
}));

const mockServiceClient = {
  from: vi.fn(),
  rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
};
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => mockServiceClient,
}));

const mockDecryptItemTokenAndUpgrade = vi.fn().mockResolvedValue("access-token-123");
const mockUpsertAccounts = vi.fn().mockResolvedValue(undefined);
const mockGetAccountIdMap = vi.fn().mockResolvedValue(new Map([["plaid-acc-1", "db-acc-1"]]));
const mockClearItemRepairCursor = vi.fn().mockResolvedValue(undefined);
const mockCompleteItemCursor = vi.fn().mockResolvedValue(undefined);
const mockUpdateItemRepairCursor = vi.fn().mockResolvedValue(undefined);
const mockSetItemStatus = vi.fn().mockResolvedValue(undefined);
const mockListActiveItems = vi.fn();

vi.mock("@/lib/plaid-service", () => ({
  decryptItemTokenAndUpgrade: (...args: unknown[]) => mockDecryptItemTokenAndUpgrade(...args),
  upsertAccounts: (...args: unknown[]) => mockUpsertAccounts(...args),
  getAccountIdMap: (...args: unknown[]) => mockGetAccountIdMap(...args),
  clearItemRepairCursor: (...args: unknown[]) => mockClearItemRepairCursor(...args),
  completeItemCursor: (...args: unknown[]) => mockCompleteItemCursor(...args),
  updateItemRepairCursor: (...args: unknown[]) => mockUpdateItemRepairCursor(...args),
  setItemStatus: (...args: unknown[]) => mockSetItemStatus(...args),
  listActiveItems: (...args: unknown[]) => mockListActiveItems(...args),
}));

const mockCreateNotification = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/notifications", () => ({
  createNotification: (...args: unknown[]) => mockCreateNotification(...args),
  createNotificationsBatch: async (userId: string, candidates: Array<{ type: string; details: unknown; subjectKey: string }>) => {
    for (const candidate of candidates) await mockCreateNotification(userId, candidate.type, candidate.details, candidate.subjectKey, "exact");
  },
}));

const mockInvalidateDashboardCache = vi.fn();
vi.mock("@/lib/dashboard-cache", () => ({
  invalidateDashboardCache: (...args: unknown[]) => mockInvalidateDashboardCache(...args),
}));

const mockLogError = vi.fn();
vi.mock("@/lib/log", () => ({
  logError: (...args: unknown[]) => mockLogError(...args),
}));

import { syncItemTransactions, syncAllForUser } from "@/lib/sync";
import type { PlaidItemRow } from "@/lib/types";

describe("lib/sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransactionsSync.mockReset();
    mockServiceClient.rpc.mockReset().mockResolvedValue({ data: true, error: null });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-07-29T12:00:00Z"));
  });

  afterEach(() => vi.useRealTimers());

  const dummyItem: PlaidItemRow = {
    id: "item-db-1",
    user_id: "user-1",
    plaid_item_id: "plaid-item-1",
    institution_id: "inst-1",
    institution_name: "Chase Bank",
    access_token_ciphertext: "cipher",
    access_token_iv: "iv",
    access_token_tag: "tag",
    sync_cursor: "cursor-0",
    status: "active",
    error_code: null,
  };

  describe("syncItemTransactions", () => {
    it.each(["BANK-ONLY-DESCRIPTOR-731", undefined])("syncs a page with optional raw descriptor %s and preserves existing notifications", async (originalDescription) => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-1",
              amount: 600, // triggers large transaction notification (>500 default)
              date: "2026-07-28",
              merchant_name: "Netflix",
              name: "NETFLIX.COM",
              original_description: originalDescription,
              personal_finance_category: { primary: "ENTERTAINMENT" },
            },
          ],
          modified: [],
          removed: [{ transaction_id: "txn-old" }],
          accounts: [{ account_id: "plaid-acc-1", name: "Checking" }],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });

      // Mock database queries
      const upsertTxns = vi.fn().mockResolvedValue({ error: null });

      const maybeSingleAlert = vi.fn().mockResolvedValue({
        data: { large_transaction_threshold: 500 },
      });
      const eqAlertUser = vi.fn().mockReturnValue({ maybeSingle: maybeSingleAlert });
      const selectAlert = vi.fn().mockReturnValue({ eq: eqAlertUser });

      const eqCancelledUser = vi.fn().mockResolvedValue({
        data: [{ merchant: "Netflix", created_at: "2026-07-26T12:00:00Z" }],
      });
      const selectCancelled = vi.fn().mockReturnValue({ eq: eqCancelledUser });

      const eqDeleteIn = vi.fn().mockResolvedValue({ error: null });
      const eqDeleteUser = vi.fn().mockReturnValue({ in: eqDeleteIn });
      const deleteQuery = vi.fn().mockReturnValue({ eq: eqDeleteUser });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "transactions") {
          return {
            upsert: upsertTxns,
            delete: deleteQuery,
          };
        }
        if (table === "alert_preferences") {
          return { select: selectAlert };
        }
        if (table === "cancelled_subscriptions") {
          return { select: selectCancelled };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      const res = await syncItemTransactions(dummyItem);

      expect(res).toEqual({ added: 1, modified: 0, removed: 1 });
      expect(mockDecryptItemTokenAndUpgrade).toHaveBeenCalledWith(dummyItem);
      expect(mockUpsertAccounts).toHaveBeenCalled();
      expect(upsertTxns).toHaveBeenCalled();
      expect(mockCreateNotification).toHaveBeenCalledWith(
        "user-1",
        "large_transaction",
        expect.objectContaining({ title: expect.stringContaining("Netflix") }),
        "txn-1",
        "exact",
      );
      expect(mockCreateNotification).toHaveBeenCalledWith(
        "user-1",
        "cancellation_watch",
        expect.objectContaining({ title: expect.stringContaining("Netflix") }),
        "txn-1",
        "exact",
      );
      expect(mockTransactionsSync).toHaveBeenCalledWith({
        access_token: "access-token-123", cursor: "cursor-0",
        count: 500,
        options: { include_original_description: true },
      });
      expect(upsertTxns).toHaveBeenCalledWith([
        expect.objectContaining({ original_description: originalDescription ?? null }),
      ], { onConflict: "plaid_transaction_id" });
      expect(mockCompleteItemCursor).toHaveBeenCalledWith("user-1", "item-db-1", "cursor-next");
      expect(mockSetItemStatus).toHaveBeenCalledWith("user-1", "item-db-1", "active", null, expect.objectContaining({ id: "item-db-1" }));
    });

    it("skips the sync when another run already holds the item claim", async () => {
      mockServiceClient.rpc.mockResolvedValueOnce({ data: false, error: null });

      const res = await syncItemTransactions(dummyItem);

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockTransactionsSync).not.toHaveBeenCalled();
      expect(mockCompleteItemCursor).not.toHaveBeenCalled();
      expect(mockServiceClient.rpc).toHaveBeenCalledWith("claim_item_sync", {
        p_item_id: "item-db-1",
        p_stale_seconds: 300,
      });
    });

    it("releases the claim after a successful sync", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });
      mockServiceClient.from.mockImplementation(() => {
        throw new Error("Unexpected table");
      });

      const res = await syncItemTransactions(dummyItem);

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockServiceClient.rpc).toHaveBeenCalledWith("release_item_sync", {
        p_item_id: "item-db-1",
      });
    });

    it("throws error if transactions upsert fails", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-1",
              amount: 50,
              date: "2026-07-28",
            },
          ],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-1",
          has_more: false,
        },
      });

      const upsertTxns = vi.fn().mockResolvedValue({ error: new Error("Upsert error") });
      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "transactions") return { upsert: upsertTxns };
        throw new Error(`Unexpected table ${table}`);
      });

      await expect(syncItemTransactions(dummyItem)).rejects.toThrow("Upsert error");
      expect(mockCompleteItemCursor).not.toHaveBeenCalled();
    });

    it("skips Plaid when the claim RPC fails, and does not release", async () => {
      mockServiceClient.rpc.mockResolvedValueOnce({
        data: null,
        error: new Error("Claim error"),
      });
      const res = await syncItemTransactions(dummyItem);

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockLogError).toHaveBeenCalledWith("sync.claim", expect.any(Error));
      expect(mockTransactionsSync).not.toHaveBeenCalled();
      expect(mockServiceClient.rpc).not.toHaveBeenCalledWith("release_item_sync", expect.anything());
      expect(mockCompleteItemCursor).not.toHaveBeenCalled();
    });

    it("refuses to advance the cursor when a transaction account is unknown", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [
            {
              account_id: "unknown-acc",
              transaction_id: "txn-orphan",
              amount: 10,
              date: "2026-07-28",
            },
          ],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });

      mockServiceClient.from.mockImplementation(() => {
        throw new Error("Unexpected table");
      });

      await expect(syncItemTransactions(dummyItem)).rejects.toThrow(
        /unknown Plaid account/i,
      );
      expect(mockCompleteItemCursor).not.toHaveBeenCalled();
      expect(mockSetItemStatus).not.toHaveBeenCalled();
    });

    it("commits only the final cursor once pagination finishes", async () => {
      mockTransactionsSync
        .mockResolvedValueOnce({
          data: {
            added: [],
            modified: [],
            removed: [],
            accounts: [],
            next_cursor: "cursor-1",
            has_more: true,
          },
        })
        .mockResolvedValueOnce({
          data: {
            added: [],
            modified: [],
            removed: [],
            accounts: [],
            next_cursor: "cursor-2",
            has_more: false,
          },
        });
      mockServiceClient.from.mockImplementation(() => {
        throw new Error("Unexpected table");
      });

      await syncItemTransactions(dummyItem);

      // Plaid's pagination recovery requires a failed run to restart from the
      // cursor it began with, so no intermediate cursor is ever stored: the
      // loop advances in memory and writes once, after it exits cleanly.
      expect(mockCompleteItemCursor).toHaveBeenCalledTimes(1);
      expect(mockCompleteItemCursor).toHaveBeenCalledWith(
        "user-1",
        "item-db-1",
        "cursor-2",
      );
    });

    it("waits for page writes before requesting the next cursor", async () => {
      let releasePage!: () => void;
      const pageWrite = new Promise<void>((resolve) => { releasePage = resolve; });
      let firstPageWriting = false;
      mockTransactionsSync
        .mockResolvedValueOnce({ data: { added: [], modified: [], removed: [], accounts: [], next_cursor: "cursor-1", has_more: true } })
        .mockResolvedValueOnce({ data: { added: [], modified: [], removed: [], accounts: [], next_cursor: "cursor-2", has_more: false } });
      mockServiceClient.from.mockImplementation(() => { throw new Error("Unexpected table"); });
      await mockServiceClient.rpc.withImplementation(async (name: string) => {
        if (name === "finish_transaction_sync_page" && !firstPageWriting) {
          firstPageWriting = true;
          await pageWrite;
        }
        return { data: true, error: null };
      }, async () => {
        const run = syncItemTransactions(dummyItem);
        try {
          await vi.waitFor(() => expect(firstPageWriting).toBe(true));
          expect(mockTransactionsSync).toHaveBeenCalledTimes(1);
          expect(mockCompleteItemCursor).not.toHaveBeenCalled();
        } finally {
          releasePage();
          await run;
        }
        expect(mockTransactionsSync).toHaveBeenNthCalledWith(2, {
          access_token: "access-token-123", cursor: "cursor-1",
          count: 500,
        options: { include_original_description: true },
        });
        expect(mockCompleteItemCursor).toHaveBeenCalledWith("user-1", "item-db-1", "cursor-2");
      });
    });

    it("drains every page instead of stopping at the repair page bound", async () => {
      const pages = 10;
      for (let page = 0; page < pages; page += 1) {
        mockTransactionsSync.mockResolvedValueOnce({
          data: {
            added: [],
            modified: [],
            removed: [],
            accounts: [],
            next_cursor: `cursor-${page + 1}`,
            has_more: page < pages - 1,
          },
        });
      }
      mockServiceClient.from.mockImplementation(() => {
        throw new Error("Unexpected table");
      });

      await syncItemTransactions(dummyItem);

      expect(mockTransactionsSync).toHaveBeenCalledTimes(pages);
      expect(mockCompleteItemCursor).toHaveBeenCalledTimes(1);
      expect(mockCompleteItemCursor).toHaveBeenCalledWith(
        "user-1",
        "item-db-1",
        `cursor-${pages}`,
      );
    });

    it("resumes bounded Repair progress during a routine sync", async () => {
      const itemWithRepairProgress: PlaidItemRow = {
        ...dummyItem,
        repair_sync_cursor: "repair-cursor-8",
        repair_sync_started_at: "2026-08-30T12:00:00.000Z",
      };
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: dummyItem.sync_cursor,
          has_more: false,
        },
      });

      await syncItemTransactions(itemWithRepairProgress);

      expect(mockClearItemRepairCursor).toHaveBeenCalledTimes(1);
      expect(mockClearItemRepairCursor).toHaveBeenCalledWith(
        "user-1",
        "item-db-1",
      );
      expect(mockTransactionsSync).toHaveBeenCalledWith({
        access_token: "access-token-123",
        cursor: "repair-cursor-8",
        count: 500,
        options: { include_original_description: true },
      });
      expect(mockCompleteItemCursor).not.toHaveBeenCalled();
    });

    it("rejects has_more without a resumable next cursor", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "",
          has_more: true,
        },
      });

      await expect(syncItemTransactions(dummyItem)).rejects.toThrow(
        "Plaid returned an empty next cursor",
      );
      expect(mockCompleteItemCursor).not.toHaveBeenCalled();
      expect(mockUpdateItemRepairCursor).not.toHaveBeenCalled();
    });

    it("falls back to defaults for alert thresholds and merchant names", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-a",
              amount: 600,
              date: "2026-07-28",
              name: "POS MERCHANT",
            },
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-c",
              amount: 900,
              date: "2026-07-28",
            },
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-b",
              amount: 100,
              date: "2026-07-28",
            },
          ],
          modified: [],
          removed: [],
          accounts: [{ account_id: "plaid-acc-1", name: "Checking" }],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });

      const upsertTxns = vi.fn().mockResolvedValue({ error: null });
      const maybeSingleAlert = vi.fn().mockResolvedValue({ data: null });
      const eqAlertUser = vi.fn().mockReturnValue({ maybeSingle: maybeSingleAlert });
      const selectAlert = vi.fn().mockReturnValue({ eq: eqAlertUser });
      const eqCancelledUser = vi.fn().mockResolvedValue({ data: [{ merchant: "NETFLIX", created_at: "2026-07-26T12:00:00Z" }] });
      const selectCancelled = vi.fn().mockReturnValue({ eq: eqCancelledUser });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "transactions") return { upsert: upsertTxns };
        if (table === "alert_preferences") return { select: selectAlert };
        if (table === "cancelled_subscriptions") return { select: selectCancelled };
        throw new Error(`Unexpected table ${table}`);
      });

      const res = await syncItemTransactions(dummyItem);

      expect(res).toEqual({ added: 3, modified: 0, removed: 0 });
      expect(mockCreateNotification).toHaveBeenCalledWith(
        "user-1",
        "large_transaction",
        expect.objectContaining({ title: "Large transaction: POS MERCHANT" }),
        "txn-a",
        "exact",
      );
      expect(mockCreateNotification).toHaveBeenCalledWith(
        "user-1",
        "large_transaction",
        expect.objectContaining({ title: "Large transaction: Unknown" }),
        "txn-c",
        "exact",
      );
      expect(mockCreateNotification).not.toHaveBeenCalledWith(
        "user-1",
        "large_transaction",
        expect.objectContaining({ title: expect.stringContaining("txn-b") }),
        expect.anything(),
      );
    });

    it("skips cancellation watching when there are no cancelled subscriptions", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-1",
              amount: 50,
              date: "2026-07-28",
              merchant_name: "Spotify",
            },
          ],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });

      const upsertTxns = vi.fn().mockResolvedValue({ error: null });
      const maybeSingleAlert = vi.fn().mockResolvedValue({ data: null });
      const eqAlertUser = vi.fn().mockReturnValue({ maybeSingle: maybeSingleAlert });
      const selectAlert = vi.fn().mockReturnValue({ eq: eqAlertUser });
      const eqCancelledUser = vi.fn().mockResolvedValue({ data: null });
      const selectCancelled = vi.fn().mockReturnValue({ eq: eqCancelledUser });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "transactions") return { upsert: upsertTxns };
        if (table === "alert_preferences") return { select: selectAlert };
        if (table === "cancelled_subscriptions") return { select: selectCancelled };
        throw new Error(`Unexpected table ${table}`);
      });

      await syncItemTransactions(dummyItem);

      expect(mockCreateNotification).not.toHaveBeenCalledWith(
        "user-1",
        "cancellation_watch",
        expect.anything(),
        expect.anything(),
      );
    });

    it.each([
      ["-transactionTimes", false],
      [undefined, true],
      ["transactionTimes", true],
    ])("writes Plaid times according to flag %s", async (flags, writesTimes) => {
      vi.stubEnv("FUNDFLOW_FEATURE_FLAGS", flags ?? "");
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [{
            account_id: "plaid-acc-1",
            transaction_id: "txn-time",
            amount: 12,
            date: "2026-07-28",
            datetime: "2026-07-28T18:42:00Z",
            authorized_datetime: "2026-07-27T23:10:00Z",
            merchant_name: "Cafe",
          }],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });
      const upsertTxns = vi.fn().mockResolvedValue({ error: null });
      const maybeSingleAlert = vi.fn().mockResolvedValue({ data: null });
      const selectAlert = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ maybeSingle: maybeSingleAlert }) });
      const selectCancelled = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ data: null }) });
      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "transactions") return { upsert: upsertTxns };
        if (table === "alert_preferences") return { select: selectAlert };
        if (table === "cancelled_subscriptions") return { select: selectCancelled };
        throw new Error(`Unexpected table ${table}`);
      });

      try {
        await syncItemTransactions(dummyItem);
      } finally {
        vi.unstubAllEnvs();
      }

      const [[rows]] = upsertTxns.mock.calls as [[Array<Record<string, unknown>>]];
      if (writesTimes) {
        expect(rows[0]).toMatchObject({ datetime: "2026-07-28T18:42:00Z", authorized_datetime: "2026-07-27T23:10:00Z" });
      } else {
        expect(rows[0]).not.toHaveProperty("datetime");
        expect(rows[0]).not.toHaveProperty("authorized_datetime");
      }
    });

    it("throws when deleting removed transactions fails", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [],
          modified: [],
          removed: [{ transaction_id: "txn-removed" }],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });

      mockServiceClient.rpc
        .mockResolvedValueOnce({ data: true, error: null })
        .mockResolvedValueOnce({ error: new Error("Delete error") });

      await expect(syncItemTransactions(dummyItem)).rejects.toThrow("Delete error");
      expect(mockCompleteItemCursor).not.toHaveBeenCalled();
    });

    it("logs when the large transaction notification fails", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-1",
              amount: 600,
              date: "2026-07-28",
              merchant_name: "Netflix",
            },
          ],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });
      mockCreateNotification.mockRejectedValueOnce(new Error("Notification failed"));

      const upsertTxns = vi.fn().mockResolvedValue({ error: null });
      const maybeSingleAlert = vi.fn().mockResolvedValue({ data: null });
      const eqAlertUser = vi.fn().mockReturnValue({ maybeSingle: maybeSingleAlert });
      const selectAlert = vi.fn().mockReturnValue({ eq: eqAlertUser });
      const eqCancelledUser = vi.fn().mockResolvedValue({ data: null });
      const selectCancelled = vi.fn().mockReturnValue({ eq: eqCancelledUser });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "transactions") return { upsert: upsertTxns };
        if (table === "alert_preferences") return { select: selectAlert };
        if (table === "cancelled_subscriptions") return { select: selectCancelled };
        throw new Error(`Unexpected table ${table}`);
      });

      await syncItemTransactions(dummyItem);

      expect(mockLogError).toHaveBeenCalledWith("sync.transaction_notifications", expect.any(Error));
    });

    it("logs when releasing the item claim fails", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });
      mockServiceClient.rpc
        .mockResolvedValueOnce({ data: true, error: null })
        .mockResolvedValueOnce({ error: null })
        .mockRejectedValueOnce(new Error("Release error"));

      const res = await syncItemTransactions(dummyItem);

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockLogError).toHaveBeenCalledWith("sync.release", expect.any(Error));
    });

    it("logs when the cancelled subscriptions query fails", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-1",
              amount: 50,
              date: "2026-07-28",
              merchant_name: "Spotify",
            },
          ],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });

      const upsertTxns = vi.fn().mockResolvedValue({ error: null });
      const maybeSingleAlert = vi.fn().mockResolvedValue({ data: null });
      const eqAlertUser = vi.fn().mockReturnValue({ maybeSingle: maybeSingleAlert });
      const selectAlert = vi.fn().mockReturnValue({ eq: eqAlertUser });
      const eqCancelledUser = vi.fn().mockRejectedValue(new Error("Query failed"));
      const selectCancelled = vi.fn().mockReturnValue({ eq: eqCancelledUser });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "transactions") return { upsert: upsertTxns };
        if (table === "alert_preferences") return { select: selectAlert };
        if (table === "cancelled_subscriptions") return { select: selectCancelled };
        throw new Error(`Unexpected table ${table}`);
      });

      await syncItemTransactions(dummyItem);

      expect(mockLogError).toHaveBeenCalledWith("sync.cancellation_watch", expect.any(Error));
    });

    it("logs when the cancellation watch notification fails", async () => {
      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [
            {
              account_id: "plaid-acc-1",
              transaction_id: "txn-1",
              amount: 50,
              date: "2026-07-28",
              merchant_name: "Netflix",
            },
          ],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-next",
          has_more: false,
        },
      });
      mockCreateNotification.mockRejectedValueOnce(new Error("Notification failed"));

      const upsertTxns = vi.fn().mockResolvedValue({ error: null });
      const maybeSingleAlert = vi.fn().mockResolvedValue({ data: null });
      const eqAlertUser = vi.fn().mockReturnValue({ maybeSingle: maybeSingleAlert });
      const selectAlert = vi.fn().mockReturnValue({ eq: eqAlertUser });
      const eqCancelledUser = vi.fn().mockResolvedValue({ data: [{ merchant: "Netflix", created_at: "2026-07-26T12:00:00Z" }] });
      const selectCancelled = vi.fn().mockReturnValue({ eq: eqCancelledUser });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "transactions") return { upsert: upsertTxns };
        if (table === "alert_preferences") return { select: selectAlert };
        if (table === "cancelled_subscriptions") return { select: selectCancelled };
        throw new Error(`Unexpected table ${table}`);
      });

      await syncItemTransactions(dummyItem);

      expect(mockLogError).toHaveBeenCalledWith("sync.transaction_notifications", expect.any(Error));
    });
  });

  describe("syncAllForUser", () => {
    it("syncs all items, creates job records, invalidates dashboard cache, and returns total", async () => {
      mockListActiveItems.mockResolvedValue([dummyItem]);

      const singleJob = vi.fn().mockResolvedValue({ data: { id: "job-1" }, error: null });
      const insertJob = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: singleJob }) });

      const eqJob = vi.fn().mockResolvedValue({ error: null });
      const updateJob = vi.fn().mockReturnValue({ eq: eqJob });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "sync_jobs") {
          return {
            insert: insertJob,
            update: updateJob,
          };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-1",
          has_more: false,
        },
      });

      const res = await syncAllForUser("user-1");

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockInvalidateDashboardCache).toHaveBeenCalledWith("user-1");
      expect(updateJob).toHaveBeenCalledWith({ status: "done", last_error: null });
    });

    it("handles item sync failure gracefully, records failed status and broken_bank notification", async () => {
      mockListActiveItems.mockResolvedValue([dummyItem]);

      const singleJob = vi.fn().mockResolvedValue({ data: { id: "job-1" }, error: null });
      const insertJob = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: singleJob }) });
      const eqJob = vi.fn().mockResolvedValue({ error: null });
      const updateJob = vi.fn().mockReturnValue({ eq: eqJob });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "sync_jobs") {
          return { insert: insertJob, update: updateJob };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      const plaidError = {
        response: {
          data: {
            error_code: "ITEM_LOGIN_REQUIRED",
          },
        },
      };
      mockTransactionsSync.mockRejectedValueOnce(plaidError);

      const res = await syncAllForUser("user-1");

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockSetItemStatus).toHaveBeenCalledWith("user-1", "item-db-1", "error", "ITEM_LOGIN_REQUIRED", expect.objectContaining({ id: "item-db-1" }));
      expect(mockCreateNotification).toHaveBeenCalledWith(
        "user-1",
        "broken_bank",
        expect.objectContaining({ title: "Reconnect Chase Bank" }),
        "broken_bank:item-db-1:2026-07-29",
        "exact",
      );
      expect(updateJob).toHaveBeenCalledWith({ status: "failed", last_error: "ITEM_LOGIN_REQUIRED" });
    });

    it("keeps a bank active and skips broken-bank alerts when Plaid is temporarily unavailable", async () => {
      mockListActiveItems.mockResolvedValue([dummyItem]);
      mockServiceClient.from.mockImplementation(() => { throw new Error("Job store unavailable"); });
      mockTransactionsSync.mockRejectedValueOnce({ response: { status: 503, data: { error_code: "INSTITUTION_DOWN" } } });
      await syncAllForUser("user-1");
      expect(mockSetItemStatus).toHaveBeenCalledWith("user-1", "item-db-1", "active", "INSTITUTION_DOWN", expect.objectContaining({ id: "item-db-1" }));
      expect(mockCreateNotification).not.toHaveBeenCalled();
    });

    it("handles sync job record errors and null institution name fallback", async () => {
      const itemNoName: PlaidItemRow = { ...dummyItem, institution_name: null };
      mockListActiveItems.mockResolvedValue([itemNoName]);

      mockServiceClient.from.mockImplementation(() => {
        throw new Error("Job Record DB Error");
      });

      mockTransactionsSync.mockRejectedValueOnce(new Error("Generic Sync Error"));

      const res = await syncAllForUser("user-1");

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockLogError).toHaveBeenCalledWith("sync.job-record", expect.any(Error));
      expect(mockSetItemStatus).toHaveBeenCalledWith("user-1", "item-db-1", "active", "sync_failed", expect.objectContaining({ id: "item-db-1" }));
      expect(mockCreateNotification).not.toHaveBeenCalled();
    });

    it("logs and continues when recording the job end fails", async () => {
      mockListActiveItems.mockResolvedValue([dummyItem]);

      const singleJob = vi.fn().mockResolvedValue({ data: { id: "job-1" }, error: null });
      const insertJob = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: singleJob }) });
      const eqJob = vi.fn().mockResolvedValue({ error: new Error("Job update error") });
      const updateJob = vi.fn().mockReturnValue({ eq: eqJob });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "sync_jobs") {
          return { insert: insertJob, update: updateJob };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      mockTransactionsSync.mockResolvedValueOnce({
        data: {
          added: [],
          modified: [],
          removed: [],
          accounts: [],
          next_cursor: "cursor-1",
          has_more: false,
        },
      });

      const res = await syncAllForUser("user-1");

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockLogError).toHaveBeenCalledWith("sync.job-record", expect.any(Error));
      expect(mockInvalidateDashboardCache).toHaveBeenCalledWith("user-1");
    });

    it("continues when setting the item status to error fails", async () => {
      mockListActiveItems.mockResolvedValue([dummyItem]);

      const singleJob = vi.fn().mockResolvedValue({ data: { id: "job-1" }, error: null });
      const insertJob = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: singleJob }) });
      const eqJob = vi.fn().mockResolvedValue({ error: null });
      const updateJob = vi.fn().mockReturnValue({ eq: eqJob });

      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "sync_jobs") {
          return { insert: insertJob, update: updateJob };
        }
        throw new Error(`Unexpected table ${table}`);
      });

      mockTransactionsSync.mockRejectedValueOnce({
        response: { data: { error_code: "ITEM_LOGIN_REQUIRED" } },
      });
      mockSetItemStatus.mockRejectedValueOnce(new Error("Set status failed"));

      const res = await syncAllForUser("user-1");

      expect(res).toEqual({ added: 0, modified: 0, removed: 0 });
      expect(mockCreateNotification).toHaveBeenCalledWith(
        "user-1",
        "broken_bank",
        expect.objectContaining({ title: "Reconnect Chase Bank" }),
        "broken_bank:item-db-1:2026-07-29",
        "exact",
      );
    });

    function mockSyncJobs() {
      const singleJob = vi.fn().mockResolvedValue({ data: { id: "job-1" }, error: null });
      const insertJob = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: singleJob }) });
      const updateJob = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
      mockServiceClient.from.mockImplementation((table: string) => {
        if (table === "sync_jobs") return { insert: insertJob, update: updateJob };
        throw new Error(`Unexpected table ${table}`);
      });
      return updateJob;
    }

    it("does not record a failed job when another run holds the item claim", async () => {
      mockListActiveItems.mockResolvedValue([dummyItem]);
      const updateJob = mockSyncJobs();
      mockServiceClient.rpc.mockResolvedValueOnce({ data: false, error: null });

      await syncAllForUser("user-1");

      expect(mockTransactionsSync).not.toHaveBeenCalled();
      expect(updateJob).toHaveBeenCalledWith({ status: "done", last_error: null });
    });

    it("records a failed job when the item claim cannot be checked", async () => {
      mockListActiveItems.mockResolvedValue([dummyItem]);
      const updateJob = mockSyncJobs();
      mockServiceClient.rpc.mockResolvedValueOnce({ data: null, error: new Error("Claim error") });

      await syncAllForUser("user-1");

      expect(mockTransactionsSync).not.toHaveBeenCalled();
      expect(updateJob).toHaveBeenCalledWith({ status: "failed", last_error: "SYNC_CLAIM_UNAVAILABLE" });
    });
  });
});
