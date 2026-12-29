import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import type { Caller } from "@/lib/keys/caller";
import { CONNECT, isTool } from "@/lib/mcp/tool-names";
import { utcDay } from "@/lib/security/visitor";

/**
 * Counts what assistants do, for the admin panel. Only sizes, times and results
 * are kept: never an address, a name or the text of a request.
 */

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** Fixed names, because anyone can write anything into this header. */
const apps: [part: RegExp, name: string][] = [
  [/claude-code/i, "Claude Code"],
  [/claude/i, "Claude app"],
  // Before OpenAI and Google in general, because one name may hold the other.
  [/codex/i, "Codex"],
  [/antigravity/i, "Antigravity"],
  [/gemini-cli|geminicli/i, "Gemini CLI"],
  [/gemini/i, "Gemini app"],
  [/cursor|grok/i, "Cursor"],
  [/vscode|visual studio code/i, "VS Code"],
  [/openai|chatgpt/i, "ChatGPT"],
  [/inspector/i, "MCP Inspector"],
];
export const appOf = (agent: string | null) => apps.find(([part]) => part.test(agent ?? ""))?.[1] ?? "Other app";

const connecting = new Set(["initialize", "server/discover", "tools/list"]);

/** Null for messages that are not worth a count, such as a ping. */
export function readCall(body: string): { tool: string; sent: number } | null {
  let message: unknown;
  try {
    message = JSON.parse(body);
  } catch {
    return null;
  }
  if (!isObject(message) || typeof message.method !== "string") return null;
  if (connecting.has(message.method)) return { tool: CONNECT, sent: 0 };
  if (message.method !== "tools/call" || !isObject(message.params)) return null;
  const { name, arguments: input } = message.params;
  if (typeof name !== "string" || !isTool(name)) return null;
  return { tool: name, sent: name.length + JSON.stringify(input ?? {}).length };
}

/** The answer is one JSON message, sent plainly or as an event stream. */
function parseReply(text: string): Json {
  const plain = text.trimStart().startsWith("{");
  const line = plain ? text : text.split(/\r?\n/).findLast((part) => part.startsWith("data: "))?.slice(6);
  const message: unknown = JSON.parse(line ?? "null");
  if (!isObject(message)) throw new Error("An answer to an assistant was not JSON");
  return message;
}

/** Pictures are left out of the size: they are not read as text. */
export function readReply(tool: string, text: string): { received: number; failed: boolean; links: number } {
  const { result } = parseReply(text);
  if (!isObject(result)) return { received: 0, failed: true, links: 0 };
  if (tool === CONNECT) return { received: JSON.stringify(result).length, failed: false, links: 0 };
  const parts = Array.isArray(result.content) ? result.content.filter(isObject) : [];
  const words = parts.map((part) => (typeof part.text === "string" ? part.text : "")).join("");
  const failed = result.isError === true;
  let links = 0;
  if (tool === "shorten_link" && words.startsWith("{")) {
    const { results } = JSON.parse(words) as { results?: { result: string }[] };
    links = results?.filter((one) => one.result === "created").length ?? 0;
  }
  return { received: words.length, failed, links };
}

/** Reads a copy of the answer and saves after the real one was sent, so nobody waits for this. */
export function countUse(caller: Caller, agent: string | null, body: string, answer: Response, started: number): void {
  const call = readCall(body);
  if (!call) return;
  const copy = answer
    .clone()
    .text()
    .then((text) => ({ text, ms: Math.round(performance.now() - started) }));
  // Without this, a client that hangs up early would leave an error nobody catches.
  copy.catch(() => undefined);
  after(async () => {
    try {
      const { text, ms } = await copy;
      const { received, failed, links } = readReply(call.tool, text);
      const bad = failed ? 1 : 0;
      await db().$executeRaw`
        INSERT INTO "AssistantUse" AS a
          ("keyId", "day", "tool", "ownerId", "app", "calls", "failed", "links", "sent", "received", "ms", "slowest")
        VALUES (${caller.keyId}::uuid, ${utcDay(new Date())}::date, ${call.tool}, ${caller.userId}, ${appOf(agent)},
          1, ${bad}, ${links}, ${call.sent}, ${received}, ${ms}, ${ms})
        ON CONFLICT ("keyId", "day", "tool") DO UPDATE SET
          "app" = EXCLUDED."app", "calls" = a."calls" + 1, "failed" = a."failed" + EXCLUDED."failed",
          "links" = a."links" + EXCLUDED."links", "sent" = a."sent" + EXCLUDED."sent",
          "received" = a."received" + EXCLUDED."received", "ms" = a."ms" + EXCLUDED."ms",
          "slowest" = greatest(a."slowest", EXCLUDED."slowest")`;
    } catch (error) {
      await reportError("Count assistant use", error);
    }
  });
}
