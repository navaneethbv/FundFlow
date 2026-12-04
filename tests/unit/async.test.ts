import { describe, expect, it } from "vitest";
import { chunkArray, runSequentially } from "@/lib/async";

describe("chunkArray", () => {
  it("splits items into fixed-size slices", () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkArray([], 3)).toEqual([]);
  });
});

describe("runSequentially", () => {
  it("runs items in strict order and awaits each before starting the next", async () => {
    const events: string[] = [];
    await runSequentially(["a", "b", "c"], async (item, index) => {
      events.push(`start:${item}:${index}`);
      await Promise.resolve();
      events.push(`end:${item}:${index}`);
    });
    expect(events).toEqual([
      "start:a:0",
      "end:a:0",
      "start:b:1",
      "end:b:1",
      "start:c:2",
      "end:c:2",
    ]);
  });

  it("stops early when the callback returns false", async () => {
    const visited: number[] = [];
    await runSequentially([1, 2, 3, 4], async (item) => {
      visited.push(item);
      if (item === 2) return false;
    });
    expect(visited).toEqual([1, 2]);
  });

  it("handles empty inputs", async () => {
    const visited: number[] = [];
    await runSequentially([], async (item: number) => {
      visited.push(item);
    });
    expect(visited).toEqual([]);
  });
});
