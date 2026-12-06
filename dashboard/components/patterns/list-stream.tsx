"use client";

import * as React from "react";

/**
 * Where a `ListPage` sits relative to a `ListStream`:
 * - `fallback`: the rows are still loading. Header, crumbs, actions and toolbar draw for
 *   real; the body draws row bones.
 * - `content`: the rows have arrived and this tree replaced the fallback. The chrome draws
 *   with no entrance, so it does not blink; only the rows fade in.
 * - `null`: not streamed (the default).
 */
export type ListStreamPhase = "fallback" | "content" | null;

const ListStreamContext = React.createContext<ListStreamPhase>(null);

export function useListStreamPhase(): ListStreamPhase {
  return React.useContext(ListStreamContext);
}

/**
 * A list page whose chrome draws before its rows. The page renders its table with empty
 * data as `fallback` (the same props it will get, minus the rows) and the async component
 * that fetches the rows as `children`.
 *
 * The fallback is a separate tree: a dialog or menu opened in it closes when the rows
 * arrive. Narrowing (search, segment, sort, view) goes through the address bar, so the
 * content adopts it on mount.
 */
export function ListStream({
  fallback,
  children,
}: {
  fallback: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <React.Suspense fallback={<ListStreamContext value="fallback">{fallback}</ListStreamContext>}>
      <ListStreamContext value="content">{children}</ListStreamContext>
    </React.Suspense>
  );
}
