/**
 * Move `id` within `order`: onto `before` (drag and drop — it takes that item's place) or one
 * step earlier/later. Returns the new order (unchanged if the ids aren't there).
 */
export function reorder(order: readonly string[], id: string, to: { before: string } | { step: -1 | 1 }): string[] {
  const from = order.indexOf(id);
  if (from < 0) return [...order];
  const rest = order.filter((x) => x !== id);
  let at: number;
  if ("before" in to) {
    const target = order.indexOf(to.before);
    if (target < 0 || to.before === id) return [...order];
    at = target > from ? rest.indexOf(to.before) + 1 : rest.indexOf(to.before);
  } else at = from + to.step;
  rest.splice(Math.max(0, Math.min(rest.length, at)), 0, id);
  return rest;
}
