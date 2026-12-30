import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isConflictError } from "@/lib/db-conflict";

describe("isConflictError", () => {
  it.each([["PT409", true], ["40001", true], ["22023", false], [null, false]])("%s", (code, expected) => {
    expect(isConflictError({ code })).toBe(expected);
  });
  it("treats no error as no conflict", () => expect(isConflictError(null)).toBe(false));
});

it("adds no function that raises the endlessly retried SQLSTATE 40001", () => {
  const fixedBy = "20261230161101";
  const offenders = readdirSync("supabase/migrations")
    .filter((name) => name.slice(0, 14) > fixedBy)
    .filter((name) => /errcode\s*=\s*'40001'|raise\s+serialization_failure/i
      .test(readFileSync(`supabase/migrations/${name}`, "utf8")));
  expect(offenders).toEqual([]);
});
