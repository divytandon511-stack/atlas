import ts from "typescript";
export function resolvePath(from: string, spec: string, files: Set<string>) {
  if (!/^[.]{1,2}(?:\/|$)/.test(spec)) return;
  const parts = from.split("/").slice(0, -1);
  for (const p of spec.split("/")) {
    if (p === "..") {
      if (!parts.length) return;
      parts.pop();
    } else if (p && p !== ".") parts.push(p);
  }
  const base = parts.join("/");
  if (files.has(base)) return base;
  if (!base) return resolvePath("root", "./index", files);
  for (const prefix of [base.replace(/\.([mc]?)jsx?$/, ""), base + "/index"]) {
    for (const ext of [
      ".ts",
      ".tsx",
      ".js",
      ".jsx",
      ".mts",
      ".cts",
      ".mjs",
      ".cjs",
      ".d.ts",
    ]) {
      if (files.has(prefix + ext)) return prefix + ext;
    }
  }
}
export const metadata = /(^|\/)package\.json$|^tsconfig\.json$/;
export function createResolver(
  input: { path: string; text: string }[],
  names: Set<string>,
) {
  const dirs = new Map<string, string | null>();
  const packages = new Map<string, string | null>();
  const aliases: {
    prefix: string;
    suffix: string;
    wild: boolean;
    targets: string[];
  }[] = [];
  for (const { path, text } of input) {
    if (!metadata.test(path)) continue;
    if (path === "tsconfig.json") {
      const opts = ts.parseConfigFileTextToJson(path, text).config
        ?.compilerOptions;
      const base = typeof opts?.baseUrl === "string" ? opts.baseUrl : ".";
      if (!opts?.paths || typeof opts.paths !== "object") continue;
      for (const [key, values] of Object.entries(opts.paths)) {
        if (!Array.isArray(values)) continue;
        const [prefix, suffix = ""] = key.split("*");
        aliases.push({
          prefix,
          suffix,
          wild: key.includes("*"),
          targets: values
            .filter((t) => typeof t === "string")
            .map((t) => base + "/" + t),
        });
      }
    } else {
      try {
        if (/(^|\/)(__fixtures__|fixtures|__mocks__)(\/|$)/i.test(path))
          continue;
        const { name, exports } = JSON.parse(text);
        if (typeof name !== "string" || !name) continue;
        const dir = path.slice(0, -12);
        dirs.set(name, dirs.has(name) || exports != null ? null : dir);
        const entry =
          resolvePath("root", "./" + dir + "src/index", names) ??
          resolvePath("root", "./" + dir + "index", names);
        if (entry) packages.set(name, packages.has(name) ? null : entry);
      } catch {
        continue;
      }
    }
  }
  aliases.sort(
    (a, b) =>
      Number(a.wild) - Number(b.wild) || b.prefix.length - a.prefix.length,
  );
  return (from: string, raw: string) => {
    const spec = raw.split("?")[0];
    if (spec.startsWith(".")) return resolvePath(from, spec, names);
    for (const { prefix, suffix, wild, targets } of aliases) {
      if (
        wild
          ? !spec.startsWith(prefix) || !spec.endsWith(suffix)
          : prefix !== spec
      )
        continue;
      for (const target of targets) {
        const resolved = resolvePath(
          "root",
          "./" +
            target.replace("*", () =>
              spec.slice(prefix.length, spec.length - suffix.length),
            ),
          names,
        );
        if (resolved) return resolved;
      }
    }
    if (packages.has(spec)) return packages.get(spec) ?? undefined;
    const parts = spec.split("/");
    const name = parts.splice(0, spec.startsWith("@") ? 2 : 1).join("/");
    const dir = dirs.get(name);
    if (
      dir != null &&
      parts.length &&
      parts.every((part) => part && part !== "." && part !== "..")
    ) {
      const sub = parts.join("/");
      return (
        resolvePath("root", "./" + dir + sub, names) ??
        resolvePath("root", "./" + dir + "src/" + sub, names)
      );
    }
  };
}
export function compiler(
  sources: Map<string, ts.SourceFile>,
  resolve: ReturnType<typeof createResolver>,
) {
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.Latest,
    allowJs: true,
    jsx: ts.JsxEmit.Preserve,
    noLib: true,
    types: [],
    module: ts.ModuleKind.ESNext,
    allowImportingTsExtensions: true,
  };
  const host: ts.CompilerHost = {
    getSourceFile: (name) => sources.get(name),
    fileExists: (name) => sources.has(name),
    readFile: (name) => sources.get(name)?.text,
    getDefaultLibFileName: () => "",
    writeFile: () => {},
    getCurrentDirectory: () => "",
    getDirectories: () => [],
    getCanonicalFileName: (s) => s,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    resolveModuleNames: (specs, from) =>
      specs.map((spec) => {
        const path = resolve(from, spec);
        return path ? { resolvedFileName: path } : undefined;
      }),
  };
  return ts.createProgram([...sources.keys()], options, host).getTypeChecker();
}
