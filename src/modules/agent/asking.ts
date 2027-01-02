// Whether the assistant is open beside what's being edited, and how it's opened and closed.

import { createEffect, createSignal, onCleanup } from "solid-js";

export function createAsking() {
  // Opening it when it's open already still puts the cursor in it.
  const [asking, setAsking] = createSignal(false, { equals: false });
  /** A question asked from elsewhere on the page. */
  const [question, setQuestion] = createSignal("");
  return {
    asking, setAsking, question, setQuestion,
    /** Opens the assistant with a question. */
    ask(text: string) {
      setQuestion(text);
      setAsking(true);
    },
  };
}
export type Asking = ReturnType<typeof createAsking>;

/** Ctrl K, and the button that opens it. */
export function dockAssistant({ asking, setAsking }: Asking) {
  let button: HTMLButtonElement | undefined;
  // Once opened it stays, so closing it doesn't interrupt an answer.
  const [asked, setAsked] = createSignal(false);
  createEffect(() => asking() && setAsked(true));
  const close = () => {
    setAsking(false);
    button?.focus();
  };
  const toggle = () => (asking() ? close() : setAsking(true));
  const shortcut = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() !== "k" || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    toggle();
  };
  document.addEventListener("keydown", shortcut);
  onCleanup(() => document.removeEventListener("keydown", shortcut));
  return { asked, close, toggle, setButton: (el: HTMLButtonElement) => void (button = el) };
}
