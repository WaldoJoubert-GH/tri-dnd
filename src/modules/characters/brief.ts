// Shortens rules text for a printed sheet.

/** Lines the library puts above a description, which the sheet shows elsewhere or can do without. */
const PREAMBLE = /^((Duration|Needs|Casting time|Components|Mastery):[^\n]*\n+)+/;

/** The opening sentences, up to about three lines. Something short is left whole. */
export function brief(text: string) {
  const body = text.trim().replace(PREAMBLE, "").replace(/\n{2,}/g, "\n");
  if (body.length <= 200) return body;
  let short = "";
  // A sentence can be all there is before a list, as in "You gain the following benefits."
  for (const sentence of body.match(/[^]+?[.!?](?=\s|$)\s*/g) ?? [body]) {
    if (short.length > 70 || (short && short.length + sentence.length > 260)) break;
    short += sentence;
  }
  return short.trim();
}
