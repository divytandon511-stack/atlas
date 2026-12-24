const v = require("vscode"),
  assert = require("node:assert/strict");
exports.run = async () => {
  const ext = v.extensions.getExtension("DivyTandon18.atlas-local-map");
  await ext.activate();
  const cmd = (name, ...args) =>
    v.commands.executeCommand("atlas." + name, ...args);
  const base = v.workspace.workspaceFolders[0].uri;
  const pkg = v.Uri.joinPath(base, "packages", "demo");
  const status = await cmd("refresh");
  console.log(process.platform, status);
  assert.match(status, /3503 files · 3502 imports · Overview/);
  const scoped = await cmd("scope", pkg);
  console.log(scoped);
  assert.match(scoped, /packages\/demo · 3 files · 2 imports$/);
  const uri = v.Uri.joinPath(pkg, "a.ts");
  await v.window.showTextDocument(await v.workspace.openTextDocument(uri));
  const lenses = await v.commands.executeCommand(
    "vscode.executeCodeLensProvider",
    uri,
    10,
  );
  assert(lenses.some((l) => l.command?.title.includes("1 downstream")));
  await cmd("open");
  await new Promise((done) => setTimeout(done, 1200));
  assert(
    v.window.tabGroups.all.some((g) => g.tabs.some((t) => t.label === "Atlas")),
  );
  console.log("Atlas VS Code smoke test passed", process.platform);
};
