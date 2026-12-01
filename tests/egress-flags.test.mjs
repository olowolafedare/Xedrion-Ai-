import test from "node:test";
import assert from "node:assert/strict";
import { canSetPluginStatus, isExplicitlyEnabled } from "../lib/egress-flags.ts";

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


test("disabling a plugin remains allowed while network egress is disabled", () => {
  for (const flag of [undefined, "", "false"]) {
    assert.equal(canSetPluginStatus("disabled", flag), true);
  }
});

test("connecting a plugin requires explicit network egress opt-in", () => {
  for (const flag of [undefined, "", "false", "TRUE", " true "]) {
    assert.equal(canSetPluginStatus("connected", flag), false);
  }

  assert.equal(canSetPluginStatus("connected", "true"), true);
});

test("unsupported plugin statuses are rejected", () => {
  assert.equal(canSetPluginStatus("pending", "true"), false);
  assert.equal(canSetPluginStatus(null, "true"), false);
});
