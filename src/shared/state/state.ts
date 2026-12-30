// The app's state: one Solid store, saved as state.json by Rust (src-tauri/src/shared/store.rs).
// Its shape lives in migrate.ts.

import { createEffect, on } from "solid-js";
import { createStore } from "solid-js/store";
import { invoke } from "@tauri-apps/api/core";
import { defaults, migrate, type Persisted } from "./migrate";

export const [app, setApp] = createStore<Persisted>(defaults());

export async function loadState() {
  const json = await invoke<string | null>("state_load");
  if (json) setApp(migrate(JSON.parse(json)));
}

let timer: number | undefined;
/** The change waiting to be saved, if any. */
let pending: string | undefined;

/** Save a waiting change now. */
export async function flushState() {
  clearTimeout(timer);
  const json = pending;
  pending = undefined;
  if (json === undefined) return;
  await invoke("state_save", { json }).catch((e) => console.error("state_save failed:", e));
}

/** Debounced save on any change. Call inside a component; saves nothing until `ready`. */
export function persistChanges(ready: () => boolean) {
  createEffect(on(() => ready() && JSON.stringify(app), (json) => {
    if (!json) return;
    pending = json;
    clearTimeout(timer);
    timer = window.setTimeout(flushState, 300);
  }, { defer: true }));
}
