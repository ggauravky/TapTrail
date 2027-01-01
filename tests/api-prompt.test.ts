import { describe, expect, it } from "vitest";
import { problems } from "@/lib/api/problems";
import { openapi } from "@/lib/api/openapi";
import { apiGuide, apiPrompt } from "@/lib/docs/api-prompt";

const site = "https://taptrail.example";
const spec = openapi(site);

describe("the API for agents", () => {
  it("names every request, field and error of the OpenAPI file", () => {
    const guide = apiGuide(site);
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const method of Object.keys(methods)) if (method !== "parameters") expect(guide).toContain(`| ${method.toUpperCase()} ${path} |`);
    }
    for (const field of Object.keys(spec.components.schemas.NewLink.properties)) expect(guide).toContain(`| ${field} |`);
    for (const [code, status] of Object.entries(problems)) expect(guide).toContain(`| ${code} | ${status} |`);
  });

  it("gives a prompt that leads to the guide and keeps the key out of the chat", () => {
    const prompt = apiPrompt(site);
    for (const path of ["/docs/api.md", "/api/v1/openapi.json", "/dashboard/api"]) expect(prompt).toContain(site + path);
    expect(prompt).toContain("Never ask me for the key in this chat");
    expect(prompt).not.toMatch(/ttapi_\w/);
  });
});
