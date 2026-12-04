/** Split an array into fixed-size slices. */
export function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/**
 * Run an async callback sequentially over `items`. Return `false` from `fn` to
 * stop early (equivalent to `break` in a `for..of` loop).
 */
export async function runSequentially<T>(
  items: readonly T[],
  fn: (item: T, index: number) => Promise<boolean | void>,
): Promise<void> {
  async function step(index: number): Promise<void> {
    if (index >= items.length) return;
    const shouldContinue = await fn(items[index], index);
    if (shouldContinue === false) return;
    return step(index + 1);
  }
  return step(0);
}
