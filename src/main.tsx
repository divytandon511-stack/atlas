import Indexer from "./worker.ts?worker&inline";
import { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  Network,
  FolderOpen,
  Search,
  ChevronDown,
  FileCode2,
  Waypoints,
  Activity,
  Database,
  Route,
  ChevronRight,
  ArrowUpRight,
  Folder,
  PanelLeft,
  PanelRight,
  Box,
  ArrowLeft,
  ArrowRight,
  X,
  Download,
  Command,
  GitCompare,
} from "lucide-react";
import type { Report, Input } from "../core/analyze.ts";
import { distances } from "../core/graph.ts";
import { base, MapView, save, glyph } from "./MapView";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";
const demoFiles = Object.entries(
  import.meta.glob(
    [
      "../core/*.ts",
      "./worker.ts",
      "../scripts/snapshot.ts",
      "../tests/engine.test.ts",
    ],
    { query: "?raw", import: "default", eager: true },
  ),
).map(([path, text]) => ({
  path: path.replace(/^\.\.\//, "").replace(/^\.\//, "src/"),
  text: text as string,
}));
const example = Object.entries(
  import.meta.glob("../examples/dispatch/*", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).map(([path, text]) => ({ path: base(path), text: text as string }));
const nav = [
  ["Dependency map", Network],
  ["Change impact", Waypoints],
  ["Code health", Activity],
  ["API routes", Route],
  ["Data models", Database],
  ["Git comparison", GitCompare],
] as const;
type HistoryItem = {
  sha: string;
  files: { path: string; lines: number }[];
  links: string[][];
  cycles: string[][];
};
function History() {
  const [data, load] = useState<HistoryItem[]>([]),
    [bad, fail] = useState(false);
  const [old, last] = [data[0], data.at(-1)];
  return (
    <>
      <h2>Compare commits</h2>
      <p>
        Run this from the Atlas folder against a trusted local Git repository.
        Choose two revisions in chronological order.
      </p>
      <pre>
        node scripts/snapshot.ts /path/to/repo HEAD~1 HEAD &gt; atlas.json
      </pre>
      <label className="primary">
        Load comparison
        <input
          hidden
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 5000000) throw Error();
              const list = JSON.parse(await file.text());
              if (
                !Array.isArray(list) ||
                list.length !== 2 ||
                !list.every(
                  (o) =>
                    typeof o.sha === "string" &&
                    Array.isArray(o.files) &&
                    o.files.every(
                      (f: any) =>
                        typeof f.path === "string" && Number.isInteger(f.lines),
                    ) &&
                    Array.isArray(o.links) &&
                    o.links.every(
                      (l: any) =>
                        Array.isArray(l) &&
                        l.every((x: any) => typeof x === "string"),
                    ) &&
                    Array.isArray(o.cycles),
                )
              )
                throw Error();
              load(list);
              fail(false);
            } catch {
              load([]);
              fail(true);
            }
            e.target.value = "";
          }}
        />
      </label>
      {bad && <p>Choose a valid two-revision Atlas snapshot.</p>}
      {old && last && (
        <>
          <h3>
            {old.sha.slice(0, 8)} → {last.sha.slice(0, 8)}
          </h3>
          <p>
            {old.files.length} → {last.files.length} files · {old.links.length}{" "}
            → {last.links.length} imports · {old.cycles.length} →{" "}
            {last.cycles.length} cycles
          </p>
          {[
            [old, last],
            [last, old],
          ].map(([a, b], i) => {
            const paths = new Set(a.files.map((f) => f.path)),
              edges = new Set(a.links.map((e) => JSON.stringify(e)));
            return (
              <section key={i}>
                <h3>{i ? "Removed" : "Added"}</h3>
                {b.files
                  .filter((f) => !paths.has(f.path))
                  .map((f) => (
                    <p key={f.path}>{f.path}</p>
                  ))}
                {b.links
                  .filter((e) => !edges.has(JSON.stringify(e)))
                  .map((l, j) => (
                    <p key={j}>{l.join(" → ")}</p>
                  ))}
              </section>
            );
          })}
        </>
      )}
    </>
  );
}
function App() {
  const [r, report] = useState<Report>(),
    [name, title] = useState("Atlas Core"),
    [demo, sample] = useState(true),
    [loading, busy] = useState(true),
    [error, warn] = useState("");
  const [selected, pick] = useState("core/analyze.ts"),
    [page, go] = useState(0),
    [line, jump] = useState(0),
    [focus, toggle] = useState(false);
  const [left, sidebar] = useState(innerWidth > 900),
    [right, inspect] = useState(innerWidth > 700);
  const samples = useRef<HTMLDialogElement>(null);
  const [query, edit] = useState(""),
    dialog = useRef<HTMLDialogElement>(null),
    folder = useRef<HTMLInputElement>(null),
    worker = useRef<Worker | null>(null);
  const [past, trail] = useState<string[]>([]),
    [fold, collapse] = useState<string[]>([]);
  function index(files: Input[], label: string, isDemo = false) {
    busy(true);
    warn("");
    worker.current?.terminate();
    const w = (worker.current = new Indexer());
    function failed(msg: string) {
      busy(false);
      warn(msg);
      w.terminate();
    }
    w.onerror = () => failed("Indexing failed. Try a smaller folder.");
    w.onmessage = ({ data }) => {
      if (data.error) return failed(data.error);
      const result: Report = data.report;
      if (!result.files.length)
        return failed("Choose a folder containing JavaScript or TypeScript.");
      const first = result.files.reduce((a, b) =>
        result.forward.get(b.path)!.size > result.forward.get(a.path)!.size
          ? b
          : a,
      );
      report(result);
      sample(isDemo);
      title(label);
      pick(isDemo ? "core/analyze.ts" : first.path);
      trail([]);
      go(0);
      jump(0);
      toggle(false);
      busy(false);
      collapse([]);
      w.terminate();
    };
    w.postMessage(files);
  }
  useEffect(() => {
    index(demoFiles, "Atlas Core", true);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      worker.current?.terminate();
      window.removeEventListener("keydown", key);
    };
  }, []);
  function search() {
    edit("");
    dialog.current?.showModal();
  }
  async function open(list: File[]) {
    if (!list.length || loading) return;
    busy(true);
    try {
      const chosen = list
        .map((f) => ({
          path: f.webkitRelativePath.split("/").slice(1).join("/"),
          f,
        }))
        .filter(
          ({ path }) =>
            /\.(?:[cm]?[jt]s|[jt]sx|prisma)$/i.test(path) &&
            !/(^|\/)(?:\.[^/]+|node_modules|dist|build|vendor|coverage|out|target)(\/|$)|(?:\.min\.js|\.d\.ts)$/i.test(
              path,
            ),
        );
      if (
        chosen.length > 2000 ||
        chosen.reduce((s, x) => s + x.f.size, 0) > 12000000 ||
        chosen.some((x) => x.f.size > 1000000)
      )
        throw Error(
          "Open a smaller source folder. Limits are 2,000 files, 12 MB total and 1 MB per file.",
        );
      const input: Input[] = [];
      for (let i = 0; i < chosen.length; i += 40)
        input.push(
          ...(await Promise.all(
            chosen
              .slice(i, i + 40)
              .map(async ({ f, path }) => ({ path, text: await f.text() })),
          )),
        );
      index(input, list[0].webkitRelativePath.split("/")[0]);
    } catch (e) {
      warn(String(e));
      busy(false);
    }
  }
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (
      r?.files
        .flatMap((f) => [
          ...(f.path.toLowerCase().includes(q)
            ? [{ path: f.path, name: f.path, line: 0 }]
            : []),
          ...(q
            ? f.symbols
                .filter((s) => s.name.toLowerCase().includes(q))
                .map((s) => ({ path: f.path, name: s.name, line: s.line }))
            : []),
        ])
        .slice(0, 60) ?? []
    );
  }, [r, query]);
  useEffect(() => {
    document.getElementById("L" + line)?.scrollIntoView({ block: "center" });
  }, [selected, line, right]);
  const groups = useMemo(
    () =>
      Object.groupBy(
        r?.files ?? [],
        (f) => f.path.split("/").slice(0, -1).join("/") || "root",
      ),
    [r],
  );
  if (!r)
    return <div className="splash">{error || "Indexing Atlas Core…"}</div>;
  const file = r.files.find((f) => f.path === selected)!,
    Icon = glyph(selected),
    affected = distances(selected, r.back);
  const incoming = r.back.get(selected)!,
    outgoing = r.forward.get(selected)!;
  const navigate = (i: number) => {
    go(i);
    if (innerWidth <= 900) sidebar(false);
    if (innerWidth <= 700) inspect(false);
  };
  function select(path: string, l = 0) {
    if (path !== selected) trail([...past.slice(-50), selected]);
    pick(path);
    jump(l);
    inspect(true);
    if (innerWidth <= 900) sidebar(false);
    dialog.current?.close();
  }
  function row(path: string, note: string, l = 0) {
    return (
      <button
        key={path + note}
        className="row"
        title={path}
        onClick={() => select(path, l)}
      >
        <FileCode2 />
        <span>{base(path)}</span>
        <small>{note}</small>
        <ChevronRight />
      </button>
    );
  }
  function source(path: string, l: number) {
    return (
      <button key={path + l} className="ln" onClick={() => select(path, l)}>
        L{l}
      </button>
    );
  }
  function dependencies(paths: Set<string>, inbound = false) {
    return [...paths].map((path) => {
      const from = inbound ? path : selected;
      const edge = r!.links.find(
        (e) => e.from === from && e.to === (inbound ? selected : path),
      )!;
      return (
        <div className="dep" key={path}>
          <button title={path} onClick={() => select(path)}>
            <FileCode2 />
            {base(path)}
          </button>
          {source(from, edge.line)}
        </div>
      );
    });
  }
  const issueCount =
    r.cycles.length +
    r.files.reduce((n, f) => n + f.missed.length + f.dynamic, 0);
  return (
    <div className={"app " + (left ? "left " : "") + (right ? "right" : "")}>
      <header>
        <button
          className="brand"
          disabled={loading}
          title="Restore Atlas Core example"
          onClick={() => index(demoFiles, "Atlas Core", true)}
        >
          <svg viewBox="0 0 36 34">
            <path fill="#cec1ff" d="M18 1 35 32H26L14 10Z" />
            <path fill="#9471ff" d="M12 13 17 21 11 32H1Z" />
            <path fill="#af93ff" d="M19 24 24 32H14Z" />
          </svg>
          Atlas
        </button>
        <button
          aria-label="Toggle explorer"
          onClick={() => {
            sidebar(!left);
            if (innerWidth <= 700) inspect(false);
          }}
        >
          <PanelLeft />
        </button>
        <button
          className="project"
          disabled={loading}
          aria-label="Choose example"
          onClick={() => samples.current?.showModal()}
        >
          <Box />
          {name}
          <ChevronDown />
        </button>
        <button className="search" onClick={search}>
          <Search />
          <span>Search files and symbols</span>
          <kbd>
            <Command /> K
          </kbd>
        </button>
        <button
          className="primary"
          disabled={loading}
          onClick={() => folder.current?.click()}
        >
          <FolderOpen />
          Open folder
        </button>
        <input
          ref={folder}
          hidden
          type="file"
          multiple
          {...{ webkitdirectory: "" }}
          onChange={(e) => {
            open(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <button
          aria-label="Toggle inspector"
          onClick={() => {
            inspect(!right);
            if (innerWidth <= 700) sidebar(false);
          }}
        >
          <PanelRight />
        </button>
      </header>
      {left && (
        <aside className="side">
          <h4>Workspace</h4>
          {nav.map(([label, I], i) => (
            <button
              key={label}
              onClick={() => navigate(i)}
              className={page === i ? "active" : ""}
            >
              <I />
              {label}
              {i === 2 && issueCount > 0 && <small>{issueCount}</small>}
            </button>
          ))}
          <div className="tree">
            <h4>
              Explorer <small>{r.files.length}</small>
            </h4>
            {Object.entries(groups).map(([dir, files]) => (
              <section key={dir}>
                <button
                  className="dir"
                  title={dir}
                  onClick={() =>
                    collapse(
                      fold.includes(dir)
                        ? fold.filter((x) => x !== dir)
                        : [...fold, dir],
                    )
                  }
                >
                  {fold.includes(dir) ? <ChevronRight /> : <ChevronDown />}
                  <Folder />
                  <span>{dir}</span>
                </button>
                {!fold.includes(dir) &&
                  files!.map((f) => (
                    <button
                      key={f.path}
                      title={f.path}
                      className={
                        "leaf " + (selected === f.path ? "chosen" : "")
                      }
                      onClick={() => {
                        select(f.path);
                        go(0);
                      }}
                    >
                      <b>
                        {base(f.path)
                          .split(".")
                          .pop()
                          ?.slice(0, 2)
                          .toUpperCase()}
                      </b>
                      {base(f.path)}
                    </button>
                  ))}
              </section>
            ))}
          </div>
          <div className="local">
            <span className="dot" />
            Local workspace
          </div>
        </aside>
      )}
      <main>
        <div className="bar">
          <h1>{nav[page][0]}</h1>
          <span>
            {r.files.length} files <i /> {r.links.length} imports
          </span>
          <button
            aria-label="Export dependency report"
            title="Export report as JSON"
            onClick={() =>
              save(
                JSON.stringify(
                  {
                    files: r.files.map(({ path, lines, exports }) => ({
                      path,
                      lines,
                      exports,
                    })),
                    links: r.links,
                    cycles: r.cycles,
                  },
                  null,
                  2,
                ),
                "application/json",
                "atlas.json",
              )
            }
          >
            <Download />
          </button>
        </div>
        {page === 0 ? (
          <MapView
            r={r}
            selected={selected}
            demo={demo}
            select={select}
            focus={focus}
            toggle={() => toggle(!focus)}
          />
        ) : (
          <article key={page}>
            {page === 1 && (
              <>
                <h2>{base(selected)}</h2>
                <p>
                  {affected.size - 1} files can reach this file through imports.
                  This indicates potential impact, including type-only
                  dependencies.
                </p>
                {[...affected]
                  .slice(1)
                  .map(([p, d]) => row(p, d === 1 ? "Direct" : d + " hops"))}
                <h3>Depends on</h3>
                {[...distances(selected, r.forward)]
                  .slice(1)
                  .map(([p, d]) => row(p, d + " hops"))}
              </>
            )}
            {page === 2 && (
              <>
                <h2>{r.cycles.length} circular groups</h2>
                <p>Strongly connected components, including self-imports.</p>
                {r.cycles.map((g, i) => (
                  <section key={i}>
                    <h3>Group {i + 1}</h3>
                    {g.map((p) => row(p, p))}
                  </section>
                ))}
                <h3>Unresolved relative imports & dynamic paths</h3>
                {!r.files.some((f) => f.dynamic || f.missed.length) && (
                  <p>None detected.</p>
                )}
                {r.files
                  .filter((f) => f.dynamic || f.missed.length)
                  .map((f) =>
                    row(
                      f.path,
                      [
                        ...f.missed,
                        ...(f.dynamic ? [f.dynamic + " dynamic"] : []),
                      ].join(", "),
                    ),
                  )}
                <h3>Branch hotspots</h3>
                <p>
                  Counts selected control-flow constructs per file. This is a
                  review aid.
                </p>
                {[...r.files]
                  .sort((a, b) => b.branches - a.branches)
                  .slice(0, 20)
                  .map((f) => row(f.path, f.branches + " branches"))}
              </>
            )}
            {page === 3 && (
              <>
                <h2>Route inventory</h2>
                {demo && (
                  <button
                    className="impact"
                    onClick={() => samples.current?.showModal()}
                  >
                    Choose API example <ArrowUpRight />
                  </button>
                )}
                <p>
                  Detects literal paths on app, server and router. Mount
                  prefixes and runtime middleware may differ.
                </p>
                {!r.files.some((f) => f.routes.length) && (
                  <p>
                    Open an Express project or choose the Dispatch API example
                    to explore routes.
                  </p>
                )}
                {r.files.flatMap((f) =>
                  f.routes.map((t, i) => (
                    <section key={f.path + i}>
                      <h3>
                        {t.verb} {t.path} {source(f.path, t.line)}
                      </h3>
                      <p>{f.path}</p>
                      <p>
                        Static call tree · dotted entries stop at an unresolved
                        or external call. Paths are bounded to six levels and 60
                        steps per handler.
                      </p>
                      {t.journeys.map((steps, j) => (
                        <div key={j} className="route">
                          <h4>Handler {j + 1}</h4>
                          {steps.map((step, k) => (
                            <button
                              key={k}
                              style={{ marginLeft: step.depth * 14 }}
                              className={
                                step.resolved ? "resolved" : "unresolved"
                              }
                              onClick={() => select(step.target, step.line)}
                            >
                              <span>{step.name}</span>
                              <small>
                                {base(step.target)} · L{step.line}
                              </small>
                            </button>
                          ))}
                        </div>
                      ))}
                    </section>
                  )),
                )}
              </>
            )}
            {page === 4 && (
              <>
                <h2>Prisma models</h2>
                {demo && (
                  <button
                    className="impact"
                    onClick={() => samples.current?.showModal()}
                  >
                    Choose API example <ArrowUpRight />
                  </button>
                )}
                <p>
                  Fields and declared relationships from .prisma files. Open a
                  project with a schema to populate this view.
                </p>
                {r.schema.map((m) => (
                  <section key={m.path + m.name}>
                    <h3>{m.name}</h3>
                    {m.fields.map((f) => (
                      <p key={f.name}>
                        {f.id ? "◆ " : ""}
                        {f.name} {f.relation ? "→" : "·"} {f.type}
                      </p>
                    ))}
                  </section>
                ))}
              </>
            )}
            {page === 5 && <History />}
          </article>
        )}
      </main>
      {right && (
        <aside className="inspector" key={selected}>
          <div className="bar">
            <strong>Inspector</strong>
            <button
              disabled={!past.length}
              aria-label="Previous file"
              onClick={() => {
                pick(past.at(-1)!);
                trail(past.slice(0, -1));
                jump(0);
              }}
            >
              <ArrowLeft />
            </button>
            <button aria-label="Close inspector" onClick={() => inspect(false)}>
              <X />
            </button>
          </div>
          <div className="identity">
            <Icon />
            <div>
              <strong>{base(selected)}</strong>
              <small>{selected}</small>
            </div>
          </div>
          <div className="tabs">
            <button className={!line ? "tab" : ""} onClick={() => jump(0)}>
              Overview
            </button>
            <button className={line ? "tab" : ""} onClick={() => jump(1)}>
              Source
            </button>
          </div>
          {line ? (
            <div className="source">
              {file.text.split("\n").map((s, i) => (
                <div
                  id={"L" + (i + 1)}
                  key={i}
                  className={line === i + 1 ? "marked" : ""}
                >
                  <small>{i + 1}</small>
                  {s}
                </div>
              ))}
            </div>
          ) : (
            <div className="details">
              <div className="stats">
                {[
                  [file.lines, "Lines"],
                  [file.exports, "Exports"],
                  [incoming.size, "Imported by"],
                ].map(([n, l]) => (
                  <div key={l}>
                    {n}
                    <small>{l}</small>
                  </div>
                ))}
              </div>
              <button className="impact" onClick={() => navigate(1)}>
                <Waypoints />
                Analyze impact
                <ArrowUpRight />
              </button>
              {outgoing.size > 0 && (
                <>
                  <h4>
                    Imports <small>{outgoing.size}</small>
                  </h4>
                  {dependencies(outgoing)}
                </>
              )}
              {incoming.size > 0 && (
                <>
                  <h4>
                    Imported by <small>{incoming.size}</small>
                  </h4>
                  {dependencies(incoming, true)}
                </>
              )}
              <h4>
                Symbols <small>{file.symbols.length}</small>
              </h4>
              {file.symbols.map((s, i) => (
                <div className="dep" key={i}>
                  <button onClick={() => jump(s.line)}>
                    <Box />
                    {s.name}
                  </button>
                  {source(selected, s.line)}
                </div>
              ))}
              {file.calls.length > 0 && (
                <>
                  <h4>Resolved calls</h4>
                  {file.calls.map((s, i) => (
                    <div className="dep" key={i}>
                      <button
                        title={s.target}
                        onClick={() => select(s.target, s.definition)}
                      >
                        <ArrowRight />
                        {s.name}
                      </button>
                      {source(selected, s.line)}
                    </div>
                  ))}
                </>
              )}
              {file.assets.length > 0 && (
                <>
                  <h4>Assets</h4>
                  {file.assets.map((a, i) => (
                    <p key={i}>{a}</p>
                  ))}
                </>
              )}
              {file.external.length > 0 && (
                <>
                  <h4>Packages & aliases</h4>
                  {file.external.map((s, i) => (
                    <p key={i}>{s}</p>
                  ))}
                </>
              )}
            </div>
          )}
        </aside>
      )}
      <footer>
        <span className="dot" />
        {loading ? "Indexing…" : "Indexed"}{" "}
        <span>
          {demo
            ? "Sample · Atlas engine"
            : name === "Dispatch API"
              ? "Sample · Dispatch"
              : "Local snapshot"}
        </span>
        <span>Processed on this device</span>
      </footer>
      {error && (
        <button className="error" onClick={() => warn("")}>
          {error}
          <X />
        </button>
      )}
      <dialog ref={samples}>
        <div>
          <button onClick={() => samples.current?.close()}>
            <X /> Close
          </button>
          <h4>Explore an example</h4>
          <button
            className="row"
            onClick={() => {
              samples.current?.close();
              index(demoFiles, "Atlas Core", true);
            }}
          >
            Atlas Core <small>Dependency analysis</small>
          </button>
          <button
            className="row"
            onClick={() => {
              samples.current?.close();
              index(example, "Dispatch API");
            }}
          >
            Dispatch API <small>Routes & Prisma</small>
          </button>
          <p>
            Switching replaces the current in-memory snapshot. Source files on
            disk stay unchanged.
          </p>
        </div>
      </dialog>
      <dialog
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div>
          <input
            placeholder="Find a file or symbol…"
            aria-label="Search"
            autoFocus
            value={query}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && found[0])
                select(found[0].path, found[0].line);
            }}
          />
          {found.map((f, i) => (
            <button
              className="row"
              key={i}
              onClick={() => select(f.path, f.line)}
            >
              {f.name}
              <small>{f.line ? f.path + " · L" + f.line : ""}</small>
            </button>
          ))}
          {!found.length && <p>No matches</p>}
        </div>
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
