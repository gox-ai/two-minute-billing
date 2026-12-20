/**
 * The plan catalogue for a Cloud docs build, read once before the prerender. Prerendering
 * ~1,300 routes keeps the event loop too busy to answer a live read in time, and an empty
 * catalogue fails every marketing page, so prerendered pages read this file instead
 * (server/api/plans.get.ts). Writes `docs-site/server/assets/plans-snapshot.json`; a
 * self-hosted build has no pricing page and gets no file. A Cloud build without the
 * catalogue stops here.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const DIR = join(ROOT, "docs-site/server/assets");
const OUT = join(DIR, "plans-snapshot.json");

const base = process.env.NUXT_PRICING_API_URL;
const business = process.env.NUXT_PRICING_BUSINESS;

if (process.env.NUXT_PUBLIC_EDITION !== "cloud" || !base || !business) {
  if (existsSync(OUT)) rmSync(OUT);
  console.log("plan snapshot: not a Cloud build with a catalogue, skipped");
} else {
  const url = `${base.replace(/\/+$/, "")}/checkout/v1/pricing/${encodeURIComponent(business)}`;
  let page: { display_plans?: { amount_minor: number }[] } | undefined;
  let reason = "";
  for (let attempt = 1; attempt <= 3 && !page; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      page = await res.json();
    } catch (e) {
      // The reason only: the address is not printed.
      reason = (e as Error).message;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 2000));
    }
  }
  const free = (page?.display_plans ?? []).filter((p) => p.amount_minor === 0).length;
  if (!page || free === 0) {
    console.error(`plan snapshot: could not read the catalogue (${reason || "no Free band"})`);
    process.exit(1);
  }
  mkdirSync(DIR, { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(page)}\n`);
  console.log(`plan snapshot: ${free} Free bands written`);
}
