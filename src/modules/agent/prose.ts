// What the model writes, as HTML. Only plain formatting is left in: a link or a picture could carry what's on the sheet
// somewhere else, or lead the window away.

import DOMPurify from "dompurify";
import { Marked } from "marked";

const TAGS = ["p", "br", "strong", "em", "del", "ul", "ol", "li", "blockquote", "hr", "table", "thead", "tbody", "tr", "th", "td", "code", "pre"];
const marked = new Marked({ breaks: true });

export const renderAnswer = (src: string): string => DOMPurify.sanitize(marked.parse(src, { async: false }), { ALLOWED_TAGS: TAGS, ALLOWED_ATTR: [] });
