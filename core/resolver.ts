import ts from "typescript";
export function resolvePath(from: string, spec: string, files: Set<string>) {
  if (!spec.startsWith(".")) return;
  const parts = from.split("/").slice(0, -1);
  for (const p of spec.split("/")) {
    if (p === "..") {
      if (!parts.length) return;
      parts.pop();
    } else if (p && p !== ".") parts.push(p);
  }
  const base = parts.join("/");
  if (files.has(base)) return base;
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
export function compiler(
  sources: Map<string, ts.SourceFile>,
  names: Set<string>,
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
        const path = resolvePath(from, spec, names);
        return path ? { resolvedFileName: path } : undefined;
      }),
  };
  return ts.createProgram([...sources.keys()], options, host).getTypeChecker();
}
