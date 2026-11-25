import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import Module from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const sourcePath = resolve("lib/request-body.ts");
const source = await readFile(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loaded = new Module(sourcePath, module);
loaded.filename = sourcePath;
loaded.paths = Module._nodeModulePaths(dirname(sourcePath));
loaded._compile(compiled, sourcePath);
const { readLimitedJson, RequestBodyError } = loaded.exports;

function chunkedRequest(chunks) {
  return new Request("https://xedrion.test/api/profile", {
    method: "POST",
    body: new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    }),
    duplex: "half",
  });
}

test("readLimitedJson parses valid JSON from a streamed request", async () => {
  const request = chunkedRequest(['{"displayName":', '"Big G"}']);
  assert.deepEqual(await readLimitedJson(request, 1024), { displayName: "Big G" });
});

test("readLimitedJson rejects oversized streamed bodies without Content-Length", async () => {
  const request = chunkedRequest(['{"bio":"', "x".repeat(128), '"}']);
  await assert.rejects(
    readLimitedJson(request, 32),
    (error) => error instanceof RequestBodyError && error.status === 413,
  );
});

test("readLimitedJson rejects malformed JSON with HTTP 400 semantics", async () => {
  const request = chunkedRequest(["{invalid"]);
  await assert.rejects(
    readLimitedJson(request, 1024),
    (error) => error instanceof RequestBodyError && error.status === 400,
  );
});

test("readLimitedJson rejects a declared oversized body before reading", async () => {
  const request = new Request("https://xedrion.test/api/profile", {
    method: "POST",
    headers: { "content-length": "2048" },
    body: "{}",
  });
  await assert.rejects(
    readLimitedJson(request, 128),
    (error) => error instanceof RequestBodyError && error.status === 413,
  );
});
