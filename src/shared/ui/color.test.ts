import { expect, test } from "bun:test";
import { deepen, onColor } from "./color";

test("deepen darkens and keeps the hue", () => {
  expect([deepen("#000000"), deepen("#ffffff")]).toEqual(["#000000", "#b1b1b1"]);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(deepen("#7aa2f7").slice(i, i + 2), 16));
  expect(r < g && g < b && b < 0xf7).toBe(true);
});

test("onColor picks what reads better", () => {
  expect([onColor("#7aa2f7"), onColor(deepen("#7aa2f7"))]).toEqual(["#111014", "#ffffff"]);
});
