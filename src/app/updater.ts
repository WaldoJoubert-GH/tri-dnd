// Auto-update: check GitHub Releases, download in the background, then offer a restart.
// Installing is never done without the user's click. "Check for updates" runs the same check now.

import { createSignal } from "solid-js";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { openSheet } from "../modules/characters/sheet";
import { flushState } from "../shared/state/state";

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

export const appVersion = __APP_VERSION__;

/** The downloaded update waiting for a restart, if any. */
const [ready, setReady] = createSignal<Update | null>(null);
export { ready as updateReady };

/** What the last check found, for the About dialog. */
export type UpdateStatus =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "downloading"; version: string }
  | { kind: "current"; at: Date }
  | { kind: "failed"; error: string }
  | { kind: "install-failed"; error: string };
const [status, setStatus] = createSignal<UpdateStatus>({ kind: "idle" });
export { status as updateStatus };

let busy = false;

/** Check now, and download what it finds. Does nothing in dev builds, which don't update themselves. */
export async function checkForUpdates() {
  if (import.meta.env.DEV || busy || ready()) return;
  busy = true;
  setStatus({ kind: "checking" });
  try {
    const update = await check();
    if (!update) {
      setStatus({ kind: "current", at: new Date() });
      return;
    }
    setStatus({ kind: "downloading", version: update.version });
    await update.download();
    setReady(update);
    setStatus({ kind: "idle" });
  } catch (e) {
    console.error("update check failed:", e);
    setStatus({ kind: "failed", error: String(e) });
  } finally {
    busy = false;
  }
}

/** Check now and then periodically. */
export function startUpdateChecks() {
  if (import.meta.env.DEV) return;
  void checkForUpdates();
  window.setInterval(checkForUpdates, CHECK_EVERY_MS);
}

/** Install the downloaded update and restart into it. */
export async function installUpdate() {
  const update = ready();
  if (!update) return;
  try {
    await flushState();
    if (!(await (openSheet()?.flush() ?? true))) throw new Error("the open sheet couldn't be saved");
    await update.install(); // Windows: the installer quits the app itself
    await relaunch();
  } catch (e) {
    console.error("update install failed:", e);
    setStatus({ kind: "install-failed", error: String(e) });
  }
}
