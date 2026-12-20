/**
 * Reads repeated inside ONE read-only, repeatable-read transaction (the access check): the same
 * read with the same inputs sees the same snapshot, so its first answer is its answer. The memo
 * lives for that one call only (no cache across requests); each caller gets its own copy.
 */
import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage<Map<string, Promise<unknown>>>();

/** Run `fn` with a fresh memo. Only for a read-only, repeatable-read transaction. */
export function withSnapshotMemo<T>(fn: () => Promise<T>): Promise<T> {
  return scope.run(new Map(), fn);
}

/**
 * Inside `withSnapshotMemo`: reads may go out together (pipelined), including ones a branch
 * later may not use. Elsewhere callers keep their one-at-a-time order.
 */
export function inSnapshotScope(): boolean {
  return scope.getStore() !== undefined;
}

/** `read()` once per `key` inside `withSnapshotMemo`; outside it, just `read()`. */
export async function snapshotMemo<T>(key: string, read: () => Promise<T>): Promise<T> {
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
