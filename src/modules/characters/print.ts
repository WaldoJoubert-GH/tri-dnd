// Printing pages to a PDF: a character's (PdfPanel.tsx) or a homebrew book's (../homebrew/BookPages.tsx).

import * as api from "./api";
import "./pdf.css";

/** Prints copies of the pages: styles.css and pdf.css leave only those on paper. False when it's cancelled. */
export async function printPages(pages: HTMLElement, name: string) {
  const print = document.createElement("div");
  print.className = "pdf-print";
  // The colours, but not a preview's scale.
  print.style.cssText = pages.style.cssText;
  print.style.transform = "";
  print.append(...[...pages.children].map((p) => p.cloneNode(true)));
  document.body.append(print);
  try {
    await Promise.all([...print.querySelectorAll("img")].map((im) => im.decode().catch(() => {})));
    return await api.exportPdf(name);
  } finally {
    print.remove();
  }
}
