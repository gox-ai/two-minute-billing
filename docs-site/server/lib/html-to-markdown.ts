import type { Element, Nodes, Parents, Root, RootContent } from "hast";
import rehypeParse from "rehype-parse";
import rehypeRemark from "rehype-remark";
import remarkGfm from "remark-gfm";
import remarkStringify from "remark-stringify";
import { unified } from "unified";

/**
 * A marketing page's rendered HTML as Markdown: its `<main>`, with what a reader of text has no
 * use for left out. Rules, in the order they apply:
 * - `data-md="skip"` drops an element and everything in it (set it in the component);
 * - `aria-hidden`, `hidden` (an accordion panel is the one exception), scripts, styles, media,
 *   dialogs, navigation and form controls are dropped;
 * - a button is dropped, except an accordion trigger, which holds the question;
 * - links turn absolute against `site`.
 */
const DROP_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "img",
  "picture",
  "video",
  "audio",
  "canvas",
  "iframe",
  "dialog",
  "nav",
  "header",
  "footer",
  "aside",
  "form",
  "input",
  "select",
  "textarea",
  "output",
  "label",
  "button",
]);

const isEl = (n: Nodes): n is Element => n.type === "element";
const prop = (el: Element, key: string) => el.properties?.[key];

function find(node: Nodes, test: (el: Element) => boolean): Element | undefined {
  if (isEl(node) && test(node)) return node;
  if ("children" in node) {
    for (const c of node.children) {
      const hit = find(c, test);
      if (hit) return hit;
    }
  }
}

function textOf(node: Nodes): string {
  if (node.type === "text") return node.value;
  return "children" in node ? node.children.map(textOf).join("") : "";
}

function dropped(el: Element): boolean {
  if (prop(el, "dataMd") === "skip") return true;
  if (prop(el, "ariaHidden") === "true") return true;
  if (
    prop(el, "hidden") !== undefined &&
    prop(el, "hidden") !== false &&
    prop(el, "role") !== "region"
  ) {
    return true;
  }
  if (el.tagName === "button") return prop(el, "dataSlot") !== "trigger";
  return DROP_TAGS.has(el.tagName);
}

/** A list whose items are all `<details>` (the FAQ box): its numbering is noise, so unwrap it. */
function isFaqList(el: Element): boolean {
  if (el.tagName !== "ol" && el.tagName !== "ul") return false;
  const items = el.children.filter(isEl);
  return (
    items.length > 0 &&
    items.every((li) => li.children.some((c) => isEl(c) && c.tagName === "details"))
  );
}

function absolute(href: string, site: string, page: string): string {
  if (href.startsWith("#")) return `${page}${href}`;
  if (href.startsWith("//")) return `https:${href}`;
  return href.startsWith("/") ? `${site}${href}` : href;
}

/** Inline tags that CSS often stacks as blocks; side by side in the source they would fuse. */
const STACKED = new Set(["span", "small", "b", "strong", "em", "i", "a"]);

function clean(parent: Parents, site: string, page: string): void {
  const out: RootContent[] = [];
  for (const child of parent.children) {
    if (child.type === "comment") continue;
    const prev = out.at(-1);
    if (prev && isEl(child)) {
      const fused = isEl(prev)
        ? STACKED.has(prev.tagName) && STACKED.has(child.tagName)
        : prev.type === "text" &&
          /\S$/.test(prev.value) &&
          (child.tagName === "span" || child.tagName === "small");
      if (fused) out.push({ type: "text", value: " " });
    }
    if (!isEl(child)) {
      out.push(child);
      continue;
    }
    if (dropped(child)) continue;
    if (child.tagName === "button") {
      // An accordion trigger: the question, as a bold paragraph.
      const q = textOf(child).trim();
      if (q) {
        out.push({
          type: "element",
          tagName: "p",
          properties: {},
          children: [
            {
              type: "element",
              tagName: "strong",
              properties: {},
              children: [{ type: "text", value: q }],
            },
          ],
        });
      }
      continue;
    }
    if (child.tagName === "a") {
      const href = prop(child, "href");
      if (typeof href === "string") child.properties.href = absolute(href, site, page);
    }
    clean(child, site, page);
    // A card's stretched link has no text of its own.
    if (child.tagName === "a" && !textOf(child).trim()) continue;
    if (isFaqList(child))
      out.push(...child.children.flatMap((li) => (isEl(li) ? li.children : [])));
    else out.push(child);
  }
  parent.children = out as Element["children"];
}

export interface MarkdownPage {
  title: string;
  description: string;
  canonical: string;
  body: string;
}

/** Null when the document has no `<main>`. */
export async function htmlToMarkdown(
  html: string,
  site: string,
  path: string,
): Promise<MarkdownPage | null> {
  const tree: Root = unified().use(rehypeParse).parse(html);
  const main = find(tree, (el) => el.tagName === "main");
  if (!main) return null;

  const title = textOf(
    find(tree, (el) => el.tagName === "title") ?? { type: "text", value: "" },
  ).trim();
  const meta = find(tree, (el) => el.tagName === "meta" && prop(el, "name") === "description");
  const canonical = find(
    tree,
    (el) => el.tagName === "link" && String(prop(el, "rel")) === "canonical",
  );
  const url = `${site}${path === "/" ? "" : path}`;

  clean({ type: "root", children: [main] }, site, url);
  const root: Root = { type: "root", children: [main] };
  const mdast = await unified().use(rehypeRemark).run(root);
  const body = unified()
    .use(remarkGfm)
    .use(remarkStringify, { bullet: "-", emphasis: "_", rule: "-", listItemIndent: "one" })
    .stringify(mdast as never);

  return {
    title,
    description: String(prop(meta ?? ({ properties: {} } as Element), "content") ?? ""),
    canonical: String(prop(canonical ?? ({ properties: {} } as Element), "href") ?? url),
    // U+2060 keeps a link's trailing punctuation attached on screen; it is invisible noise here.
    body: body
      .replace(/\u2060/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  };
}
