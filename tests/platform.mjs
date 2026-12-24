import { runTests } from "@vscode/test-electron";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const root = mkdtempSync(join(tmpdir(), "Atlas fixture "));
try {
  const pkg = join(root, "packages", "demo");
  mkdirSync(pkg, { recursive: true });
  writeFileSync(
    join(pkg, "entry.ts"),
    "import(flag?'./a':'./b'); import(runtimeName)",
  );
  for (const n of ["a", "b"])
    writeFileSync(join(pkg, n + ".ts"), "export const value=1");
  for (let i = 0; i < 3500; i++)
    writeFileSync(
      join(root, "module" + i + ".ts"),
      "import './packages/demo/entry'",
    );
  await runTests({
    vscodeExecutablePath: process.env.ATLAS_CODE,
    extensionDevelopmentPath: resolve("extension"),
    extensionTestsPath: resolve("tests/platform.cjs"),
    launchArgs: [
      "--disable-extensions",
      "--disable-workspace-trust",
      "--disable-telemetry",
      "--skip-welcome",
      "--skip-release-notes",
      root,
    ],
  });
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
