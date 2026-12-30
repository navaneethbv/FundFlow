import { describe, expect, it, vi } from "vitest";
import { fetchAllRows, QUERY_PAGE_SIZE } from "@/lib/paged-query";

/** Behaves like PostgREST: never returns more than the cap, whatever was asked. */
function cappedTable(rowCount: number) {
  const rows = Array.from({ length: rowCount }, (_, id) => ({ id }));
  return vi.fn(async (from: number, to: number) => ({
    data: rows.slice(from, Math.min(to + 1, from + QUERY_PAGE_SIZE)),
    error: null,
  }));
}

describe("fetchAllRows", () => {
  it("reads past the response cap without repeating or dropping rows", async () => {
    const load = cappedTable(2_345);
    const rows = await fetchAllRows<{ id: number }>(load);
    expect(rows.map((row) => row.id)).toEqual(Array.from({ length: 2_345 }, (_, id) => id));
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("asks once more when the last page is exactly full", async () => {
    const load = cappedTable(1_000);
    expect(await fetchAllRows(load)).toHaveLength(1_000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("stops at maxRows with a short final page", async () => {
    const load = cappedTable(5_000);
    expect(await fetchAllRows(load, { maxRows: 1_500 })).toHaveLength(1_500);
    expect(load).toHaveBeenLastCalledWith(1_000, 1_499);
  });

  it("throws a later page's error rather than returning a partial result", async () => {
    const failure = new Error("page 2 failed");
    const full = Array.from({ length: 1_000 }, () => ({}));
    const load = vi
      .fn()
      .mockResolvedValueOnce({ data: full, error: null })
      .mockResolvedValueOnce({ data: null, error: failure });
    await expect(fetchAllRows(load)).rejects.toBe(failure);
  });
});
