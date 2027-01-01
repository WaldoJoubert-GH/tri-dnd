// The app shell: loads the saved state, then shows the characters, with the version in the corner
// (opens About) and the restart button when an update is ready.

import { Show, createSignal, onCleanup, onMount } from "solid-js";
import LogOut from "lucide-solid/icons/log-out";
import RotateCw from "lucide-solid/icons/rotate-cw";
import ScrollText from "lucide-solid/icons/scroll-text";
import CircleX from "lucide-solid/icons/circle-x";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Characters } from "../modules/characters/CharactersPage";
import { openSheet } from "../modules/characters/sheet";
import { openEditor } from "../modules/homebrew/editor";
import { flushState, loadState, persistChanges, setApp } from "../shared/state/state";
import { followTheme } from "../shared/theme";
import { Confirm } from "../shared/ui/controls";
import { Toasts } from "../shared/ui/toast";
import { AboutDialog, setAboutOpen } from "./About";
import { appVersion, installUpdate, startUpdateChecks, updateReady } from "./updater";

export default function App() {
  const [ready, setReady] = createSignal(false);
  const [error, setError] = createSignal("");
  const [stuck, setStuck] = createSignal(false);
  persistChanges(ready);
  followTheme();

  // Closing waits for the last change to be saved; when it can't be, it asks first.
  const closing = getCurrentWindow().onCloseRequested(async (e) => {
    await flushState();
    if (await ((openSheet() ?? openEditor())?.finish() ?? true)) return;
    e.preventDefault();
    setStuck(true);
  });
  onCleanup(() => void closing.then((stop) => stop()));

  onMount(async () => {
    // First, and whatever becomes of the state: an update may be what fixes it.
    startUpdateChecks();
    try {
      await loadState();
    } catch (e) {
      // Not ready, so nothing is saved over a state that couldn't be read.
      console.error("state_load failed:", e);
      setError(String(e));
      return;
    }
    setReady(true);
    setApp("lastVersion", appVersion);
  });

  return (
    <>
      <main>
        <Show when={error()}>
          <p class="error" role="alert"><CircleX class="mr-1.5 inline size-4" />Your settings couldn't be loaded, so changes to them won't be saved: {error()}</p>
        </Show>
        <Show when={ready() || error()}><Characters /></Show>
      </main>
      <footer class="status">
        <Show when={updateReady()}>
          {(u) => <button class="update" onClick={installUpdate}><RotateCw /> Restart to update · {u().version}</button>}
        </Show>
        <button class="ver" title="About tri-dnd and changelog" onClick={() => setAboutOpen(true)}><ScrollText /> v{appVersion}</button>
      </footer>
      <AboutDialog />
      <Show when={stuck()}>
        <Confirm title="Quit without saving?" text={(openSheet() ?? openEditor())?.error() ?? ""} action="Quit" icon={LogOut} onConfirm={() => void getCurrentWindow().destroy()} onClose={() => setStuck(false)} />
      </Show>
      <Toasts />
    </>
  );
}
