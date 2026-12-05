import test from "node:test";
import assert from "node:assert/strict";
import {
  isPrivateAddress,
  PluginRequestBodyError,
  readLimitedRequestJson,
  readLimitedResponseText,
  validatePluginServerUrl,
} from "../lib/plugin-network.mjs";

test("blocks private and special-use IPv4 ranges", () => {
  const blocked = [
    "0.0.0.1",
    "10.0.0.1",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.1.1",
    "172.16.0.1",
    "192.0.0.1",
    "192.0.0.3",
    "192.0.0.8",
    "192.0.0.255",
    "192.0.2.1",
    "192.88.99.1",
    "192.168.1.1",
    "198.18.0.1",
    "198.51.100.1",
    "203.0.113.1",
    "224.0.0.1",
    "240.0.0.1",
  ];

  for (const address of blocked) {
    assert.equal(isPrivateAddress(address), true, address);
  }
});

test("allows public IPv4 addresses and globally reachable protocol anycasts", () => {
  const allowed = [
    "1.1.1.1",
    "8.8.8.8",
    "93.184.216.34",
    "192.0.0.9",
    "192.0.0.10",
  ];

  for (const address of allowed) {
    assert.equal(isPrivateAddress(address), false, address);
  }
});

test("blocks non-global and special-use IPv6 ranges", () => {
  const blocked = [
    "::",
    "::1",
    "::192.168.1.1",
    "1::1",
    "100::1",
    "4000::1",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "ff02::1",
    "2001:0::1",
    "2001:2::1",
    "2001:3::1",
    "2001:10::1",
    "2001:20::1",
    "2001:30::1",
    "2001:db8::1",
    "2002:808:808::1",
    "64:ff9b:1::1",
    "::ffff:192.168.1.1",
    "::ffff:127.0.0.1",
    "64:ff9b::c0a8:101",
  ];

  for (const address of blocked) {
    assert.equal(isPrivateAddress(address), true, address);
  }
});

test("allows public IPv6 and NAT64 addresses with public IPv4 destinations", () => {
  const allowed = [
    "2001:4860:4860::8888",
    "2606:4700:4700::1111",
    "::ffff:8.8.8.8",
    "64:ff9b::808:808",
  ];

  for (const address of allowed) {
    assert.equal(isPrivateAddress(address), false, address);
  }
});

test("accepts only standard-port HTTPS hostnames", () => {
  assert.equal(
    validatePluginServerUrl("https://mcp.example.com").hostname,
    "mcp.example.com",
  );

  const blocked = [
    "http://mcp.example.com",
    "https://127.0.0.1",
    "https://[::1]",
    "https://user:pass@mcp.example.com",
    "https://mcp.example.com:8443",
    "https://service.internal",
    "not a URL",
  ];

  for (const value of blocked) {
    assert.throws(() => validatePluginServerUrl(value), value);
  }
});

test("reads MCP responses within the byte limit", async () => {
  assert.equal(await readLimitedResponseText(new Response("small"), 5), "small");
});

test("rejects MCP responses with an oversized content-length header", async () => {
  const response = new Response("payload", {
    headers: { "content-length": "7" },
  });

  await assert.rejects(
    readLimitedResponseText(response, 6),
    /response exceeds the allowed size/i,
  );
});

test("cancels chunked MCP responses when they exceed the byte limit", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) {
      controller.enqueue(new TextEncoder().encode("123456"));
    },
    cancel() {
      cancelled = true;
    },
  });

  await assert.rejects(
    readLimitedResponseText(new Response(stream), 5),
    /response exceeds the allowed size/i,
  );
  assert.equal(cancelled, true);
});


test("parses JSON requests within the byte limit", async () => {
  const request = new Request("https://example.test/api/plugins", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ serverUrl: "https://mcp.example.com" }),
  });

  assert.deepEqual(await readLimitedRequestJson(request, 128), {
    serverUrl: "https://mcp.example.com",
  });
});

test("rejects oversized requests from Content-Length before parsing", async () => {
  const request = new Request("https://example.test/api/plugins", {
    method: "POST",
    headers: { "content-type": "application/json", "content-length": "129" },
    body: JSON.stringify({ value: "x".repeat(120) }),
  });

  await assert.rejects(
    readLimitedRequestJson(request, 128),
    (error) => error instanceof PluginRequestBodyError && error.status === 413,
  );
});

test("cancels chunked request bodies that exceed the byte limit", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) {
      controller.enqueue(new TextEncoder().encode("123456"));
    },
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request("https://example.test/api/plugins", {
    method: "POST",
    body: stream,
    duplex: "half",
  });

  await assert.rejects(
    readLimitedRequestJson(request, 5),
    (error) => error instanceof PluginRequestBodyError && error.status === 413,
  );
  assert.equal(cancelled, true);
});

test("returns a client error for malformed or non-UTF-8 JSON bodies", async () => {
  const malformed = new Request("https://example.test/api/plugins", {
    method: "POST",
    body: "{",
  });
  await assert.rejects(
    readLimitedRequestJson(malformed, 32),
    (error) => error instanceof PluginRequestBodyError && error.status === 400,
  );

  const invalidUtf8 = new Request("https://example.test/api/plugins", {
    method: "POST",
    body: new Uint8Array([0xff, 0xfe]),
    duplex: "half",
  });
  await assert.rejects(
    readLimitedRequestJson(invalidUtf8, 32),
    (error) => error instanceof PluginRequestBodyError && error.status === 400,
  );
});
