import assert from "node:assert/strict";
import test from "node:test";
import { discardResponseBody, readLimitedText } from "../lib/crawler-response.mjs";

test("readLimitedText preserves UTF-8 characters split across chunks", async () => {
  const encoded = new TextEncoder().encode("Crawl café");
  const split = encoded.indexOf(0xc3) + 1;
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(encoded.slice(0, split));
      controller.enqueue(encoded.slice(split));
      controller.close();
    },
  }));

  assert.equal(await readLimitedText(response, encoded.byteLength), "Crawl café");
});

test("readLimitedText rejects oversized chunked responses and cancels the stream", async () => {
  let cancelled = false;
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(16));
    },
    cancel() {
      cancelled = true;
    },
  }));

  await assert.rejects(readLimitedText(response, 8), /response is too large/i);
  assert.equal(cancelled, true);
});

test("discardResponseBody cancels a response that will not be read", async () => {
  let cancelled = false;
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array([1]));
    },
    cancel() {
      cancelled = true;
    },
  }));

  await discardResponseBody(response);
  assert.equal(cancelled, true);
});
