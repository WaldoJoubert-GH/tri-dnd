// Who answers: the providers, their models, and signing in with an API key. The key is kept by the system's credential
// store (src-tauri/src/assistant.rs), never in the app's own files.

import { invoke, isTauri } from "@tauri-apps/api/core";
import { createModels, type Api, type Model, type MutableModels, type Provider } from "@earendil-works/pi-ai";

export type ProviderId = "anthropic" | "openai" | "google" | "openrouter" | "opencode" | "opencode-go";

interface Info {
  id: ProviderId; label: string; hint: string; keys: string;
  /** Tried in this order. */
  first: string[];
  load: () => Promise<Provider>;
}

export const PROVIDERS: Info[] = [
  { id: "anthropic", label: "Anthropic (Claude)", hint: "sk-ant-…", keys: "https://platform.claude.com/settings/keys", first: ["claude-opus-5-6"], load: async () => (await import("@earendil-works/pi-ai/providers/anthropic")).anthropicProvider() as Provider },
  { id: "openai", label: "OpenAI", hint: "sk-…", keys: "https://platform.openai.com/api-keys", first: ["gpt-6.2-sol", "gpt-5.5"], load: async () => (await import("@earendil-works/pi-ai/providers/openai")).openaiProvider() as Provider },
  { id: "google", label: "Google (Gemini)", hint: "AIza…", keys: "https://aistudio.google.com/apikey", first: ["gemini-3.8-flash", "gemini-flash-latest"], load: async () => (await import("@earendil-works/pi-ai/providers/google")).googleProvider() as Provider },
  { id: "openrouter", label: "OpenRouter", hint: "sk-or-…", keys: "https://openrouter.ai/keys", first: ["anthropic/claude-opus-5.6"], load: async () => (await import("@earendil-works/pi-ai/providers/openrouter")).openrouterProvider() as Provider },
  { id: "opencode", label: "OpenCode Zen", hint: "sk-…", keys: "https://opencode.ai/auth", first: ["claude-opus-5-6"], load: async () => (await import("@earendil-works/pi-ai/providers/opencode")).opencodeProvider() as Provider },
  { id: "opencode-go", label: "OpenCode Go", hint: "sk-…", keys: "https://opencode.ai/auth", first: ["kimi-k3.1-pro", "kimi-k3"], load: async () => (await import("@earendil-works/pi-ai/providers/opencode-go")).opencodeGoProvider() as Provider },
];
export const providerInfo = (id: string) => PROVIDERS.find((p) => p.id === id);

const models: MutableModels = createModels();

/** A provider's models, for a list. The batch ones answer hours later. */
export async function modelsOf(id: ProviderId): Promise<Model<Api>[]> {
  if (!models.getProvider(id)) models.setProvider(await providerInfo(id)!.load());
  // Anthropic would otherwise keep the conversation between messages, to have only the new part sent.
  const whole = (m: Model<Api>) => (m.api === "anthropic-messages" ? { ...m, compat: { ...m.compat, supportsMessageThreads: false } } as Model<Api> : m);
  return models.getModels(id).filter((m) => !m.id.endsWith(":batch")).map(whole).toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export const firstModel = (id: ProviderId, all: Model<Api>[]) => providerInfo(id)!.first.find((x) => all.some((m) => m.id === x)) ?? all[0]?.id ?? "";

/** A model by id. One that's newer than the app is taken to work like its nearest relative. */
export function modelFrom(all: Model<Api>[], id: string, first: string): Model<Api> {
  const known = all.find((m) => m.id === id);
  if (known) return known;
  const shared = (m: Model<Api>) => { let i = 0; while (i < id.length && m.id[i] === id[i]) i++; return i; };
  const near = all.reduce((best, m) => (shared(m) > shared(best) ? m : best), all.find((m) => m.id === first) ?? all[0]);
  return { ...near, id, name: id };
}

/**
 * Calls go through Rust, as most providers don't let web pages call them, or not for every model or answer. Which
 * addresses it may reach is in src-tauri/capabilities/default.json.
 */
const throughRust = async () => (isTauri() ? ((await import("@tauri-apps/plugin-http")).fetch as typeof fetch) : undefined);

/** Answers as the model writes them, paid for with `key`. */
export async function streamWith(id: ProviderId, key: string) {
  await modelsOf(id);
  const fetch = await throughRust();
  // OpenCode Go refuses requests that don't say which conversation they belong to.
  const session = crypto.randomUUID();
  const headers = (options?: { sessionId?: string; headers?: object }) => id.startsWith("opencode") && { headers: { ...options?.headers, "x-opencode-session": options?.sessionId ?? session } };
  return ((model, context, options) => models.streamSimple(model, context, { ...options, ...headers(options), apiKey: key, identity: { attribution: null, userAgent: "short" }, ...(fetch && { fetch }) })) as MutableModels["streamSimple"];
}

/** Sends one word to see that the key and the model work. Throws what the provider says. */
export async function tryOut(model: Model<Api>, key: string) {
  const stream = await streamWith(model.provider as ProviderId, key);
  const answer = await stream(model, { messages: [{ role: "user", content: "Say hi.", timestamp: Date.now() }] }, { maxTokens: 64, signal: AbortSignal.timeout(45_000) }).result();
  if (answer.stopReason === "error" || answer.stopReason === "aborted") throw new Error(answer.errorMessage || "The provider didn't answer.");
}

// ---- the key

export const loadKey = (provider: ProviderId) => invoke<string | null>("assistant_key_load", { provider });
export const saveKey = (provider: ProviderId, key: string) => invoke<void>("assistant_key_save", { provider, key });
export const clearKey = (provider: ProviderId) => invoke<void>("assistant_key_clear", { provider });
