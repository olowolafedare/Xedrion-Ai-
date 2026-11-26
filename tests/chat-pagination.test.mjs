import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { readFile } from "node:fs/promises";
import Module from "node:module";
import test from "node:test";
import ts from "typescript";

const sourcePath = resolve("lib/chat-pagination.ts");
const source = await readFile(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loaded = new Module(sourcePath);
loaded.filename = sourcePath;
loaded.paths = Module._nodeModulePaths(dirname(sourcePath));
loaded._compile(compiled, sourcePath);
const { appendUniqueChats } = loaded.exports;

test("appendUniqueChats preserves existing order and appends new records", () => {
  const current = [{ id: "chat-1" }, { id: "chat-2" }];
  const incoming = [{ id: "chat-3" }, { id: "chat-4" }];

  assert.deepEqual(appendUniqueChats(current, incoming), [
    { id: "chat-1" },
    { id: "chat-2" },
    { id: "chat-3" },
    { id: "chat-4" },
  ]);
});

test("appendUniqueChats skips records already loaded and duplicate incoming IDs", () => {
  const current = [{ id: "chat-1" }, { id: "chat-2" }];
  const incoming = [
    { id: "chat-2" },
    { id: "chat-3" },
    { id: "chat-3" },
    { id: "chat-4" },
  ];

  assert.deepEqual(appendUniqueChats(current, incoming), [
    { id: "chat-1" },
    { id: "chat-2" },
    { id: "chat-3" },
    { id: "chat-4" },
  ]);
});
