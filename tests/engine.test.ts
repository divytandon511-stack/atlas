import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../core/analyze.ts";
const fixture = (files: Record<string, string>) =>
  analyze(Object.entries(files).map(([path, text]) => ({ path, text })));
test("resolves named, aliased calls with evidence", () => {
  const r = fixture({
    "src/a.ts": "import {foo as run} from './b.js'\nrun()",
    "src/b.ts": "export function foo(){}",
  });
  assert.equal(r.links[0].line, 1);
  assert.deepEqual(r.files[0].calls, [
    { name: "run", line: 2, target: "src/b.ts", definition: 1 },
  ]);
});
test("barrels and cyclic dependencies", () => {
  const r = fixture({
    "a.ts": "export * from './b'",
    "b/index.ts": "import '../a'",
  });
  assert.equal(r.cycles[0].length, 2);
});
test("distinguishes external packages, dynamic code and missing imports", () => {
  const f = fixture({
    "a.js":
      "import('http');require('./lost'); import(choice); // require('./x')",
  }).files[0];
  assert.deepEqual(f.missed, ["./lost"]);
  assert.equal(f.dynamic, 1);
  assert.deepEqual(f.external, ["http"]);
});
test("Express routes and Prisma models", () => {
  const r = fixture({
    "app.ts": "router.post('/jobs', auth, create)",
    "schema.prisma":
      "model User {\nid Int @id\njobs Job[]\n}\nmodel Job {\nid Int @id\n}",
  });
  assert.deepEqual(r.files[0].routes[0].handlers, ["auth", "create"]);
  assert.equal(r.schema[0].fields[1].relation, true);
});
test("worker URLs link to code while styles remain assets", () => {
  const r = fixture({
    "main.ts":
      "import './main.css'; new Worker(new URL('./job.ts',import.meta.url))",
    "job.ts": "export {}",
  });
  assert.deepEqual(r.files[0].assets, ["./main.css"]);
  assert.equal(r.files[0].missed.length, 0);
  assert.equal(r.links[0].to, "job.ts");
});
test("follows a handler into a recursive service and stops", () => {
  const r = fixture({
    "main.ts": "import {save} from './service'; app.post('/foo',()=>save())",
    "service.ts": "export function save(){save()}",
  });
  const path = r.files[0].routes[0].journeys[0];
  assert.deepEqual(
    path.map((p) => p.target),
    ["main.ts", "service.ts", "service.ts"],
  );
});
test("Prisma source lines survive comments and blank lines", () => {
  const r = fixture({
    "schema.prisma":
      "// schema\nmodel One {\n id Int @id\n}\n\nmodel Two {\n id Int @id\n}",
  });
  assert.deepEqual(
    r.schema.map((m) => m.line),
    [2, 6],
  );
});
test("finite dynamic expressions provide source evidence without evaluation", () => {
  const r = fixture({
    "main.ts":
      "const page = flag ? 'a':'b';\nimport(`./${page}`);\nrequire('./'+'c');\nimport(load());\nimport(flag?'./a':unknownPath)",
    "a.ts": "",
    "b.ts": "",
    "c.ts": "",
  });
  assert.deepEqual(
    r.links.map((l) => [l.to, l.line, l.inferred]),
    [
      ["a.ts", 2, true],
      ["b.ts", 2, true],
      ["c.ts", 3, true],
    ],
  );
  assert.deepEqual(r.files[0].unknownLines, [4, 5]);
});
test("mutable values, oversized combinations and recursive bindings are unknown", () => {
  const r = fixture({
    "a.ts":
      "let p='./x';import(p);const a=a;import(a);import(" +
      Array(5).fill("(x?'0':'1')").join("+") +
      ")",
  });
  assert.equal(r.files[0].dynamic, 3);
});
test("large workspace switches to overview without losing cross-package references", () => {
  const r = analyze(
    Array.from({ length: 3800 }, (_, i) => ({
      path: "pkg/" + i + ".ts",
      text: "import './" + ((i + 1) % 3800) + "'",
    })),
  );
  assert.equal(r.overview, true);
  assert.equal(r.cycles[0].length, 3800);
});
test("package subpaths ignore mock manifests and respect export boundaries", () => {
  const r = fixture({
    "app.ts":
      "import '@team/ui/button'; import 'fake'; import 'locked/internal';",
    "packages/ui/package.json": '{"name":"@team/ui"}',
    "packages/ui/src/button.ts": "",
    "tests/fixtures/fake/package.json": '{"name":"fake"}',
    "tests/fixtures/fake/index.ts": "",
    "packages/locked/package.json": '{"name":"locked","exports":"./index.js"}',
    "packages/locked/internal.ts": "",
  });
  assert.deepEqual(
    r.links.map((l) => l.to),
    ["packages/ui/src/button.ts"],
  );
});
