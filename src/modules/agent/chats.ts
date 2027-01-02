// The chats, kept until New chat is pressed: one for each character and homebrew book (src-tauri/src/chats.rs).

import { invoke } from "@tauri-apps/api/core";
import { toast } from "../../shared/ui/toast";
import type { Kept } from "./session";

/** As last saved here, which the database may not have yet. */
const latest = new Map<string, string | null>();
/** Chats that are still ending, after their page was left. */
const ending = new Map<string, Promise<unknown>>();
let writes: Promise<unknown> = Promise.resolve();
let told = false;

/** One after the other, so an older one never lands last. */
function write(key: string, data: string | null) {
  latest.set(key, data);
  writes = writes
    .then(() => (data === null ? invoke("chat_clear", { key }) : invoke("chat_save", { key, data })))
    .catch((e) => {
      if (!told) toast({ text: "Your chat with the assistant couldn't be saved", detail: String(e), bad: true });
      told = true;
    });
}
export const saveChat = <T>(key: string, kept: Kept<T>) => write(key, JSON.stringify(kept));
export const clearChat = (key: string) => write(key, null);
/** Reading the chat waits for this. */
export const endChat = (key: string, done: Promise<unknown>) => void ending.set(key, done);

export async function loadChat<T>(key: string): Promise<Kept<T> | undefined> {
  await ending.get(key);
  const data = latest.has(key) ? latest.get(key) : await invoke<string | null>("chat_load", { key });
  if (!data) return undefined;
  const kept = JSON.parse(data) as Kept<T>;
  return Array.isArray(kept?.items) && Array.isArray(kept.messages) ? kept : undefined;
}
