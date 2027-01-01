import { expect, test } from "bun:test";
import { hasBackground, plain, readLook } from "./look";

test("a sheet from before looks gets the plain one", () => {
  expect(readLook(undefined)).toEqual(plain());
  expect(hasBackground(plain())).toBe(false);
});

test("a look reads back as it was saved", () => {
  const look = { ...plain(), bg: "file", file: "18a-0.webp", fileName: "cave.webp", dim: 30, fx: { kind: "halftone", strength: 75, tone: "accent" }, blur: false, play: "always" } as const;
  expect(readLook(JSON.parse(JSON.stringify(look)))).toEqual(look);
});

test("impossible values are put right", () => {
  const l = readLook({ bg: "constructor", dim: 400, clear: "lots", corners: "wavy", fx: { kind: "x", strength: -4 }, play: "never" });
  expect([l.bg, l.dim, l.clear, l.corners, l.fx, l.play]).toEqual(["none", 85, 30, "soft", { kind: "dither", strength: 0 }, undefined]);
  expect(readLook({ bg: "file" }).bg).toBe("none");
});
