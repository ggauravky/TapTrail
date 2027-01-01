/** The same list with one entry at another place. Places outside the list change nothing. */
export function moved<Item>(items: Item[], from: number, to: number): Item[] {
  if (from === to || !(from in items) || !(to in items)) return items;
  const rest = items.toSpliced(from, 1);
  return rest.toSpliced(to, 0, items[from]);
}
