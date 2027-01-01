// One short message at the bottom of the window. A popover, so it shows above an open <dialog>.

import { Show, createEffect, createSignal } from "solid-js";
import CircleCheck from "lucide-solid/icons/circle-check";
import CircleX from "lucide-solid/icons/circle-x";
import { Button } from "./controls";
import { Glyph, type Icon } from "./icon";

type Toast = { text: string; detail?: string; bad?: boolean; icon?: Icon; action?: { label: string; icon: Icon; run: () => void } };
const [current, setCurrent] = createSignal<Toast | null>(null);
let timer: number | undefined;

export function toast(t: Toast) {
  clearTimeout(timer);
  setCurrent(t);
  timer = window.setTimeout(() => setCurrent(null), t.action || t.bad ? 7000 : 3500);
}

export const clearToast = () => setCurrent(null);

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Runs something that can fail and shows why. False when it did. */
export async function attempt(run: () => Promise<unknown>) {
  try {
    await run();
    return true;
  } catch (e) {
    toast({ text: message(e), bad: true });
    return false;
  }
}

export function Toasts() {
  let el!: HTMLDivElement;
  createEffect(() => {
    // Shown again for each message, to come above a dialog opened since.
    if (el.matches(":popover-open")) el.hidePopover();
    if (current()) el.showPopover();
  });
  return (
    <div ref={el} popover="manual" role="status" class="inset-x-0 top-auto bottom-3 m-auto w-fit max-w-md rounded-xl border bg-popover px-4 py-3 text-popover-foreground shadow-lg">
      <Show when={current()}>
        {(t) => (
          <div class="flex items-center gap-3">
            <Glyph icon={t().icon ?? (t().bad ? CircleX : CircleCheck)} class={`size-5 ${t().bad ? "text-destructive" : "text-primary"}`} />
            <div>
              <p class={`font-medium ${t().bad ? "text-destructive" : ""}`}>{t().text}</p>
              <Show when={t().detail}><p class="text-xs text-muted-foreground">{t().detail}</p></Show>
            </div>
            <Show when={t().action}>
              {(a) => <Button size="xs" variant="outline" onClick={() => { a().run(); setCurrent(null); }}><Glyph icon={a().icon} class="" /> {a().label}</Button>}
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
}
