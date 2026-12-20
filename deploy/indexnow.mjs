#!/usr/bin/env node
// Tell IndexNow (Bing, and the engines it shares with) which site pages changed.
//
//   node deploy/indexnow.mjs <old-sitemap.xml> <new-sitemap.xml>   # pages new or with a new lastmod
//   node deploy/indexnow.mjs --url <url> [--url <url> ...]          # these pages
//   add --dry-run to either to print the pages without sending them
//
// The key is the file docs-site/public/<32 hex>.txt; the site serves it so the engines can
// check we own the host. lastmod is a day, so a second deploy on the same day sends only pages
// that are new that day. Exits 0 on any IndexNow error: a missed ping never fails a deploy.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ENDPOINT = "https://api.indexnow.org/indexnow";
const MAX_URLS = 10_000;

const publicDir = join(dirname(fileURLToPath(import.meta.url)), "..", "docs-site", "public");
const keyFile = readdirSync(publicDir).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) {
  console.log("  indexnow: no key file in docs-site/public, skipped");
  process.exit(0);
}
const key = keyFile.slice(0, -4);

/** loc → lastmod ("" when the entry has none). */
function readSitemap(path) {
  const map = new Map();
  const xml = readFileSync(path, "utf8");
  for (const [, body] of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = /<loc>([^<]+)<\/loc>/.exec(body)?.[1]?.trim();
    if (loc) map.set(loc, /<lastmod>([^<]+)<\/lastmod>/.exec(body)?.[1]?.trim() ?? "");
  }
  return map;
}

const dryRun = process.argv.includes("--dry-run");
const args = process.argv.slice(2).filter((a) => a !== "--dry-run");
let urls;
if (args[0] === "--url") {
  urls = args.filter((_, i) => args[i - 1] === "--url");
} else if (args.length === 2) {
  const before = readSitemap(args[0]);
  const after = readSitemap(args[1]);
  if (after.size === 0) {
    console.log("  indexnow: the new sitemap has no URLs, skipped");
    process.exit(0);
  }
  urls = [...after].filter(([loc, mod]) => before.get(loc) !== mod).map(([loc]) => loc);
} else {
  console.error("usage: indexnow.mjs <old-sitemap.xml> <new-sitemap.xml> | --url <url> ...");
  process.exit(2);
}

if (urls.length === 0) {
  console.log("  indexnow: no changed pages");
  process.exit(0);
}
const host = new URL(urls[0]).host;
const list = urls.filter((u) => new URL(u).host === host).slice(0, MAX_URLS);
if (dryRun) {
  console.log(`  indexnow (dry run): would send ${list.length} page(s) for ${host}`);
  for (const u of list) console.log(`    ${u}`);
  process.exit(0);
}
try {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host,
      key,
      keyLocation: `https://${host}/${keyFile}`,
      urlList: list,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  // 200 and 202 are accepted; 202 means the key is still being checked.
  const ok = res.status === 200 || res.status === 202;
  console.log(
    `  indexnow: ${list.length} page(s) sent, answered ${res.status}${ok ? "" : " (not accepted)"}`,
  );
  for (const u of list.slice(0, 20)) console.log(`    ${u}`);
  if (list.length > 20) console.log(`    … and ${list.length - 20} more`);
} catch (e) {
  console.log(`  indexnow: request failed (${e instanceof Error ? e.message : e}), skipped`);
}
