import test from "node:test";
import assert from "node:assert/strict";
import { isExplicitlyEnabled } from "../lib/egress-flags.ts";

test("network egress is disabled when the setting is missing or empty", () => {
  assert.equal(isExplicitlyEnabled(undefined), false);
  assert.equal(isExplicitlyEnabled(""), false);
});

test("network egress requires the exact explicit true value", () => {
  assert.equal(isExplicitlyEnabled("false"), false);
  assert.equal(isExplicitlyEnabled("TRUE"), false);
  assert.equal(isExplicitlyEnabled(" true "), false);
  assert.equal(isExplicitlyEnabled("true"), true);
});
