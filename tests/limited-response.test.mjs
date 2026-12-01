import test from "node:test";
import assert from "node:assert/strict";
import { readLimitedResponseText } from "../lib/limited-response.mjs";

test("reads response text within the configured byte limit", async () => {
  assert.equal(await readLimitedResponseText(new Response("small"), 5), "small");
});

test("rejects a response whose Content-Length exceeds the byte limit", async () => {
  const response = new Response("payload", {
    headers: { "content-length": "7" },
  });

  await assert.rejects(
    readLimitedResponseText(response, 6),
    /response exceeds the allowed size/i,
  );
});

test("cancels chunked responses when the streamed body exceeds the byte limit", async () => {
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

test("rejects invalid response-size limits", async () => {
  await assert.rejects(
    readLimitedResponseText(new Response("small"), 0),
    RangeError,
  );
});
