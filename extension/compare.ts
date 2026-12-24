import { execFileSync } from "node:child_process";
import { analyze, excluded, supported } from "../core/analyze.ts";
export function snapshot(root: string, sha: string, scope = "") {
  if (!/^[a-f0-9]{40,64}$/.test(sha)) throw Error("Invalid commit");
  const git = (args: string[], input?: string) =>
    execFileSync("git", ["-C", root, ...args], {
      input,
      maxBuffer: 210000000,
      timeout: 25000,
      stdio: ["pipe", "pipe", "pipe"],
    });
  const entries = git(["ls-tree", "-rlz", sha])
    .toString()
    .split("\0")
    .flatMap((row) => {
      const m = row.match(/^100\d+ blob ([0-9a-f]+)\s+(\d+)\t([\s\S]+)$/);
      return m &&
        (!scope || m[3].startsWith(scope + "/")) &&
        (supported.test(m[3]) ||
          /(^|\/)package\.json$|^tsconfig\.json$/.test(m[3])) &&
        !excluded.test(m[3])
        ? [{ sha: m[1], size: Number(m[2]), path: m[3] }]
        : [];
    });
  if (
    entries.length > 25000 ||
    entries.some((e) => e.size > 4e6) ||
    entries.reduce((n, e) => n + e.size, 0) > 192e6
  )
    throw Error("Commit exceeds Atlas source limits");
  const data = git(
    ["cat-file", "--batch"],
    entries.map((e) => e.sha + "\n").join(""),
  );
  let offset = 0;
  const r = analyze(
    entries.map((e) => {
      const start = data.indexOf(10, offset) + 1;
      if (
        !start ||
        data.toString("utf8", offset, start - 1) !== e.sha + " blob " + e.size
      )
        throw Error("Invalid blob");
      offset = start + e.size + 1;
      return {
        path: e.path,
        text: data.toString("utf8", start, start + e.size),
      };
    }),
  );
  return {
    files: entries.filter((e) => supported.test(e.path)),
    edges: [...new Set(r.links.map((l) => l.from + " → " + l.to))],
    cycles: r.cycles.length,
  };
}
export function compare(root: string, refs: string[], scope = "") {
  const [a, b] = refs.map((ref) => snapshot(root, ref, scope));
  function minus(x: string[], y: string[]) {
    const seen = new Set(y);
    return x.filter((s) => !seen.has(s));
  }
  const paths = (s: typeof a) => s.files.map((f) => f.path);
  const prev = new Map(a.files.map((f) => [f.path, f.sha]));
  return {
    added: minus(paths(b), paths(a)),
    removed: minus(paths(a), paths(b)),
    changed: b.files
      .filter((f) => prev.has(f.path) && prev.get(f.path) !== f.sha)
      .map((f) => f.path),
    newLinks: minus(b.edges, a.edges),
    lostLinks: minus(a.edges, b.edges),
    cycles: [a.cycles, b.cycles],
  };
}
