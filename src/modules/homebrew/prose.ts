// What's written in a book as HTML. A book can come from someone else, so only plain formatting is left in: no links or
// pictures, which would load something or lead the window away.

import DOMPurify from "dompurify";
import { marked } from "marked";

const TAGS = ["p", "br", "strong", "em", "del", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "hr", "table", "thead", "tbody", "tr", "th", "td", "code", "pre"];

/** A table whose first heading is a die, such as d6, gets a button to roll on it. */
export const renderProse = (src: string): string =>
  DOMPurify.sanitize(marked.parse(src, { async: false, breaks: true }), { ALLOWED_TAGS: TAGS, ALLOWED_ATTR: [] })
    .replace(/(<thead>\s*<tr>\s*<th>)(d\d{1,3})(<\/th>)/gi, '$1<button type="button" title="Roll on this table">$2</button>$3');

/** The row of a table a roll lands on, by what its first column says: 3, 3-4 or 3–4. Percentile tables write 100 as 00. */
export function rowFor(roll: number, firsts: string[]) {
  return firsts.findIndex((t) => {
    const m = /^(\d+)(?:\s*[-–—]\s*(\d+))?/.exec(t.trim());
    if (!m) return false;
    const [from, to] = [m[1], m[2] ?? m[1]].map((x) => (/^0+$/.test(x) ? 100 : Number(x)));
    return roll >= from && roll <= to;
  });
}
