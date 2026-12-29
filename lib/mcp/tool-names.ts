/** The tools of lib/mcp/tools.ts, as admins read them. */
const tools = {
  shorten_link: "Shorten links",
  find_links: "Find links",
  list_links: "List links",
  get_link_stats: "Get link statistics",
  get_qr_code: "Get a QR code",
  turn_link_off: "Turn a link off",
  turn_link_on: "Turn a link on",
} as const;

export const CONNECT = "connect";

export type ToolName = keyof typeof tools;
export const isTool = (name: string): name is ToolName => Object.hasOwn(tools, name);
export const toolLabel = (name: string) => (isTool(name) ? tools[name] : "Connect and read the tool list");
