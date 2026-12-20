import type { Ref } from "vue";

/**
 * A tool's state in the address (?key=value), so a shared link opens on it. A prerendered page
 * hydrates on its plain path and the router restores the query after, so the route is watched,
 * not read once. The default state keeps the address clean. Not router.replace: a query change
 * must not scroll or re-run the page.
 */
export function useQueryState<T>(
  key: string,
  initial: T,
  parse: (raw: string) => T | undefined,
  format: (value: T) => string = String,
): Ref<T> {
  const route = useRoute();
  const read = (): T | undefined => {
    const raw = route.query[key];
    const s = Array.isArray(raw) ? raw[0] : raw;
    return typeof s === "string" ? parse(s) : undefined;
  };
  const state = ref(read() ?? initial) as Ref<T>;

  watch(
    () => route.query[key],
    () => {
      const v = read();
      if (v !== undefined && v !== state.value) state.value = v;
    },
  );
  // A slider fires dozens of changes a second, and browsers throttle history.replaceState
  // (Chrome: ~100 calls per 10 s), which made the pricing slider stutter. Write the URL once
  // the value settles.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const write = () => {
    timer = undefined;
    const u = new URL(location.href);
    const f = format(state.value);
    if (f === "" || f === format(initial)) u.searchParams.delete(key);
    else u.searchParams.set(key, f);
    if (u.href !== location.href) window.history.replaceState(window.history.state, "", u);
  };
  watch(state, () => {
    if (!import.meta.client) return;
    clearTimeout(timer);
    timer = setTimeout(write, 300);
  });
  onScopeDispose(() => {
    if (timer !== undefined) {
      clearTimeout(timer);
      write();
    }
  });
  return state;
}

/** Parse helpers for the usual state shapes. */
export const queryOneOf =
  <T extends string>(allowed: readonly T[]) =>
  (raw: string): T | undefined =>
    allowed.find((a) => a === raw);

export const queryNumber =
  (lo: number, hi: number) =>
  (raw: string): number | undefined => {
    const n = Number(raw);
    return raw !== "" && Number.isFinite(n) && n >= lo && n <= hi ? n : undefined;
  };
