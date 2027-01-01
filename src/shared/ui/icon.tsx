// An icon that's handed over as a prop or picked from a map. Icons sit beside words, so screen readers skip them.

import type { LucideIcon } from "lucide-solid";
import { Show } from "solid-js";
import { Dynamic } from "solid-js/web";

export type Icon = LucideIcon;

/** Muted unless given a class; in a button, `class=""` leaves its size and colour to the button. */
export const Glyph = (props: { icon?: Icon; class?: string }) => (
  <Show when={props.icon}><Dynamic component={props.icon} class={`shrink-0 ${props.class ?? "size-4 text-muted-foreground"}`} /></Show>
);
