"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { chooseListLayout, type ListLayout } from "@/lib/list-layout";

const BUSY = ["data-billy-resizing", "data-billy-moving"];

/**
 * Which list layout to mount, from the width of the list's own card.
 *
 * `probe` is a zero-height element inside the card that is 1px wide only while the card's
 * `list-narrow` container query matches, so the hook reads the same verdict CSS applies and
 * the two can never disagree at a fractional width. A wide card keeps the table even when it
 * is wider than the card: it scrolls inside the card, with its title column pinned.
 *
 * The server cannot know the width, so the server render, the hydration and the rest of the
 * stream mount `both` and CSS shows the right one. Only after `load` does the unused layout
 * unmount: while the server still streams, a part of the list may be a pending Suspense
 * segment, and unmounting the layout that holds it makes the late segment land on a removed
 * node (a hydration error, then a client re-render).
 *
 * A client navigation mounts `both` for its first commit and drops one in a layout effect,
 * before the first paint: the card has no width until it is in the DOM.
 *
 * While Billy's edge is dragged or the panel moves (`<html data-billy-resizing>`,
 * `data-billy-moving`) the mounted layout stays, and app/motion/billy-push.css keeps it shown:
 * a swap mid-move rebuilds every row in one frame. It swaps once the page has settled.
 */
export function useListLayout(
  probe: React.RefObject<HTMLElement | null>,
  body: React.RefObject<HTMLElement | null>,
): ListLayout {
  const [narrow, setNarrow] = React.useState<boolean | null>(null);
  const layout = chooseListLayout(narrow);

  React.useLayoutEffect(() => {
    const el = probe.current;
    const box = body.current;
    if (!el || !box) return;
    const read = () => el.offsetWidth > 0;
    const html = document.documentElement;
    const settled = () =>
      document.readyState === "complete" && !BUSY.some((a) => html.hasAttribute(a));
    const sync = () => flushSync(() => setNarrow(read()));
    const onLoad = () => sync();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (document.readyState === "complete") setNarrow(read());
    else window.addEventListener("load", onLoad, { once: true });
    // The probe changes size only when the verdict flips. Commit in the same frame, so the
    // layout CSS has just shown is mounted before the paint.
    const ro = new ResizeObserver(() => {
      if (settled()) sync();
    });
    ro.observe(el);
    const mo = new MutationObserver(() => {
      if (settled()) sync();
    });
    mo.observe(html, { attributeFilter: BUSY });
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("load", onLoad);
    };
  }, [probe, body]);

  return layout;
}

/**
 * Marks the list body `data-scrolled` while its table is scrolled sideways, so the pinned
 * title column draws its edge only when data sits under it. Pass to `onScrollCapture`: the
 * scroll container is inside `<Table>`, and scroll events do not bubble.
 */
export function markScrolled(e: React.UIEvent<HTMLElement>) {
  const t = e.target as HTMLElement;
  if (t.dataset.slot !== "table-container") return;
  e.currentTarget.toggleAttribute("data-scrolled", t.scrollLeft > 0);
}
