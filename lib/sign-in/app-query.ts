/**
 * The request of an app inside the address of a page: only the part that Better
 * Auth signed, without anything added later. Null when there is none.
 */
export function appQuery(params: URLSearchParams): string | null {
  if (!params.has("sig")) return null;
  const signed = new Set(["sig", "ba_param", ...params.getAll("ba_param")]);
  return new URLSearchParams([...params].filter(([name]) => signed.has(name))).toString();
}
