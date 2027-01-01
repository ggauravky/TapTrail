import { beforeEach, describe, expect, it, vi } from "vitest";
import { everything } from "@/lib/links/list";

/**
 * Next.js also renders pages ahead of a visit, and io() never answers then. A
 * query that reaches the database anyway makes the page fail (see lib/db.ts).
 */
const reached = vi.hoisted(() => ({ database: 0, waits: true }));

vi.mock("next/cache", () => ({ io: () => (reached.waits ? new Promise(() => {}) : Promise.resolve()) }));
vi.mock("@/lib/db", () => ({
  db: () => {
    reached.database++;
    throw new Error("The database was reached");
  },
}));
vi.mock("@/lib/redis", () => ({
  redis: () => {
    reached.database++;
    throw new Error("Redis was reached");
  },
  redisKey: (name: string) => name,
}));
vi.mock("@/lib/env", () => ({ env: () => ({ NEXT_PUBLIC_APP_URL: "https://taptrail.test", ADMIN_EMAILS: "" }) }));

const ID = "01900000-0000-7000-8000-000000000000";
const OWNER = "user_test";

const keys = await import("@/lib/keys/queries");
const links = await import("@/lib/links/queries");
const posters = await import("@/lib/posters/queries");
const qr = await import("@/lib/qr/queries");
const stats = await import("@/lib/stats/queries");
const admin = await import("@/lib/admin/queries");
const overview = await import("@/lib/admin/overview");
const assistants = await import("@/lib/admin/assistants");
const adminPages = await import("@/lib/admin/pages");
const bio = await import("@/lib/bio/queries");
const campaigns = await import("@/lib/campaigns/queries");
const teams = await import("@/lib/teams/queries");
const health = await import("@/lib/admin/health");
const tokens = await import("@/lib/api/queries");
const imports = await import("@/lib/imports/queries");
const adminTeams = await import("@/lib/admin/teams");
const adminApi = await import("@/lib/admin/api");
const pageStats = await import("@/lib/bio/stats");

const queries: Record<string, () => Promise<unknown>> = {
  listKeys: () => keys.listKeys(OWNER),
  listConnections: () => keys.listConnections(OWNER),
  newestLinks: () => links.newestLinks(OWNER, 6),
  countLinks: () => links.countLinks(OWNER),
  countBroken: () => links.countBroken(OWNER),
  linksPage: () => links.linksPage(OWNER, everything),
  getOwnLink: () => links.getOwnLink(OWNER, ID),
  listPosters: () => posters.listPosters(OWNER, 30, ID),
  getPoster: () => posters.getPoster(OWNER, ID),
  listStyles: () => qr.listStyles(OWNER),
  getKit: () => qr.getKit(OWNER),
  getLogo: () => qr.getLogo(OWNER, ID),
  getStats: () => stats.getStats(OWNER, ID, 30),
  getAllStats: () => stats.getAllStats(OWNER, 30),
  readDays: () => stats.readDays({ linkId: ID }, 30),
  readStats: () => stats.readStats({ linkId: ID }, 30),
  getTopLinks: () => stats.getTopLinks(OWNER, 30),
  searchLinks: () => admin.searchLinks("", "all", "", ""),
  searchUsers: () => admin.searchUsers("", "all", 1),
  listBlockedDomains: () => admin.listBlockedDomains(),
  openReports: () => admin.openReports(),
  listActions: () => admin.listActions(""),
  getOverview: () => overview.getOverview(30),
  countOpenReports: () => overview.countOpenReports(),
  searchPages: () => adminPages.searchPages("", "all", "", ""),
  openPageReports: () => adminPages.openPageReports(),
  getEditorPage: () => bio.getEditorPage(OWNER),
  ownCampaign: () => campaigns.ownCampaign(OWNER, ID),
  campaignChoices: () => campaigns.campaignChoices(OWNER),
  compareCampaigns: () => campaigns.compareCampaigns(OWNER, 30),
  campaignLinks: () => campaigns.campaignLinks(OWNER, ID, 30),
  countCampaignLinks: () => campaigns.countCampaignLinks(OWNER, ID),
  campaignStats: () => campaigns.campaignStats(OWNER, ID, 30),
  myTeams: () => teams.myTeams(OWNER),
  readTeam: () => teams.readTeam(OWNER, `team_${ID}`),
  readInvite: () => teams.readInvite(OWNER, "maya@example.test", "0"),
  searchTeams: () => adminTeams.searchTeams("", "all", ""),
  apiOverview: () => adminApi.apiOverview(30),
  searchTokens: () => adminApi.searchTokens("", 30, ""),
  listTokens: () => tokens.listTokens(OWNER),
  readProgress: () => imports.readProgress(OWNER, ID),
  recentImports: () => imports.recentImports(OWNER),
  bioStats: () => pageStats.bioStats(OWNER, 30),
  readSources: () => stats.readSources({ linkId: ID }, 30),
  getHealth: () => health.getHealth(),
  getAssistantOverview: () => assistants.getAssistantOverview(30),
  listAssistantUsers: () => assistants.listAssistantUsers(30, "", 1),
  getAssistantUser: () => assistants.getAssistantUser(OWNER, 30),
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("queries of pages", () => {
  beforeEach(() => {
    reached.database = 0;
    reached.waits = true;
  });

  it.each(Object.keys(queries))("%s waits for the visit before it opens a connection", async (name) => {
    queries[name]().catch(() => undefined);
    await settle();
    expect(reached.database).toBe(0);
  });

  it("really notices a query that reaches the database", async () => {
    reached.waits = false;
    await queries.getOwnLink().catch(() => undefined);
    expect(reached.database).toBe(1);
  });

  it("checks every query, so a new one has to be added here", () => {
    // These work on data that is already loaded.
    const plain = ["isLinkId", "toItem", "toChoice", "sameDesign", "currentDesigns", "withPictures", "countryName"];
    // Only server actions call these, after a press.
    // Runs only after readProgress() has found the upload.
    plain.push("importProblems");
    plain.push("matchingIds", "matchingCodes", "findOwnLinks", "editorLinks");
    const all = [keys, links, posters, qr, stats, admin, overview, health, assistants, adminPages, bio, campaigns, teams, adminTeams, adminApi, tokens, imports, pageStats].flatMap((module) =>
      Object.entries(module).flatMap(([name, value]) => (typeof value === "function" ? [name] : [])),
    );
    expect(all.filter((name) => !plain.includes(name)).toSorted()).toEqual(Object.keys(queries).toSorted());
  });
});
