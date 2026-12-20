/**
 * Lookups that stay fixed for one request on the routes that opt in (the hosted checkout):
 * the business row, its billing mode, its gateway accounts, its integration connections.
 * Inside the scope the first answer per key is reused; outside it, every call reads. Never
 * across requests. A writer that changes a memoized row calls `forgetRequestMemo`.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { FastifyRequest } from "fastify";

const scope = new AsyncLocalStorage<Map<string, Promise<unknown>>>();

/**
 * onRequest hook: open a memo for requests whose route pattern `applies` accepts. Opened
 * with `run` here because a store set later with `enterWith` does not reach the handler.
 */
export function requestMemoHook(applies: (routeUrl: string) => boolean) {
  return (req: FastifyRequest, _reply: unknown, done: () => void): void => {
    const url = req.routeOptions?.url;
    if (url && applies(url)) scope.run(new Map(), done);
    else done();
  };
}

/** Run `fn` with a fresh memo (scripts and tests; requests get one from the hook). */
export function withRequestMemo<T>(fn: () => Promise<T>): Promise<T> {
  return scope.run(new Map(), fn);
}

/** `read()` once per `key` inside the scope; outside it, just `read()`. A failure is not kept. */
export async function requestMemo<T>(key: string, read: () => Promise<T>): Promise<T> {
  const memo = scope.getStore();
  if (!memo) return read();
  let p = memo.get(key) as Promise<T> | undefined;
  if (!p) {
    // `Promise.resolve`: a query builder is a thenable that runs again on every `then`.
    p = Promise.resolve(read());
    memo.set(key, p);
    p.catch(() => memo.delete(key));
  }
  return structuredClone(await p);
}

/** True inside an opted-in request (or `withRequestMemo`). */
export function inRequestScope(): boolean {
  return scope.getStore() !== undefined;
}

/** True when `key` already has an answer (or one in flight) in this request's memo. */
export function inRequestMemo(key: string): boolean {
  return scope.getStore()?.has(key) ?? false;
}

/** Drop every memoized key that starts with `prefix`. */
export function forgetRequestMemo(prefix: string): void {
  const memo = scope.getStore();
  if (!memo) return;
  for (const key of memo.keys()) if (key.startsWith(prefix)) memo.delete(key);
}
