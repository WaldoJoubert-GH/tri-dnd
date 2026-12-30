// About dialog: the running version, a "Check for updates" button and the changelog.
// Opened from the version in the corner. Click the backdrop or press Escape to close.

import { Show, createSignal } from "solid-js";
import { openUrl } from "@tauri-apps/plugin-opener";
import changelog from "../../CHANGELOG.md?raw";
import { releaseSections } from "../shared/text/changelog";
import { renderMarkdown } from "../shared/text/markdown";
import { Modal } from "../shared/ui/Modal";
import { appVersion, checkForUpdates, installUpdate, updateReady, updateStatus } from "./updater";

export const [aboutOpen, setAboutOpen] = createSignal(false);

const sections = releaseSections(changelog);
/** How many releases show before "Load more". */
const SHOWN = 4;
const latest = renderMarkdown(sections.slice(0, SHOWN).join("\n"));
const older = sections.length > SHOWN ? renderMarkdown(sections.slice(SHOWN).join("\n")) : "";

function statusText() {
  if (import.meta.env.DEV) return "Dev build: updates are off";
  const s = updateStatus();
  if (s.kind === "install-failed") return `Update failed: ${s.error}`;
  const u = updateReady();
  if (u) return `${u.version} is downloaded. Restart to install it.`;
  switch (s.kind) {
    case "checking": return "Checking for updates…";
    case "downloading": return `Downloading ${s.version}…`;
    case "current": return `Up to date · checked ${s.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    case "failed": return `Update check failed: ${s.error}`;
    default: return "Checks for updates at startup and every 6 hours";
  }
}

/** Links open in the browser; followed here, they would replace the app. */
function openLink(e: MouseEvent) {
  const a = (e.target as Element).closest("a");
  if (!a) return;
  e.preventDefault();
  if (/^https?:/.test(a.href)) openUrl(a.href).catch((err) => console.error("openUrl failed:", err));
}

export function AboutDialog() {
  const busy = () => ["checking", "downloading"].includes(updateStatus().kind);
  const [showOlder, setShowOlder] = createSignal(false);
  return (
    <Show when={aboutOpen()}>
      <Modal label="About tri-dnd" onClose={() => setAboutOpen(false)}>
        <div class="about">
          <header>
            <span>tri-dnd <span class="ver">v{appVersion}</span></span>
            <button aria-label="Close" onClick={() => setAboutOpen(false)}>✕</button>
          </header>
          <div class="upd">
            <span role="status">{statusText()}</span>
            <Show
              when={updateReady()}
              fallback={
                <button disabled={import.meta.env.DEV || busy()} onClick={checkForUpdates}>
                  Check for updates
                </button>
              }
            >
              {(u) => <button class="primary" onClick={installUpdate}>↻ Restart to update · {u().version}</button>}
            </Show>
          </div>
          <div class="log" onClick={openLink} onAuxClick={openLink}>
            <div class="md" innerHTML={latest} />
            <Show when={older}>
              <Show
                when={showOlder()}
                fallback={<button class="more" onClick={() => setShowOlder(true)}>Load more</button>}
              >
                <div class="md" innerHTML={older} />
              </Show>
            </Show>
          </div>
        </div>
      </Modal>
    </Show>
  );
}
