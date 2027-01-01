/** What owners, editors and viewers of a team can do. The guide and the landing page show it. */
export const ROLE_TABLE = [
  ["See links and their numbers", "Yes", "Yes", "Yes"],
  ["Download CSV files and QR codes", "Yes", "Yes", "Yes"],
  ["Make, change and delete links", "Yes", "Yes", "No"],
  ["Campaigns, QR designs and CSV upload", "Yes", "Yes", "No"],
  ["Invite, remove and change roles", "Yes", "No", "No"],
  ["API keys of the team", "Yes", "No", "No"],
  ["Rename or close the team", "Yes", "No", "No"],
] as const satisfies readonly (readonly [what: string, owner: "Yes" | "No", editor: "Yes" | "No", viewer: "Yes" | "No"])[];
