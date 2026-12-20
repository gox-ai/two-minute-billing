"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * First-party analytics for the hosted checkout and the portal. No cookie, no storage, no id
 * of its own: the server keys every event to the session the buyer already has. It reports
 * that the page ran, the visible time on each checkout step (`[data-checkout-step]`) or
 * portal section (`.portal-pane[data-pane]`), and invoice PDF clicks. Honours GPC and DNT.
 *
 * Checkout also reports its fields by NAME only, never what was typed: how often each was
 * entered, how often it turned wrong, and the last one entered. `card` is the gateway's frame.
 */
const TICK_MS = 1000;
const PDF = /^\/portal\/invoices\/[^/]+\/pdf$/;

function surfaceOf(path: string | null): "checkout" | "portal" | null {
  if (!path) return null;
  if (path === "/checkout") return "checkout";
  if (path === "/portal") return "portal";
  return null;
}

const FIELD_NAME = /^[a-z][a-z0-9_]{0,39}$/;

/** The form name of a checkout control, or `card` for a payment frame; null for anything else. */
function fieldOf(el: Element | null): string | null {
  if (!el || !el.closest("[data-checkout-step]")) return null;
  if (el.tagName === "IFRAME") return el.closest("#checkout-bot-check") ? null : "card";
  const name = (el as HTMLInputElement).name || el.id;
  return name && FIELD_NAME.test(name) ? name : null;
}

/** Fields shown as wrong now: marked by our checks, or by the browser after the buyer typed. */
function invalidFields(): Set<string> {
  const out = new Set<string>();
  let els: NodeListOf<Element>;
  try {
    els = document.querySelectorAll("[data-checkout-step] :is([aria-invalid=true], :user-invalid)");
  } catch {
    els = document.querySelectorAll("[data-checkout-step] [aria-invalid=true]");
  }
  for (const el of els) {
    const f = fieldOf(el);
    if (f) out.add(f);
  }
  return out;
}

function privacyRefused(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || navigator.doNotTrack === "1";
}

/** Checkout: the one current step. Portal: every section on screen and displayed. */
function visibleKeys(surface: "checkout" | "portal"): string[] {
  if (surface === "checkout") {
    const step = document.querySelector("[data-checkout-step]")?.getAttribute("data-checkout-step");
    return step ? [step] : [];
  }
  const out: string[] = [];
  const vh = window.innerHeight;
  for (const el of document.querySelectorAll<HTMLElement>(".portal-pane[data-pane]")) {
    const r = el.getBoundingClientRect();
    if (r.height === 0 || r.bottom <= 0 || r.top >= vh) continue;
    const shown = Math.min(r.bottom, vh) - Math.max(r.top, 0);
    if (shown >= Math.min(r.height, vh) * 0.3 && el.dataset.pane) out.push(el.dataset.pane);
  }
  return out;
}

export function StorefrontBeacon() {
  const surface = surfaceOf(usePathname());

  useEffect(() => {
    if (!surface || privacyRefused()) return;
    const url = `/${surface}/visit`;
    const post = (body: object, unloading = false) => {
      const json = JSON.stringify(body);
      if (unloading && navigator.sendBeacon) {
        navigator.sendBeacon(url, new Blob([json], { type: "application/json" }));
        return;
      }
      void fetch(url, {
        method: "POST",
        body: json,
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
      }).catch(() => undefined);
    };

    post({ kind: "view", framed: window.parent !== window });
    const fields = surface === "checkout";
    let focus: Record<string, number> = {};
    let errors: Record<string, number> = {};
    let last: string | null = null;
    let fieldsDirty = false;
    let wrong = new Set<string>();
    const entered = (f: string | null) => {
      if (!f || f === last) return;
      focus[f] = (focus[f] ?? 0) + 1;
      last = f;
      fieldsDirty = true;
    };
    const onFocusIn = (e: FocusEvent) => entered(fieldOf(e.target as Element | null));
    // A gateway's frame takes focus without a focusin on this document.
    const onBlur = () =>
      window.setTimeout(() => {
        const el = document.activeElement;
        if (el?.tagName === "IFRAME") entered(fieldOf(el));
      }, 0);
    const checkWrong = () => {
      const now = invalidFields();
      for (const f of now)
        if (!wrong.has(f)) {
          errors[f] = (errors[f] ?? 0) + 1;
          fieldsDirty = true;
        }
      wrong = now;
    };
    let acc: Record<string, number> = {};
    let current = visibleKeys(surface);
    let since = performance.now();
    const tick = () => {
      const now = performance.now();
      if (document.visibilityState === "visible")
        for (const k of current) acc[k] = (acc[k] ?? 0) + (now - since);
      since = now;
      current = visibleKeys(surface);
      if (fields) checkWrong();
    };
    const flush = () => {
      tick();
      const steps = Object.fromEntries(
        Object.entries(acc)
          .map(([k, ms]) => [k, Math.round(ms)] as const)
          .filter(([, ms]) => ms > 0),
      );
      acc = {};
      if (Object.keys(steps).length) post({ kind: "engage", steps }, true);
      if (fieldsDirty) {
        post({ kind: "fields", focus, errors, last }, true);
        focus = {};
        errors = {};
        fieldsDirty = false;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
      else since = performance.now();
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const href = a?.getAttribute("href");
      if (surface === "portal" && href && PDF.test(href)) post({ kind: "pdf" }, true);
    };

    const timer = window.setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    document.addEventListener("click", onClick, true);
    if (fields) {
      document.addEventListener("focusin", onFocusIn);
      window.addEventListener("blur", onBlur);
    }
    return () => {
      flush();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("blur", onBlur);
    };
  }, [surface]);

  return null;
}
