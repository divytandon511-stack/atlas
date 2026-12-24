import { execFileSync } from "node:child_process";
import { analyze, supported, excluded } from "../core/analyze.ts";
const [folder = ".", ...refs] = process.argv.slice(2);
const git = (...args: string[]) =>
  execFileSync("git", ["-C", folder, ...args], {
    encoding: "utf8",
    maxBuffer: 16000000,
  });
const history = (refs.length ? refs : ["HEAD"]).slice(0, 20).map((ref) => {
  const sha = git(
    "rev-parse",
    "--verify",
    "--end-of-options",
    ref + "^{commit}",
  ).trim();
  const names = git("ls-tree", "-rz", "--name-only", sha)
    .split("\0")
    .filter((p) => supported.test(p) && !excluded.test(p));
  if (names.length > 2000) throw Error("Limit of 2000 source files exceeded");
  let size = 0;
  const files = names.map((path) => {
    const text = git("cat-file", "blob", sha + ":" + path);
    size += text.length;
    if (size > 12000000) throw Error("Source size limit exceeded");
    return { path, text };
  });
  const result = analyze(files);
  return {
    sha,
    files: result.files.map((f) => ({ path: f.path, lines: f.lines })),
    links: result.links.map((l) => [l.from, l.to]),
    cycles: result.cycles,
  };
});
console.log(JSON.stringify(history, null, 2));
