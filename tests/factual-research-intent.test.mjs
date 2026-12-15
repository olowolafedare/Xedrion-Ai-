import assert from "node:assert/strict";
import { test } from "node:test";

import { shouldAutoSearchForQuery } from "../lib/factual-research-intent.mjs";

test("ordinary factual questions trigger web retrieval", () => {
  assert.equal(shouldAutoSearchForQuery("What is the capital of France?"), true);
  assert.equal(shouldAutoSearchForQuery("Who is the current president of Nigeria?"), true);
  assert.equal(shouldAutoSearchForQuery("How does supervised fine-tuning work?"), true);
});

test("research explanations trigger web retrieval", () => {
  assert.equal(shouldAutoSearchForQuery("Explain supervised fine-tuning"), true);
  assert.equal(shouldAutoSearchForQuery("Compare RAG with fine-tuning"), true);
  assert.equal(shouldAutoSearchForQuery("Tell me about recent AI evaluation methods"), true);
});

test("creative requests and casual messages stay on the generation path", () => {
  assert.equal(shouldAutoSearchForQuery("Write a poem about AI"), false);
  assert.equal(shouldAutoSearchForQuery("Create a logo for my brand"), false);
  assert.equal(shouldAutoSearchForQuery("Can you create a poster?"), false);
  assert.equal(shouldAutoSearchForQuery("Hello"), false);
});
