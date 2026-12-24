import { analyze } from "../core/analyze.ts";
import { distances } from "../core/graph.ts";
import assert from "node:assert/strict";
for (const count of [100, 500, 1000, 2000]) {
  const input = Array.from({ length: count }, (_, i) => ({
    path: "m" + i + ".ts",
    text:
      i === 0
        ? "export function run(){return 1}"
        : "import {run as prev} from './m" +
          (i - 1) +
          "'; export function run(){return prev()}",
  }));
  const start = performance.now();
  const r = analyze(input);
  const time = performance.now() - start;
  assert.equal(r.links.length, count - 1);
  assert.equal(r.files.flatMap((f) => f.calls).length, count - 1);
  assert.equal(distances("m0.ts", r.back).size, count);
  console.log(
    JSON.stringify({ count, ms: Math.round(time), links: r.links.length }),
  );
}
