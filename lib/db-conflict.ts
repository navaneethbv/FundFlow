/**
 * "This row changed, reload before saving", as raised by the versioned save
 * functions. They raise PT409. 40001 is still recognised because a database
 * without the conflict migration raises it, and Postgres itself does for a
 * genuine serialization failure. New functions must never raise 40001:
 * PostgREST retries it without limit.
 */
export function isConflictError(error: { code?: string | null } | null | undefined): boolean {
  return error?.code === "PT409" || error?.code === "40001";
}
