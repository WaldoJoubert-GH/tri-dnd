import { expect, test } from "bun:test";
import allowed from "../../../src-tauri/capabilities/default.json";
import { PROVIDERS, firstModel, modelFrom, modelsOf, streamWith } from "./providers";

const rules = allowed.permissions.flatMap((p) => (typeof p === "string" ? [] : p.allow.map((a) => a.url.replace("*", ""))));

for (const p of PROVIDERS) test(`${p.label} starts with a model it has, at an address the app may reach`, async () => {
  const all = await modelsOf(p.id);
  expect(firstModel(p.id, all)).toBe(p.first[0]);
  expect(all.filter((m) => !rules.some((r) => `${m.baseUrl}/`.startsWith(r))).map((m) => m.baseUrl)).toEqual([]);
});

test("a model newer than the app works like its nearest relative", async () => {
  const all = await modelsOf("anthropic");
  expect(modelFrom(all, "claude-opus-5-6", "x").name).toBe("Claude Opus 5.6");
  const next = modelFrom(all, "claude-sonnet-7", "claude-opus-5-6");
  expect([next.id, next.api, next.baseUrl]).toEqual(["claude-sonnet-7", "anthropic-messages", "https://api.anthropic.com"]);
});

test("only OpenCode is told which conversation a message belongs to", async () => {
  const real = globalThis.fetch, sent: (string | null)[] = [];
  globalThis.fetch = (async (url: string | Request, init?: RequestInit) => {
    sent.push(new Headers(init?.headers ?? (url as Request).headers).get("x-opencode-session"));
    return new Response("{}", { status: 401 });
  }) as unknown as typeof fetch;
  try {
    for (const id of ["opencode-go", "opencode", "anthropic"] as const) {
      const all = await modelsOf(id), stream = await streamWith(id, "x");
      await (await stream(modelFrom(all, firstModel(id, all), ""), { messages: [{ role: "user", content: "Hi", timestamp: 0 }] }, { sessionId: "one" })).result();
    }
  } finally {
    globalThis.fetch = real;
  }
  expect([...new Set(sent.slice(0, -1)), sent.at(-1)]).toEqual(["one", null]);
});
