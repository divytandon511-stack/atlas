import * as vscode from "vscode";
import { Worker } from "node:worker_threads";
import { relative, join } from "node:path";
import { realpath } from "node:fs/promises";
type Choice = { label: string; description: string; line: number };
async function run(context: vscode.ExtensionContext, impact: boolean) {
  const uri = vscode.window.activeTextEditor?.document.uri;
  const folder = uri && vscode.workspace.getWorkspaceFolder(uri);
  if (!folder || uri?.scheme !== "file")
    return vscode.window.showInformationMessage(
      "Open a local source file inside a workspace.",
    );
  const root = await realpath(folder.uri.fsPath);
  const paths = new Map<string, vscode.Uri>();
  const choices = await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: "Atlas · Reading saved source files",
    },
    async () => {
      const uris = await vscode.workspace.findFiles(
        new vscode.RelativePattern(
          folder,
          "**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}",
        ),
        "**/{.*,node_modules,dist,build,coverage,out,target,vendor}/**",
        2001,
      );
      if (uris.length > 2000)
        throw Error("Open a smaller workspace (2,000 files maximum).");
      let bytes = 0;
      const files: { path: string; text: string }[] = [];
      for (const u of uris) {
        const path = relative(folder.uri.fsPath, u.fsPath)
          .split("\\")
          .join("/");
        if (
          /(\.min\.js|\.d\.ts)$/.test(path) ||
          path.split("/").some((s) => s.startsWith("."))
        )
          continue;
        if ((await realpath(u.fsPath)) !== join(root, path)) continue;
        const stat = await vscode.workspace.fs.stat(u);
        if (stat.size > 1000000 || (bytes += stat.size) > 12000000)
          throw Error("Limit of 12 MB total or 1 MB per file exceeded.");
        paths.set(path, u);
        files.push({
          path,
          text: new TextDecoder().decode(await vscode.workspace.fs.readFile(u)),
        });
      }
      const selected = relative(folder.uri.fsPath, uri.fsPath)
        .split("\\")
        .join("/");
      if (!paths.has(selected))
        throw Error("The file is outside the supported source set.");
      return new Promise<Choice[]>((resolve, reject) => {
        const w = new Worker(context.asAbsolutePath("dist/analyzer.cjs"), {
          workerData: { files, selected, impact },
        });
        w.once("error", reject);
        w.once("message", resolve);
        w.once("exit", () => reject(Error("Worker stopped early")));
      });
    },
  );
  if (!choices.length)
    return vscode.window.showInformationMessage(
      "Atlas found no matching local dependencies.",
    );
  const result = await vscode.window.showQuickPick(choices, {
    title: impact ? "Affected files" : "Local dependencies",
  });
  if (result) {
    const dest = paths.get(result.label)!;
    const position = new vscode.Position(result.line - 1, 0);
    await vscode.window.showTextDocument(dest, {
      selection: new vscode.Range(position, position),
    });
  }
}
export function activate(context: vscode.ExtensionContext) {
  for (const name of ["impact", "imports"])
    context.subscriptions.push(
      vscode.commands.registerCommand("atlas." + name, () =>
        run(context, name === "impact").catch((e) =>
          vscode.window.showErrorMessage(String(e)),
        ),
      ),
    );
}
