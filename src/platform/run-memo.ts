/**
 * Reads that stay fixed for one batch run (an import): the business's limits row, its custom-field
 * definitions. Inside `withRunMemo` the first answer per key is reused; outside it, every call
 * reads. A writer that changes a memoized row calls `forgetRunMemo` so the run sees its own write.
 */
import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage<Map<string, Promise<unknown>>>();

/** Run `fn` with a fresh memo that ends with it. */
export function withRunMemo<T>(fn: () => Promise<T>): Promise<T> {
  return scope.run(new Map(), fn);
}

/** `read()` once per `key` inside `withRunMemo`; outside it, just `read()`. A failure is not kept. */
export async function runMemo<T>(key: string, read: () => Promise<T>): Promise<T> {
  const memo = scope.getStore();
  if (!memo) return read();
  let p = memo.get(key) as Promise<T> | undefined;
  if (!p) {
    p = read();
    memo.set(key, p);
    p.catch(() => memo.delete(key));
  }
  return structuredClone(await p);
}

/** Drop every memoized key that starts with `prefix`. */
export function forgetRunMemo(prefix: string): void {
  const memo = scope.getStore();
  if (!memo) return;
  for (const key of memo.keys()) if (key.startsWith(prefix)) memo.delete(key);
}
