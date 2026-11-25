import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { generateWithFailover } from "../lib/model-stream.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const messages = [{ role: "user", content: "What is 2 + 2?" }];

const primary = {
  provider: "groq",
  endpoint: "https://primary.test",
  apiKey: "test-key",
  model: "test-model",
};

const backup = {
  provider: "openrouter",
  endpoint: "https://backup.test",
  apiKey: "test-key",
  model: "test-model",
};

function sseResponse(events) {
  const body = events.join("\n\n") + "\n\n";

  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

function chunk(content) {
  return `data: ${JSON.stringify({
    choices: [{ delta: { content } }],
  })}`;
}

const done = "data: [DONE]";

test("accepts a successfully completed provider stream", async () => {
  globalThis.fetch = async () =>
    sseResponse([chunk("2 + 2 = 4"), done]);

  const result = await generateWithFailover(
    [primary],
    messages,
    100
  );

  assert.equal(result.ok, true);
  assert.equal(result.text, "2 + 2 = 4");
  assert.equal(result.provider, "groq");
});

test("rejects a provider stream that ends without completion", async () => {
  globalThis.fetch = async () =>
    sseResponse([chunk("Incomplete answer")]);

  const result = await generateWithFailover(
    [{ ...primary, provider: "self_hosted" }],
    messages,
    100
  );

  assert.equal(result.ok, false);
  assert.equal(result.failures[0].provider, "self_hosted");
});

test("discards partial text and falls back to the next provider", async () => {
  let calls = 0;

  globalThis.fetch = async () => {
    calls++;

    if (calls === 1) {
      return sseResponse([chunk("Partial answer")]);
    }

    return sseResponse([
      chunk("Complete backup answer"),
      done,
    ]);
  };

  const result = await generateWithFailover(
    [{ ...primary, provider: "gemini" }, backup],
    messages,
    100
  );

  assert.equal(result.ok, true);
  assert.equal(result.text, "Complete backup answer");
  assert.equal(result.provider, "openrouter");
  assert.equal(result.fallbackUsed, true);
  assert.equal(calls, 2);
});

test("does not emit partial text from a failed provider", async () => {
  let calls = 0;
  const emitted = [];

  globalThis.fetch = async () => {
    calls++;

    if (calls === 1) {
      let sent = false;

      const body = new ReadableStream({
        pull(controller) {
          if (!sent) {
            sent = true;
            controller.enqueue(
              new TextEncoder().encode(
                chunk("Partial answer") + "\n\n"
              )
            );
          } else {
            controller.error(new Error("Connection reset"));
          }
        },
      });

      return new Response(body, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }

    return sseResponse([
      chunk("Complete backup answer"),
      done,
    ]);
  };

  const result = await generateWithFailover(
    [primary, backup],
    messages,
    100,
    { onDelta: (text) => emitted.push(text) }
  );

  assert.equal(result.ok, true);
  assert.equal(result.text, "Complete backup answer");
  assert.equal(result.provider, "openrouter");
  assert.deepEqual(emitted, ["Complete backup answer"]);
  assert.equal(calls, 2);
});
