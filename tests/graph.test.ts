import { test } from "node:test";
import assert from "node:assert/strict";
import { adjacency, cycles, distances } from "../core/graph.ts";
import { analyze } from "../core/analyze.ts";
const paths = ["a", "b", "c", "d", "e"];
const edges = ["ab", "ac", "bd", "cd", "dc", "ee"].map(([from, to]) => ({
  from,
  to,
  line: 1,
  spec: to,
}));
test("reverse impact counts files once at shortest distance", () => {
  assert.deepEqual(
    [...distances("d", adjacency(paths, edges, true))],
    [
      ["d", 0],
      ["b", 1],
      ["c", 1],
      ["a", 2],
    ],
  );
});
test("cycle groups include isolated self loops", () => {
  assert.deepEqual(
    cycles(adjacency(paths, edges)).map((g) => g.sort()),
    [["c", "d"], ["e"]],
  );
});
test("Vite query suffixes and exact filenames", () => {
  const r = analyze([
    { path: "src/main.ts", text: "import W from './worker?worker&inline'" },
    { path: "src/worker.ts", text: "export default 1" },
  ]);
  assert.equal(r.links[0].to, "src/worker.ts");
});
test("root imports resolve to the top-level index", () => {
  const r = analyze([
    {
      path: "test/x/app.js",
      text: "require('../..');require('../../');require('../../../')",
    },
    { path: "index.js", text: "module.exports={}" },
  ]);
  assert.deepEqual(
    r.links.map((e) => e.to),
    ["index.js", "index.js"],
  );
  assert.deepEqual(r.files[0].missed, ["../../../"]);
});
test("local packages and tsconfig wildcard paths support cross-file calls", () => {
  const r = analyze([
    {
      path: "tsconfig.json",
      text: '{"compilerOptions":{"paths":{"@demo/*":["./packages/*/src"]}}}',
    },
    { path: "packages/a/package.json", text: '{"name":"pkg-a"}' },
    { path: "packages/a/src/index.ts", text: "export function run(){}" },
    {
      path: "app.ts",
      text: "import {run} from '@demo/a'; import 'pkg-a'; run()",
    },
  ]);
  assert.equal(r.links.length, 2);
  assert.equal(r.files[1].calls[0].target, "packages/a/src/index.ts");
});
test("scoped imports distinguish out-of-folder edges and missing source", () => {
  const r = analyze(
    [
      {
        path: "src/app/start.ts",
        text: "import '../other';import './lost';import './App.svelte'",
      },
    ],
    "src/app",
  );
  assert.deepEqual(r.files[0].outside, ["../other"]);
  assert.deepEqual(r.files[0].missed, ["./lost"]);
  assert.deepEqual(r.files[0].assets, ["./App.svelte"]);
});
test("multiline references land on the module specifier", () => {
  const r = analyze([
    { path: "a.ts", text: "export {\n run\n} from './b'\nrequire(\n './b'\n)" },
    { path: "b.ts", text: "export function run(){}" },
  ]);
  assert.deepEqual(
    r.links.map((l) => l.line),
    [3, 5],
  );
});
test("deep dependency chains do not exhaust the stack", () => {
  const g = new Map(
    Array.from({ length: 25000 }, (_, i) => [
      String(i),
      new Set([String((i + 1) % 25000)]),
    ]),
  );
  assert.equal(cycles(g)[0].length, 25000);
});
