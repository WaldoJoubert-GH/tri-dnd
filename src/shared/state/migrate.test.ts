import { expect, test } from "bun:test";
import { defaults, migrate } from "./migrate";

test("an empty state gets the defaults", () => {
  expect(migrate({})).toEqual(defaults());
});

test("saved fields are kept; unknown or malformed ones are dropped", () => {
  expect(migrate({ lastVersion: "0.1.0", gone: 1 })).toEqual({ lastVersion: "0.1.0" });
  expect(migrate({ lastVersion: 3, theme: "pink" })).toEqual({});
  expect(migrate({ theme: "dark" })).toEqual({ theme: "dark" });
  expect(migrate({ dice: { roll: "land", sound: false, size: 9000 } })).toEqual({ dice: { roll: "land", sound: false } });
  const assistant = { provider: "anthropic", model: "claude-opus-5-6", auto: true };
  expect(migrate({ assistant: { ...assistant, apiKey: "never here" } })).toEqual({ assistant });
  expect(migrate({ assistant: { provider: "anthropic" } })).toEqual({});
});
