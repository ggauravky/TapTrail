/** What people may do in a team. Shared by the browser and the server; the server decides. */

export const roles = {
  OWNER: { name: "Owner", does: "Everything, also members, API keys and closing the team." },
  EDITOR: { name: "Editor", does: "Makes and changes links, campaigns and QR codes, and uploads CSV files." },
  VIEWER: { name: "Viewer", does: "Sees links and their numbers, and downloads them. Changes nothing." },
} as const;

export type Role = keyof typeof roles;
export type Need = "view" | "edit" | "manage";
export const isRole = (value: unknown): value is Role => typeof value === "string" && Object.hasOwn(roles, value);

/** The one place that says which role may do what. */
export const may = (role: Role, need: Need) =>
  role === "OWNER" || need === "view" || (need === "edit" && role === "EDITOR");

export const TEAMS_MAX = 5;
export const MEMBERS_MAX = 20;
export const TEAM_NAME_MAX = 40;
export const INVITE_DAYS = 7;

/** Which space the dashboard shows: empty for a person's own links, or the id of a team. */
export const SPACE_COOKIE = "space";
