// Buttons and form fields with Tri-Team's look.

import { For, Show, createUniqueId, splitProps, type JSX, type ParentProps } from "solid-js";
import { Modal } from "./Modal";
import X from "lucide-solid/icons/x";
import { Glyph, type Icon } from "./icon";

const VARIANT = {
  default: "bg-primary text-primary-foreground hover:bg-primary/80",
  outline: "border-border bg-background shadow-xs hover:bg-muted dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
  secondary: "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
  ghost: "hover:bg-muted dark:hover:bg-muted/50",
  destructive: "bg-destructive/10 text-destructive hover:bg-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30",
};
const SIZE = {
  default: "h-9 gap-1.5 px-3 [&_svg]:size-4",
  sm: "h-8 gap-1 px-2.5 [&_svg]:size-4",
  xs: "h-6 gap-1 px-2 text-xs [&_svg]:size-3",
  icon: "size-8 [&_svg]:size-4",
};

export function Button(props: JSX.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE }) {
  const [own, rest] = splitProps(props, ["variant", "size", "class"]);
  return (
    <button
      type="button"
      {...rest}
      class={`inline-flex shrink-0 items-center justify-center rounded-md border border-transparent font-medium whitespace-nowrap transition-colors select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-50 ${VARIANT[own.variant ?? "default"]} ${SIZE[own.size ?? "default"]} ${own.class ?? ""}`}
    />
  );
}

export const FIELD =
  "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 py-1 shadow-xs placeholder:text-muted-foreground dark:bg-input/30";

export const Text = (props: JSX.InputHTMLAttributes<HTMLInputElement>) => <input type="text" {...props} class={`${FIELD} ${props.class ?? ""}`} />;

/** A whole number, handed over when it's finished (Enter, or leaving the field) so "-" can be typed on the way. */
export function Num(props: { value: number; onChange: (n: number) => void; min?: number; max?: number; id?: string; class?: string; label?: string }) {
  return (
    <input
      type="number"
      id={props.id}
      aria-label={props.label}
      min={props.min}
      max={props.max}
      class={`${FIELD} ${props.class ?? ""}`}
      value={props.value}
      onChange={(e) => {
        const n = Math.trunc(Number(e.currentTarget.value)) || 0;
        const kept = Math.min(props.max ?? 9_999_999, Math.max(props.min ?? -9_999_999, n));
        props.onChange(kept);
        e.currentTarget.value = String(kept);
      }}
    />
  );
}

export function Select(props: { value: string; onChange: (v: string) => void; options: [value: string, label: string, disabled?: boolean][]; id?: string; label?: string; class?: string }) {
  return (
    <select id={props.id} aria-label={props.label} class={`${FIELD} [&>option]:bg-popover ${props.class ?? ""}`} onChange={(e) => props.onChange(e.currentTarget.value)}>
      <For each={props.options}>
        {([value, label, disabled]) => <option value={value} disabled={disabled} selected={value === props.value}>{label}</option>}
      </For>
    </select>
  );
}

/** A row of choices with one picked. `clear` lets the picked one be turned off. */
export function Segments(props: { value: string; onChange: (v: string) => void; options: [value: string, label: string, name?: string, icon?: Icon][]; label: string; clear?: boolean; class?: string }) {
  return (
    <div role="group" aria-label={props.label} class={`flex w-fit overflow-hidden rounded-md border shadow-xs ${props.class ?? ""}`}>
      <For each={props.options}>
        {([value, label, name, icon]) => (
          <button
            type="button"
            aria-pressed={props.value === value}
            aria-label={name}
            class="inline-flex h-8 flex-1 items-center justify-center gap-1 border-l px-2 text-xs font-medium whitespace-nowrap first:border-l-0 hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            onClick={() => props.onChange(props.clear && props.value === value ? "" : value)}
          >
            <Glyph icon={icon} class="size-3.5" />{label}
          </button>
        )}
      </For>
    </div>
  );
}

/** A label over its field; the field takes the id it's given. */
export function Field(props: { label: string; icon?: Icon; hint?: string; class?: string; children: (id: string) => JSX.Element }) {
  const id = createUniqueId();
  return (
    <div class={`grid content-start gap-1.5 ${props.class ?? ""}`}>
      <label for={id} class="flex items-center gap-1.5 font-medium"><Glyph icon={props.icon} />{props.label}</label>
      {props.children(id)}
      <Show when={props.hint}><p class="text-xs text-muted-foreground">{props.hint}</p></Show>
    </div>
  );
}

/** A titled window: a box in the middle, or with `side` a panel along the right edge. `clear` leaves what's behind it undimmed. */
export function Window(props: ParentProps<{ title: string; icon?: Icon; about?: string; side?: boolean; wide?: boolean; clear?: boolean; onClose: () => void; footer?: JSX.Element }>) {
  return (
    <Modal label={props.title} onClose={props.onClose} class={`${props.side ? "side" : ""} ${props.clear ? "clear" : ""}`}>
      <div
        class={`flex min-h-0 flex-col bg-popover text-popover-foreground shadow-lg ${props.side ? `h-dvh border-l ${props.wide ? "w-[min(45rem,100vw)]" : "w-[min(25rem,100vw)]"}` : "max-h-[92dvh] w-[min(32rem,calc(100vw-2rem))] rounded-xl border"}`}
      >
        <header class="flex items-start gap-3 border-b p-4">
          <div class="min-w-0 flex-1">
            <h2 class="flex items-center gap-2 text-lg leading-tight font-semibold"><Glyph icon={props.icon} class="size-5 text-primary" /><span class="truncate">{props.title}</span></h2>
            <Show when={props.about}><p class="mt-1 text-muted-foreground">{props.about}</p></Show>
          </div>
          <Button size="icon" variant="ghost" aria-label="Close" onClick={props.onClose}><X /></Button>
        </header>
        <div class="min-h-0 flex-1 overflow-y-auto p-4">{props.children}</div>
        <Show when={props.footer}><footer class="flex items-center justify-end gap-2 border-t p-4">{props.footer}</footer></Show>
      </div>
    </Modal>
  );
}

/** Asks before something that can't be taken back. */
export function Confirm(props: { title: string; text: string; action: string; icon: Icon; onConfirm: () => void; onClose: () => void }) {
  return (
    <Window
      title={props.title}
      icon={props.icon}
      onClose={props.onClose}
      footer={<><Button variant="outline" onClick={props.onClose}><X /> Cancel</Button><Button variant="destructive" onClick={() => { props.onClose(); props.onConfirm(); }}><Glyph icon={props.icon} class="" /> {props.action}</Button></>}
    >
      <p>{props.text}</p>
    </Window>
  );
}
