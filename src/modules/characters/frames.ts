// The ornate frames around a sheet's blocks, drawn as masks so they take the character's colour.
// Each is one corner, mirrored to the other three; styles.css (.frame) stretches what's between them.

import type { Corners } from "./look";

/** A corner's outline from the middle of the left side to the middle of the top, and what decorates it. */
export const CORNER: Record<Corners, { edge: string; trim: string }> = {
  sharp: { edge: "M3 48V3H48", trim: "M8 48V8H48M1 14V1H14" },
  soft: { edge: "M3 48V21L7 17Q7 7 17 7L21 3H48", trim: "M8 48V25Q10 10 25 8H48M1 30V13L13 1H30" },
  round: { edge: "M3 48V30Q3 3 30 3H48", trim: "M8 48V31Q8 8 31 8H48" },
};

const image = (corner: string) => {
  const all = ["", "translate(96) scale(-1 1)", "translate(0 96) scale(1 -1)", "translate(96 96) scale(-1)"].map((t) => `<g transform="${t}">${corner}</g>`).join("");
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">${all}</svg>`)}")`;
};

/** The CSS variables `.frame` reads. */
export const frameVars = (corners: Corners) => {
  const { edge, trim } = CORNER[corners];
  return {
    "--frame-line": image(`<path d="${edge}" fill="none" stroke="#000" stroke-width="3"/><path d="${trim}" fill="none" stroke="#000" stroke-opacity=".5"/>`),
    "--frame-fill": image(`<path d="${edge}V49H3Z"/>`),
  };
};
