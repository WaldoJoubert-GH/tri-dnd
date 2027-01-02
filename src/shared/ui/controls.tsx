// Buttons and form fields with Tri-Team's look.

import { For, Show, createEffect, createMemo, createSignal, createUniqueId, onCleanup, onMount, splitProps, type JSX, type ParentProps } from "solid-js";
import { Modal } from "./Modal";
import Check from "lucide-solid/icons/check";
import ChevronDown from "lucide-solid/icons/chevron-down";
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

type Option = [value: string, label: string, disabled?: boolean];

/**
 * A combo box: type to narrow the options down, or open it and pick one. With `free`, what's typed can be something that
 * isn't listed, and is handed over as it is when it's finished (Enter, or leaving the field), or with `live` while it's
 * typed. With `parts`, which takes a list written with commas apart, several can be picked.
 */
export function Select(props: { value: string; onChange: (v: string) => void; options: Option[]; id?: string; label?: string; class?: string; free?: boolean; live?: boolean; parts?: (text: string) => string[]; max?: number; invalid?: boolean; placeholder?: string }) {
  const listId = createUniqueId();
  let box!: HTMLDivElement, input!: HTMLInputElement;
  const [open, setOpen] = createSignal(false);
  /** What's being typed, until it's finished. */
  const [typed, setTyped] = createSignal<string>();
  /** The value of the option the keyboard is on. */
  const [active, setActive] = createSignal<string>();
  const shown = () => props.options.find(([v]) => v === props.value)?.[1] ?? (props.free ? props.value : "");
  const same = (text: string) => props.options.find(([, label, off]) => !off && label.toLowerCase() === text.trim().toLowerCase());
  /** What's being looked for: of a list, the part that's being typed. */
  const sought = () => {
    const text = typed();
    return text === undefined ? "" : props.parts ? props.parts(text).at(-1)! : text.trim();
  };
  const picked = createMemo(() => new Set(props.parts ? props.parts(props.value).map((x) => x.toLowerCase()) : []));
  const isPicked = (v: string) => (props.parts ? picked().has(v.toLowerCase()) : v === props.value);
  const matches = createMemo(() => {
    const find = sought().toLowerCase();
    return find ? props.options.filter(([, label]) => label.toLowerCase().includes(find)) : props.options;
  });
  const optionId = (v: string) => `${listId}-${props.options.findIndex(([x]) => x === v)}`;
  const isActive = (v: string) => active() === v;

  const show = () => {
    if (open()) return;
    setActive(!props.parts && props.options.some(([v]) => v === props.value) ? props.value : undefined);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setTyped(undefined);
  };
  const hand = (v: string) => {
    if (v !== props.value) props.onChange(v);
  };
  const pick = (v: string) => {
    close();
    hand(v);
  };
  /** Picks an option. In a list it takes the place of the part being typed, or is put in or taken out, and the list stays open. */
  const choose = (v: string) => {
    if (!props.parts) return pick(v);
    const typing = Boolean(sought()), all = props.parts(typed() ?? props.value);
    const rest = (typing ? all.slice(0, -1) : all).filter(Boolean), without = rest.filter((x) => x.toLowerCase() !== v.toLowerCase());
    const next = without.length === rest.length ? [...rest, v] : typing ? rest : without;
    setTyped(undefined);
    setActive(typing ? undefined : v);
    hand(next.join(", "));
  };
  /** Takes what was typed, or puts back what was there when it's nothing that can be picked. */
  const finish = () => {
    const text = typed();
    if (text !== undefined && props.parts) return pick(text.replace(/[\s,]+$/, "").trim());
    const option = text === undefined ? undefined : same(text);
    if (option) pick(option[0]);
    else if (text !== undefined && props.free) pick(text.trim());
    else close();
  };
  const step = (by: 1 | -1) => {
    const can = matches().filter(([, , off]) => !off);
    if (!can.length) return;
    const at = can.findIndex(([v]) => v === active());
    setActive(can[at < 0 ? (by > 0 ? 0 : can.length - 1) : (at + by + can.length) % can.length][0]);
  };
  const key = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (open()) step(e.key === "ArrowDown" ? 1 : -1);
      else show();
    } else if (e.key === "Enter") {
      // Never sends the form it's in, as a <select> doesn't either.
      e.preventDefault();
      const on = matches().find(([v, , off]) => !off && v === active());
      if (!open()) show();
      else if (on) choose(on[0]);
      else finish();
    } else if (e.key === "Escape" && open()) {
      // Only closes the list, not the window it's in.
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  /** In the top layer, as the windows it's used in would cut it off. */
  const List = () => {
    let el!: HTMLDivElement;
    const place = () => {
      const r = box.getBoundingClientRect(), below = innerHeight - r.bottom - 12, above = r.top - 12;
      el.style.minWidth = `${r.width}px`;
      el.style.maxWidth = `${Math.min(innerWidth - 16, Math.max(r.width, 320))}px`;
      const up = below < Math.min(el.scrollHeight, 288) && above > below;
      el.style.maxHeight = `${Math.max(64, Math.min(288, up ? above : below))}px`;
      el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8))}px`;
      el.style.top = up ? "auto" : `${r.bottom + 4}px`;
      el.style.bottom = up ? `${innerHeight - r.top + 4}px` : "auto";
    };
    const scrolled = (e: Event) => e.target !== el && place();
    onMount(() => {
      el.showPopover();
      addEventListener("scroll", scrolled, true);
      addEventListener("resize", place);
    });
    onCleanup(() => {
      removeEventListener("scroll", scrolled, true);
      removeEventListener("resize", place);
    });
    createEffect(() => {
      matches();
      const on = active();
      if (!el.isConnected) return;
      place();
      if (on !== undefined) document.getElementById(optionId(on))?.scrollIntoView({ block: "nearest" });
    });
    return (
      <div
        ref={el}
        id={listId}
        popover="manual"
        role="listbox"
        aria-multiselectable={props.parts ? true : undefined}
        aria-label={props.label ?? "Options"}
        class="fixed inset-auto m-0 overflow-y-auto overscroll-contain rounded-md border bg-popover p-1 text-sm font-normal text-popover-foreground shadow-lg"
        // Typing goes on in the field, and a label around it doesn't open it again.
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => e.preventDefault()}
      >
        <For each={matches()} fallback={<p class="px-2 py-1.5 text-muted-foreground">{props.free ? "Not listed. It's kept as you wrote it." : "Nothing matches."}</p>}>
          {([v, label, off]) => (
            <div
              id={optionId(v)}
              role="option"
              aria-selected={isPicked(v)}
              aria-disabled={off}
              class={`flex items-start gap-2 rounded-sm px-2 py-1.5 ${off ? "opacity-50" : "cursor-pointer"} ${isActive(v) ? "bg-accent text-accent-foreground" : ""}`}
              onPointerMove={() => !off && setActive(v)}
              onClick={() => !off && choose(v)}
            >
              <span class="min-w-0 flex-1">{label}</span>
              <Check class={`mt-0.5 size-4 shrink-0 ${isPicked(v) ? "" : "invisible"}`} />
            </div>
          )}
        </For>
      </div>
    );
  };

  return (
    <div ref={box} class={`${FIELD} flex items-center gap-1 pr-2! has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-ring ${props.invalid ? "border-destructive!" : ""} ${props.class ?? ""}`}>
      <input
        ref={input}
        type="text"
        id={props.id}
        role="combobox"
        aria-label={props.label}
        aria-autocomplete="list"
        aria-invalid={props.invalid}
        aria-expanded={open()}
        aria-controls={open() ? listId : undefined}
        aria-activedescendant={open() && matches().some(([v]) => isActive(v)) ? optionId(active()!) : undefined}
        autocomplete="off"
        spellcheck={false}
        maxLength={props.free ? (props.max ?? 80) : undefined}
        placeholder={props.placeholder}
        class="h-full w-full min-w-0 flex-1 bg-transparent text-ellipsis outline-none! placeholder:text-muted-foreground"
        value={typed() ?? shown()}
        onInput={(e) => {
          const text = e.currentTarget.value;
          show();
          setTyped(text);
          // Something of your own isn't swapped for an option that only looks like it.
          if (props.live) props.onChange(text);
          setActive((props.free ? same(sought()) : same(text) ?? (text.trim() ? matches().find(([, , off]) => !off) : undefined))?.[0]);
        }}
        onClick={() => {
          if (open()) return;
          show();
          // A list is added to, not written over.
          if (!props.parts) input.select();
        }}
        on:keydown={key}
        onBlur={finish}
      />
      <ChevronDown
        class="size-4 shrink-0 cursor-pointer text-muted-foreground"
        onMouseDown={(e: MouseEvent) => {
          e.preventDefault();
          if (open()) return finish();
          input.focus();
          if (!props.parts) input.select();
          show();
        }}
        onClick={(e: MouseEvent) => e.preventDefault()}
      />
      <Show when={open()}><List /></Show>
    </div>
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
