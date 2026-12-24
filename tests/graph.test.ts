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
