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
async function job(workerData) {
  const worker = new Worker(
    new URL("../extension/dist/analyzer.cjs", import.meta.url),
    { workerData },
  );
  const [result] = await once(worker, "message");
  return result;
}
const result = await job({ mode: "index", files });
assert.deepEqual([...result.back.get("c.ts")], ["b.ts"]);
assert.equal(result.links.length, 2);
const { execFileSync } = await import("node:child_process");
const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
const { join } = await import("node:path");
const { tmpdir } = await import("node:os");
const root = mkdtempSync(join(tmpdir(), "atlas-git-"));
try {
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        "user.name=Atlas",
        "-c",
        "user.email=test@atlas.invalid",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { encoding: "utf8" },
    ).trim();
  git("init", "-q");
  writeFileSync(join(root, "a.ts"), "export const answer=42");
  git("add", "a.ts");
  git("commit", "-qm", "base");
  const before = git("rev-parse", "HEAD");
  writeFileSync(join(root, "b.ts"), "import './a'");
  git("add", "b.ts");
  git("commit", "-qm", "import");
  const after = git("rev-parse", "HEAD");
  const diff = await job({ mode: "compare", refs: [before, after], root });
  assert.deepEqual(diff.added, ["b.ts"]);
  assert.deepEqual(diff.newLinks, ["b.ts → a.ts"]);
  assert.equal(git("rev-parse", "HEAD"), after);
  console.log("Index and Git workers passed");
} finally {
  rmSync(root, { recursive: true, force: true });
}
