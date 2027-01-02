// What's written in a book as HTML. A book can come from someone else, so only plain formatting is left in: no links or
// pictures, which would load something or lead the window away.

import DOMPurify from "dompurify";
import { Marked, Renderer } from "marked";
import { DICE_IN_TEXT } from "../characters/rules";

const TAGS = ["p", "br", "strong", "em", "del", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "hr", "table", "thead", "tbody", "tr", "th", "td", "code", "pre", "mark", "var"];

/** Names in brackets, such as [Fireball], are marked to get the book's colour. A Markdown link isn't one. Dice are a <var>, and brackets right around them are marked too. */
const book = new Marked({
  breaks: true,
  renderer: {
    text(token) {
      if ("tokens" in token && token.tokens) return false;
      return Renderer.prototype.text.call(this, token).replace(DICE_IN_TEXT, "<var>$&</var>").replace(/\((<var>[^<]*<\/var>)\)/g, "<mark>($1)</mark>");
    },
  },
  extensions: [{
    name: "named",
    level: "inline",
    start: (src) => { const at = src.indexOf("["); return at < 0 ? undefined : at; },
    tokenizer(src) {
      const m = /^\[(?=[^\]]*[^\]\s])[^[\]\n]+\](?![([])/.exec(src);
      return m ? { type: "named", raw: m[0], tokens: this.lexer.inlineTokens(m[0].slice(1, -1)) } : undefined;
    },
    renderer(token) { return `<mark>[${this.parser.parseInline(token.tokens!)}]</mark>`; },
  }],
});
export const toHtml = (src: string): string => book.parse(src, { async: false });

/** Dice get a button to roll them. A table whose first heading is a die, such as d6, gets one to roll on it. */
export const renderProse = (src: string): string =>
  DOMPurify.sanitize(toHtml(src), { ALLOWED_TAGS: TAGS, ALLOWED_ATTR: [] })
    .replace(/(<thead>\s*<tr>\s*<th>)<var>(d\d{1,3})<\/var>(<\/th>)/gi, '$1<button type="button" title="Roll on this table">$2</button>$3')
    .replace(/<var>([^<]*)<\/var>/g, '<button type="button" class="dice" title="Roll">$1</button>');

/** Where in the Markdown a place in its rendered text is, by the text before it and the character after it. */
export function placeIn(src: string, before: string, next = "") {
  let at = 0;
  for (const ch of before.replace(/\s/g, "")) {
    const i = src.indexOf(ch, at);
    if (i >= 0) at = i + 1;
  }
  // Past marks such as ### that come before the next character.
  const i = next.trim() ? src.indexOf(next, at) : -1;
  return i < 0 ? at : i;
}

/** Plain text, such as a title, cut at its names in brackets: every second part is one. */
export const splitNames = (text: string) => text.split(/(\[[^[\]\n]*[^[\]\s][^[\]\n]*\])/);

/** The row of a table a roll lands on, by what its first column says: 3, 3-4 or 3–4. Percentile tables write 100 as 00. */
export function rowFor(roll: number, firsts: string[]) {
  return firsts.findIndex((t) => {
    const m = /^(\d+)(?:\s*[-–—]\s*(\d+))?/.exec(t.trim());
    if (!m) return false;
    const [from, to] = [m[1], m[2] ?? m[1]].map((x) => (/^0+$/.test(x) ? 100 : Number(x)));
    return roll >= from && roll <= to;
  });
}
