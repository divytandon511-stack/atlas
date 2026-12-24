import { execFileSync } from "node:child_process";
import { readFileSync, lstatSync } from "node:fs";
import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import assert from "node:assert/strict";
import { excluded, supported } from "../core/analyze.ts";
import { metadata } from "../core/resolver.ts";
const [root, scope = ""] = process.argv.slice(2);
const git = (...args) =>
  execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    maxBuffer: 32000000,
  }).trim();
const candidates = git("ls-files", "-z")
  .split("\0")
  .filter(
    (p) =>
      p &&
      (!scope || p.startsWith(scope + "/")) &&
      (supported.test(p) || metadata.test(p)) &&
      !excluded.test(p) &&
      lstatSync(resolve(root, p)).isFile(),
  );
const paths = candidates.filter((p) => lstatSync(resolve(root, p)).size <= 4e6);
console.log("Oversized skipped", candidates.length - paths.length);
const bytes = paths.reduce((n, p) => n + lstatSync(resolve(root, p)).size, 0);
console.log(root, git("rev-parse", "HEAD"), scope || ".", paths.length, bytes);
assert(
  paths.length <= 25000 && bytes <= 300e6,
  "Choose a source folder as second argument",
);
const files = paths.map((path) => ({
  path,
  text: readFileSync(resolve(root, path), "utf8"),
}));
const start = performance.now();
const w = new Worker(
  new URL("../extension/dist/analyzer.cjs", import.meta.url),
  { workerData: { mode: "index", files, scope } },
);
const [r] = await once(w, "message");
const ms = Math.round(performance.now() - start);
const source = new Map(files.map((f) => [f.path, f.text.split("\n")]));
for (const l of r.links) {
  assert(source.has(l.from) && source.has(l.to));
  assert(source.get(l.from)[l.line - 1] !== undefined);
  assert(r.back.get(l.to).has(l.from) && r.forward.get(l.from).has(l.to));
}
for (const f of r.files)
  for (const call of f.calls)
    assert(source.get(call.target)?.[call.definition - 1] !== undefined);
const missed = r.files.flatMap((f) => f.missed);
console.log(
  JSON.stringify({
    ms,
    files: r.files.length,
    links: r.links.length,
    packages: r.links.filter((l) => !l.spec.startsWith(".")).length,
    calls: r.files.reduce((s, f) => s + f.calls.length, 0),
    cycles: r.cycles.length,
    missed: missed.length,
    outside: r.files.reduce((n, f) => n + f.outside.length, 0),
  }),
);
console.log(
  "samples",
  missed.slice(0, 4),
  r.links.find((l) => !l.spec.startsWith(".")) ??
    r.links.find((l) => l.to === "index.js"),
);
// Independent source-level checks pinned to the revisions in docs/VALIDATION.md.
const fixtures = {
  "43fca52d28a422c8be48fd489cbd4f2d6152bab6": [
    "examples/auth/index.js",
    "../..",
    "index.js",
  ],
  cb2be66e95121a26a3ed27eda0810cd397b95ac5: [
    "packages/runtime-core/src/index.ts",
    "@vue/reactivity",
    "packages/reactivity/src/index.ts",
  ],
  "40991b1632e48d50b43c0016fdf4253bd78bc62e": [
    "packages/react-query/src/index.ts",
    "@tanstack/query-core",
    "packages/query-core/src/index.ts",
  ],
  "251e150aa728557026b253cdf0e55c88e3da268c": [
    "src/vs/editor/editor.main.ts",
    "./editor.all.js",
    "src/vs/editor/editor.all.ts",
  ],
};
const example =
  fixtures[git("rev-parse", "HEAD")] ??
  fixtures["251e150aa728557026b253cdf0e55c88e3da268c"];
if (example && source.has(example[0])) {
  const [from, spec, to] = example;
  const link = r.links.find(
    (l) => l.from === from && l.to === to && l.spec === spec,
  );
  assert(link, JSON.stringify(example));
  assert(source.get(from)[link.line - 1].includes(spec));
  console.log("Verified reference", from, link.line, to);
}
