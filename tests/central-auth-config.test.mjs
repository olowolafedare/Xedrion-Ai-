import test from "node:test";
import assert from "node:assert/strict";
import { getCentralAuthCompanyApiKey } from "../lib/auth/central-auth-config.mjs";

test("uses the documented Xedruo company API key", () => {
  assert.equal(
    getCentralAuthCompanyApiKey({ XEDRUO_CENTRAL_AUTH_API_KEY: "company-key" }),
    "company-key",
  );
});

test("supports the legacy Xedrion company API key name", () => {
  assert.equal(
    getCentralAuthCompanyApiKey({ XEDRION_CENTRAL_AUTH_API_KEY: "legacy-key" }),
    "legacy-key",
  );
});

test("prefers the documented key when both names are configured", () => {
  assert.equal(
    getCentralAuthCompanyApiKey({
      XEDRUO_CENTRAL_AUTH_API_KEY: "company-key",
      XEDRION_CENTRAL_AUTH_API_KEY: "legacy-key",
    }),
    "company-key",
  );
});

test("treats blank company API keys as unconfigured", () => {
  assert.equal(
    getCentralAuthCompanyApiKey({
      XEDRUO_CENTRAL_AUTH_API_KEY: "  ",
      XEDRION_CENTRAL_AUTH_API_KEY: "",
    }),
    null,
  );
});
