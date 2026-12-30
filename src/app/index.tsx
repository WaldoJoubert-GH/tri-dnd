/* @refresh reload */
import { render } from "solid-js/web";
import "./styles.css";
import App from "./App";

// Opening the Vite URL in a normal browser has no Rust backend, so saved state can't work there.
const inTauri = "__TAURI_INTERNALS__" in window;

render(
  () =>
    inTauri ? (
      <App />
    ) : (
      <p class="no-tauri">
        This page needs the tri-dnd backend. Run <code>bun run tauri dev</code> and use the app window instead.
      </p>
    ),
  document.getElementById("root")!,
);
