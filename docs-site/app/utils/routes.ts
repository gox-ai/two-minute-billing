import { COMPARE } from "./compare";
import { COMPANY, DEVELOPERS, GUIDES, PRODUCT, SOLUTIONS } from "./site";

/**
 * Every marketing page, from the site map the menus read. The sitemap and the prerender list
 * use it, so a page in the menus cannot be missing from either. Docs pages (/help) come from
 * the content collection instead.
 */
export const MARKETING_ROUTES: string[] = [
  "/",
  "/product",
  "/compare",
  "/solutions",
  // Linked from /security and the footer's bottom row, not the menus.
  "/sub-processors",
  "/privacy",
  "/terms",
  ...[...PRODUCT, ...SOLUTIONS, ...DEVELOPERS, ...COMPANY, ...GUIDES, ...COMPARE]
    .map((l) => l.to)
    .filter((to) => !to.startsWith("/help")),
].filter((to, i, all) => all.indexOf(to) === i);

/**
 * Where a marketing page's Markdown copy lives. The homepage is `/home.md`: `/index.md` belongs
 * to the agent-discovery module's site index.
 */
export const markdownTwinPath = (route: string): string =>
  route === "/" ? "/home.md" : `${route}.md`;

/** The page a Markdown address is the copy of, or null when it is not one (server/plugins/marketing-markdown.ts). */
export function markdownTwinRoute(path: string): string | null {
  if (!path.endsWith(".md")) return null;
  const route = path === "/home.md" ? "/" : path.slice(0, -3);
  return MARKETING_ROUTES.includes(route) ? route : null;
}
