/** Product kinds a subscription carries at most once: one line per plan and per add-on. */
const ONCE_KINDS = new Set(["plan", "addon"]);

export interface ItemSetLine {
  productId: string;
  /** The product's kind; a line with no known kind is not checked. */
  kind: string | null | undefined;
  /** The price the line uses, named in the refusal. */
  pricePublicId: string;
}

/**
 * The first line of `after` whose plan or add-on product it holds more often than `before`
 * did, else null. A second price of the same add-on (its yearly and its monthly price) is a
 * second charge for the same thing; the caller changes the existing line's price or
 * quantity instead. Comparing with `before` keeps a subscription that already holds a
 * repeat (an import) editable.
 */
export function repeatedProduct(
  after: readonly ItemSetLine[],
  before: readonly Pick<ItemSetLine, "productId">[] = [],
): ItemSetLine | null {
  const had = new Map<string, number>();
  for (const l of before) had.set(l.productId, (had.get(l.productId) ?? 0) + 1);
  const seen = new Map<string, number>();
  for (const l of after) {
    if (!l.kind || !ONCE_KINDS.has(l.kind)) continue;
    const n = (seen.get(l.productId) ?? 0) + 1;
    seen.set(l.productId, n);
    if (n > 1 && n > (had.get(l.productId) ?? 0)) return l;
  }
  return null;
}

export function repeatedProductMessage(line: ItemSetLine): string {
  const what = line.kind === "plan" ? "plan" : "add-on";
  return (
    `We could not add price ${line.pricePublicId}. Its ${what} is already on this subscription, ` +
    `and a subscription has one line for each plan and add-on. ` +
    `Change the price or the quantity of that line instead.`
  );
}
