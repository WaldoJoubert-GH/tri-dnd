// Render Markdown to HTML. DOMPurify strips anything executable, because the page holds the Tauri
// IPC bridge.

import DOMPurify from "dompurify";
import { marked } from "marked";

export const renderMarkdown = (src: string): string =>
  DOMPurify.sanitize(marked.parse(src, { async: false }), { USE_PROFILES: { html: true } });
