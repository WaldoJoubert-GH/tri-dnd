// The app shell: loads the saved state, then shows the page. Blank for now, apart from the
// version in the corner (opens About) and the restart button when an update is ready.

import { Show, createSignal, onMount } from "solid-js";
import { loadState, persistChanges, setApp } from "../shared/state/state";
import { AboutDialog, setAboutOpen } from "./About";
import { appVersion, installUpdate, startUpdateChecks, updateReady } from "./updater";

export default function App() {
  const [ready, setReady] = createSignal(false);
  const [error, setError] = createSignal("");
  persistChanges(ready);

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
          <p class="error" role="alert">Your saved data couldn't be loaded, so changes won't be saved: {error()}</p>
        </Show>
      </main>
      <footer class="status">
        <Show when={updateReady()}>
          {(u) => <button class="update" onClick={installUpdate}>↻ Restart to update · {u().version}</button>}
        </Show>
        <button class="ver" title="About tri-dnd and changelog" onClick={() => setAboutOpen(true)}>v{appVersion}</button>
      </footer>
      <AboutDialog />
    </>
  );
}
