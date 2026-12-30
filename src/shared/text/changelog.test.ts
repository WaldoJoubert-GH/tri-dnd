import { expect, test } from "bun:test";
import { version } from "../../../package.json";
import { releaseSections } from "./changelog";

test("splits releases and drops the intro", () => {
  expect(releaseSections("# Changelog\n\nIntro\n\n## 0.2.0\n\n- b\n\n## 0.1.0\n\n- a\n")).toEqual(["## 0.2.0\n\n- b\n", "## 0.1.0\n\n- a\n"]);
});

test("handles Windows line endings and a file with no releases", () => {
  expect(releaseSections("# Changelog\r\n\r\n## 0.1.0\r\n- a")).toEqual(["## 0.1.0\n- a"]);
  expect(releaseSections("# Changelog\n")).toEqual([]);
});

test("the current version has a section, which the release needs", async () => {
  const sections = releaseSections(await Bun.file("CHANGELOG.md").text());
  expect(sections.some((s) => s.split(/\s+/)[1] === version)).toBe(true);
});
