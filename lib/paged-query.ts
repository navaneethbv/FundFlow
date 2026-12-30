/**
 * PostgREST silently caps every response at `max_rows` (1000 here and on hosted
 * Supabase). A larger `.limit()` does not raise that cap and nothing in the
 * response says rows are missing, so any read that can outgrow it must page.
 */
export const QUERY_PAGE_SIZE = 1_000;

type PageResult = { data: unknown; error: unknown };

/**
 * Reads every page of a query, or the first `maxRows` rows of it.
 *
 * `loadPage` must order by something unique (add `id` as the last sort key).
 * Ties that straddle a page boundary are otherwise repeated or dropped.
 */
export async function fetchAllRows<T>(
  loadPage: (from: number, to: number) => PromiseLike<PageResult>,
  { maxRows = Number.POSITIVE_INFINITY }: Readonly<{ maxRows?: number }> = {},
): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < maxRows) {
    const from = rows.length;
    const size = Math.min(QUERY_PAGE_SIZE, maxRows - from);
    const { data, error } = await loadPage(from, from + size - 1);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < size) break;
  }
  return rows;
}
