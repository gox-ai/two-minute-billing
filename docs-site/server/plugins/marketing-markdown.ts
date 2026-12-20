import { createError, eventHandler, setResponseHeader } from "h3";
import { markdownTwinRoute } from "../../app/utils/routes";
import { htmlToMarkdown } from "../lib/html-to-markdown";

/**
 * `/<page>.md`: every marketing page as Markdown, for AI answer engines. Made from the page's
 * own rendered HTML, so it cannot drift from it. Same placement as blog-markdown.ts.
 *
 * The homepage is `/home.md`, not `/index.md`: the agent-discovery module answers that one with
 * the site's agent resource index (sitemap, MCP, skills), which a homepage twin would hide.
 */
const render = defineCachedFunction(
  async (path: string, site: string) => {
    const html = await $fetch<string>(path, { headers: { accept: "text/html" } });
    const page = await htmlToMarkdown(html, site, path);
    if (!page) throw createError({ statusCode: 404, statusMessage: "Page not found" });
    const q = (s: string) => JSON.stringify(s);
    return [
      "---",
      `title: ${q(page.title)}`,
      `description: ${q(page.description)}`,
      `canonical_url: ${q(page.canonical)}`,
      "---",
      "",
      `${page.body}\n`,
    ].join("\n");
  },
  { name: "marketing-markdown", getKey: (path: string) => path, maxAge: 3600, swr: true },
);

export default defineNitroPlugin((nitroApp) => {
  const handler = eventHandler(async (event) => {
    if (event.method !== "GET" && event.method !== "HEAD") return;
    const route = markdownTwinRoute(event.path.split("?")[0]!);
    if (!route) return;
    const pub = useRuntimeConfig(event).public;
    if (pub.edition !== "cloud") return;

    const site = String(pub.siteUrl ?? "").replace(/\/+$/, "");
    const md = await render(route, site);
    setResponseHeader(event, "content-type", "text/markdown; charset=utf-8");
    // The page's own canonical: the homepage's ends in a slash.
    setResponseHeader(event, "link", `<${site}${route}>; rel="canonical"`);
    return event.method === "HEAD" ? "" : md;
  });
  // Index 0 is Nitro's route-rules handler; keep it first.
  nitroApp.h3App.stack.splice(1, 0, { route: "", handler });
});
