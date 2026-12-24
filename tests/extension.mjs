import { Worker } from "node:worker_threads";
import assert from "node:assert/strict";
import { once } from "node:events";
const files = [
  { path: "a.ts", text: "\nimport './b'" },
  { path: "b.ts", text: "import './c'" },
  { path: "c.ts", text: "export {}" },
];
for (const impact of [true, false]) {
  const worker = new Worker(
    new URL("../extension/dist/analyzer.cjs", import.meta.url),
    { workerData: { files, selected: impact ? "c.ts" : "a.ts", impact } },
  );
  const [items] = await once(worker, "message");
  assert.deepEqual(
    items.map((i) => i.label),
    ["b.ts", impact ? "a.ts" : "c.ts"],
  );
  assert.equal(items[1].description, "2 hops");
}
console.log("VS Code analysis worker passed both directions");
