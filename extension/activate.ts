import * as v from "vscode";
import { Worker } from "node:worker_threads";
import { relative, join } from "node:path";
import { realpath } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomBytes } from "node:crypto";
import type { Report, Input } from "../core/analyze.ts";
import { distances } from "../core/graph.ts";
import { ask } from "./assistant.ts";
const glob =
  "**/{*.js,*.mjs,*.cjs,*.jsx,*.ts,*.mts,*.cts,*.tsx,*.prisma,package.json,tsconfig.json}";
const skip =
  /(^|\/)(\.[^/]+|node_modules|dist|build|coverage|out|vendor|target)(\/|$)|\.min\.js$/;
const pages = ["open", "review", "routes", "health", "compare", "ask"];
export function activate(ctx: v.ExtensionContext) {
  let scope = "";
  const active = () => v.window.activeTextEditor?.document.uri;
  const folder = (): v.WorkspaceFolder | undefined => {
    const u = active();
    return (
      (u && v.workspace.getWorkspaceFolder(u)) ??
      v.workspace.workspaceFolders?.find(
        (f) => f.uri.toString() === root?.uri.toString(),
      ) ??
      v.workspace.workspaceFolders?.[0]
    );
  };
  let root: v.WorkspaceFolder | undefined = v.workspace.workspaceFolders?.[0],
    report: Report | undefined,
    paths = new Map<string, v.Uri>(),
    panel: v.WebviewPanel | undefined;
  let status = "Waiting for workspace",
    pending: Promise<void> | undefined,
    timer: NodeJS.Timeout | undefined,
    revision = 0,
    disposed = false,
    ready = false,
    tab = "open",
    chosen = "",
    question = false;
  const key = (uri?: v.Uri) =>
    uri && root
      ? relative(root.uri.fsPath, uri.fsPath).split("\\").join("/")
      : "";
  const trees = new v.EventEmitter<void>(),
    lenses = new v.EventEmitter<void>(),
    warnings = v.languages.createDiagnosticCollection("Atlas");
  const jobs = new Set<Worker>();
  const subscribe = (...x: v.Disposable[]) => ctx.subscriptions.push(...x);
  function run<T>(data: unknown) {
    return new Promise<T>((res, rej) => {
      const w = new Worker(ctx.asAbsolutePath("dist/analyzer.cjs"), {
        workerData: data,
      });
      jobs.add(w);
      w.once("message", res);
      w.once("error", rej);
      w.once("exit", () => {
        jobs.delete(w);
        rej(Error("Atlas worker stopped"));
      });
    });
  }
  function send(payload: object) {
    if (ready) void panel?.webview.postMessage(payload);
  }
  function update() {
    trees.fire();
    if (!ready) return;
    send({ status });
    if (report)
      send({
        name: scope || root?.name,
        selected: chosen,
        report: {
          ...report,
          files: report.files.map(({ text, calls, imports, ...f }) => f),
          back: [...report.back].map(([p, s]) => [p, [...s]]),
          forward: [...report.forward].map(([p, s]) => [p, [...s]]),
        },
      });
  }
  function diagnostics() {
    warnings.clear();
    if (
      !report ||
      !v.workspace.getConfiguration("atlas").get("impactWarnings", true)
    )
      return;
    for (const doc of v.workspace.textDocuments) {
      const p = key(doc.uri);
      if (!doc.isDirty || !report.back.has(p)) continue;
      const n = distances(p, report.back).size - 1;
      if (n >= 3)
        warnings.set(doc.uri, [
          new v.Diagnostic(
            doc.lineAt(0).range,
            "Atlas · " +
              n +
              " downstream files may be affected. Review impact before refactoring.",
            v.DiagnosticSeverity.Warning,
          ),
        ]);
    }
  }
  async function build() {
    const id = revision,
      base = folder();
    if (!base || base.uri.scheme !== "file" || !v.workspace.isTrusted) {
      status = "Open a trusted local folder";
      report = undefined;
      paths.clear();
      send({ reset: true });
      update();
      return;
    }
    if (root?.uri.toString() !== base.uri.toString()) {
      report = undefined;
      paths.clear();
      chosen = "";
      scope = "";
      send({ reset: true });
    }
    root = base;
    status = "Indexing…";
    send({ status });
    trees.fire();
    try {
      const real = await realpath(base.uri.fsPath);
      const uris = await v.workspace.findFiles(
        new v.RelativePattern(v.Uri.joinPath(base.uri, scope), glob),
        "**/{.*,node_modules,dist,build,coverage,out,target,vendor}/**",
        25001,
      );
      if (uris.length > 25000)
        throw Error("Over 25,000 files. Use Atlas: Choose Source Folder");
      const next = new Map<string, v.Uri>(),
        files: Input[] = [],
        open = new Map(
          v.workspace.textDocuments.map((d) => [d.uri.toString(), d]),
        );
      let bytes = 0,
        oversized = 0;
      for (let i = 0; i < uris.length; i += 24) {
        if (i % 960 === 0) {
          status = "Reading " + i + " / " + uris.length;
          send({ status });
          trees.fire();
        }
        if (id !== revision || disposed) return;
        await Promise.all(
          uris.slice(i, i + 24).map(async (u) => {
            const path = key(u);
            if (
              skip.test(path) ||
              (path.endsWith("tsconfig.json") && path !== "tsconfig.json") ||
              (await realpath(u.fsPath)) !== join(real, path)
            )
              return;
            if (
              !open.has(u.toString()) &&
              (await v.workspace.fs.stat(u)).size > 4e6
            ) {
              oversized++;
              return;
            }
            const text =
              open.get(u.toString())?.getText() ??
              new TextDecoder().decode(await v.workspace.fs.readFile(u));
            const size = Buffer.byteLength(text);
            if (size > 4e6) {
              oversized++;
              return;
            }
            if ((bytes += size) > 300e6)
              throw Error("Over 300 MB. Use Atlas: Choose Source Folder");
            files.push({ path, text });
            next.set(path, u);
          }),
        );
      }
      if (id !== revision || disposed) return;
      status = "Analyzing " + files.length + " inputs…";
      send({ status });
      trees.fire();
      const indexing = run<Report>({
        mode: "index",
        scope,
        files: files.sort((a, b) => a.path.localeCompare(b.path)),
      });
      files.length = 0;
      const r = await indexing;
      if (id !== revision || disposed) return;
      report = r;
      paths = next;
      const current = key(active());
      chosen = r.back.has(current)
        ? current
        : r.back.has(chosen)
          ? chosen
          : r.files.reduce(
              (a, b) =>
                r.forward.get(b.path)!.size > (r.forward.get(a)?.size ?? -1)
                  ? b.path
                  : a,
              "",
            );
      status = r.files.length
        ? r.files.length + " files · " + r.links.length + " imports"
        : "No JavaScript or TypeScript in this folder";
      if (oversized) status += " · " + oversized + " skipped (>4 MB)";
      if (r.overview)
        status += " · Overview · choose a folder for call analysis";
    } catch (e) {
      if (id !== revision || disposed) return;
      status = String(e);
      report = undefined;
      paths.clear();
      send({ reset: true });
    }
    if (!disposed) {
      if (scope) status = scope + " · " + status;
      diagnostics();
      update();
      lenses.fire();
    }
  }
  function refresh() {
    if (!pending)
      pending = (async () => {
        // A file notification can supersede the scan during an explicit refresh.
        // Wait for a consistent snapshot before resolving the command.
        let started: number;
        do {
          clearTimeout(timer);
          started = revision;
          await build();
        } while (!disposed && started !== revision);
      })().finally(() => (pending = undefined));
    return pending;
  }
  function schedule(uri?: v.Uri) {
    if (
      uri &&
      (!v.workspace.getWorkspaceFolder(uri) ||
        (scope && !key(uri).startsWith(scope + "/")) ||
        !/(?:\.(?:[cm]?[jt]sx?|prisma)|\/(?:package|tsconfig)\.json)$/i.test(
          uri.path,
        ) ||
        skip.test(key(uri)))
    )
      return;
    revision++;
    clearTimeout(timer);
    timer = setTimeout(
      async () => {
        if (!disposed && !pending) await refresh();
      },
      (report?.files.length ?? 0) > 500 ? 1800 : 650,
    );
  }
  async function ensure() {
    if (!report || root !== folder()) {
      await pending;
      await refresh();
    }
    if (!report) throw Error(status);
    return report;
  }
  async function open(path: string, line = 1) {
    const uri = paths.get(path);
    if (
      !uri ||
      !root ||
      (await realpath(uri.fsPath)) !==
        join(await realpath(root.uri.fsPath), path)
    )
      return;
    const pos = new v.Position(
      Number.isSafeInteger(line) ? Math.max(0, line - 1) : 0,
      0,
    );
    await v.window.showTextDocument(uri, {
      viewColumn: panel ? v.ViewColumn.Beside : v.ViewColumn.Active,
      selection: new v.Range(pos, pos),
      preview: true,
    });
  }
  async function compare() {
    if (!root) return;
    const git = async (...args: string[]) =>
      (
        await promisify(execFile)("git", ["-C", root!.uri.fsPath, ...args], {
          timeout: 10000,
        })
      ).stdout.trim();
    const list = (
      (await git(
        "for-each-ref",
        "--format=%(objectname) %(refname:short)",
        "refs/heads",
        "refs/remotes",
      )) +
      "\n" +
      (await git("log", "-35", "--format=%H %s"))
    )
      .split("\n")
      .filter(Boolean)
      .map((row) => ({
        label: row.slice(41),
        sha: row.slice(0, 40),
        description: row.slice(0, 8),
      }));
    const a = await v.window.showQuickPick(list, {
      title: "Atlas · Base branch or commit",
    });
    if (!a) return;
    const b = await v.window.showQuickPick(list, {
      title: "Atlas · Compare against",
    });
    if (!b) return;
    send({ busyGit: true });
    try {
      const diff = await run<object>({
        mode: "compare",
        root: root.uri.fsPath,
        refs: [a.sha, b.sha],
        scope,
      });
      send({ diff: { ...diff, labels: [a.label, b.label] } });
    } finally {
      send({ busyGit: false });
    }
  }
  const safe = (e: unknown) => {
    void v.window.showErrorMessage("Atlas · " + String(e));
  };
  async function show(page: string, file?: string) {
    tab = page;
    if (!panel) {
      const assets = v.Uri.joinPath(ctx.extensionUri, "dist");
      panel = v.window.createWebviewPanel(
        "atlas.studio",
        "Atlas",
        v.ViewColumn.Active,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [assets],
        },
      );
      panel.iconPath = v.Uri.joinPath(ctx.extensionUri, "atlas.svg");
      const web = panel.webview,
        nonce = randomBytes(18).toString("hex");
      const asset = (s: string) => web.asWebviewUri(v.Uri.joinPath(assets, s));
      panel.onDidDispose(() => {
        panel = undefined;
        ready = false;
      });
      web.onDidReceiveMessage(async (m) => {
        try {
          if (m.type === "ready") {
            ready = true;
            update();
            send({ tab });
          }
          if (m.type === "jump" && paths.has(m.path))
            await open(m.path, m.line);
          if (m.type === "refresh") schedule();
          if (m.type === "scope")
            await v.commands.executeCommand("atlas.scope");
          if (m.type === "compare") await compare();
          if (m.type === "select" && report?.back.has(m.path)) chosen = m.path;
          if (
            m.type === "ask" &&
            !question &&
            report &&
            typeof m.query === "string"
          ) {
            if (report.overview) {
              send({
                answer: {
                  answer: "Choose a smaller source folder to use Ask Atlas.",
                  sources: [],
                },
              });
              return;
            }
            question = true;
            const workspace = root;
            try {
              const answer = await ask(report, chosen, m.query);
              if (root === workspace) send({ answer });
            } catch {
              send({
                answer: {
                  answer:
                    "Start Ollama with llama3.2:latest locally and try again.",
                  sources: [],
                },
              });
            } finally {
              question = false;
            }
          }
        } catch (e) {
          safe(e);
        }
      });
      web.html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${web.cspSource} 'unsafe-inline'; font-src data:; script-src 'nonce-${nonce}'"><link rel="stylesheet" href="${asset("studio.css")}"></head><body><div id="root"></div><script nonce="${nonce}" src="${asset("studio.js")}"></script></body></html>`;
    } else panel.reveal(panel.viewColumn);
    if (!report && !status.includes("Choose Source Folder")) await refresh();
    const r = report;
    if (!r) return;
    if (file && r.back.has(file)) chosen = file;
    update();
    send({ tab });
  }
  const actions = [
    ["open", "Architecture map", "type-hierarchy"],
    ["review", "Change impact", "references"],
    ["routes", "API journeys", "symbol-method"],
    ["health", "Code health", "pulse"],
    ["compare", "Compare revisions", "git-compare"],
    ["ask", "Ask Atlas", "sparkle"],
    ["scope", "Choose source folder", "folder-open"],
    ["refresh", "Refresh index", "refresh"],
  ];
  subscribe(
    trees,
    lenses,
    warnings,
    v.window.registerTreeDataProvider("atlas.workspace", {
      onDidChangeTreeData: trees.event,
      getTreeItem: (i) => i as v.TreeItem,
      getChildren: () => [
        new v.TreeItem(status),
        ...actions.map(([id, label, icon]) => {
          const item = new v.TreeItem(label);
          item.iconPath = new v.ThemeIcon(icon);
          item.command = { command: "atlas." + id, title: label };
          return item;
        }),
      ],
    }),
  );
  const cmd = (id: string, fn: (...args: any[]) => unknown) =>
    subscribe(
      v.commands.registerCommand("atlas." + id, async (...args) => {
        try {
          return await fn(...args);
        } catch (e) {
          safe(e);
        }
      }),
    );
  for (const id of pages)
    cmd(id, (file?: string) =>
      show(id, typeof file === "string" ? file : key(active())),
    );
  cmd("scope", async (uri?: v.Uri) => {
    const base = folder();
    if (!base) return;
    if (!uri) {
      const action = await v.window.showQuickPick([
        "Select subfolder",
        "Entire workspace folder",
      ]);
      if (!action) return;
      uri =
        action === "Entire workspace folder"
          ? base.uri
          : (
              await v.window.showOpenDialog({
                canSelectFolders: true,
                canSelectFiles: false,
                canSelectMany: false,
                defaultUri: base.uri,
                openLabel: "Index folder",
              })
            )?.[0];
    }
    if (!uri) return;
    const sub = relative(base.uri.fsPath, uri.fsPath).split("\\").join("/");
    if (
      uri.scheme !== "file" ||
      sub.split("/").some((x) => x.startsWith(".")) ||
      skip.test(sub) ||
      (await realpath(uri.fsPath)) !==
        join(await realpath(base.uri.fsPath), sub)
    )
      throw Error("Select a source folder inside the active workspace");
    clearTimeout(timer);
    await pending;
    root = base;
    scope = sub;
    report = undefined;
    paths.clear();
    chosen = "";
    send({ reset: true });
    await refresh();
    return status;
  });
  cmd("refresh", async () => {
    clearTimeout(timer);
    await refresh();
    return status;
  });
  for (const id of ["impact", "imports"])
    cmd(id, async () => {
      const path = key(active()),
        r = await ensure(),
        impact = id === "impact";
      const items = [...distances(path, impact ? r.back : r.forward)]
        .slice(1)
        .map(([label, d]) => ({
          label,
          description: d + " hop" + (d === 1 ? "" : "s"),
        }));
      if (!items.length)
        return v.window.showInformationMessage(
          "No local dependencies found for this file.",
        );
      const pick = await v.window.showQuickPick(items);
      if (pick)
        await open(
          pick.label,
          impact
            ? r.links.find((l) => l.from === pick.label && l.to === path)?.line
            : 1,
        );
    });
  cmd("callers", async (items: { path: string; line: number }[]) => {
    const p = await v.window.showQuickPick(
      items.map((i) => ({ ...i, label: i.path + " · " + i.line })),
    );
    if (p) await open(p.path, p.line);
  });
  subscribe(
    v.languages.registerCodeLensProvider(
      ["javascript", "typescript", "javascriptreact", "typescriptreact"].map(
        (language) => ({ scheme: "file", language }),
      ),
      {
        onDidChangeCodeLenses: lenses.event,
        provideCodeLenses(doc) {
          const p = key(doc.uri),
            f = report?.back.has(p);
          if (
            !f ||
            !report ||
            !v.workspace.getConfiguration("atlas").get("codeLens", true)
          )
            return [];
          const n = distances(p, report.back).size - 1;
          const rows = [
            new v.CodeLens(new v.Range(0, 0, 0, 0), {
              command: "atlas.review",
              arguments: [p],
              title: "Atlas · " + n + " downstream files",
            }),
          ];
          const callers = new Map<number, { path: string; line: number }[]>();
          for (const file of report.files)
            for (const c of file.calls)
              if (c.target === p) {
                const a = callers.get(c.definition) ?? [];
                a.push({ path: file.path, line: c.line });
                callers.set(c.definition, a);
              }
          for (const [l, items] of callers)
            if (l <= doc.lineCount)
              rows.push(
                new v.CodeLens(new v.Range(l - 1, 0, l - 1, 0), {
                  command: "atlas.callers",
                  arguments: [items],
                  title: items.length + " local calls",
                }),
              );
          return rows;
        },
      },
    ),
  );
  const watcher = v.workspace.createFileSystemWatcher(glob);
  subscribe(
    watcher,
    watcher.onDidChange(schedule),
    watcher.onDidCreate(schedule),
    watcher.onDidDelete(schedule),
    v.workspace.onDidChangeTextDocument((e) => {
      if (!e.contentChanges.length) return;
      if (report?.overview && paths.has(key(e.document.uri))) {
        status = "Overview · Save or refresh to update the map";
        send({ status });
        trees.fire();
        diagnostics();
        return;
      }
      schedule(e.document.uri);
    }),
    v.workspace.onDidCloseTextDocument((d) => {
      if (paths.has(key(d.uri)) && !report?.overview) schedule(d.uri);
    }),
    v.workspace.onDidSaveTextDocument((d) => schedule(d.uri)),
    v.workspace.onDidGrantWorkspaceTrust(() => schedule()),
    v.workspace.onDidChangeWorkspaceFolders(() => schedule()),
    v.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("atlas")) {
        diagnostics();
        lenses.fire();
      }
    }),
    v.window.onDidChangeActiveTextEditor((e) => {
      if (!e) return;
      if (root !== folder()) schedule();
      else if (report?.back.has(key(e.document.uri))) {
        chosen = key(e.document.uri);
        send({ selected: chosen });
      }
    }),
    {
      dispose() {
        disposed = true;
        clearTimeout(timer);
        for (const w of jobs) void w.terminate();
        panel?.dispose();
      },
    },
  );
  void refresh();
}
