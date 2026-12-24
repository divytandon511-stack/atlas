import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Network,
  Waypoints,
  Activity,
  Route,
  GitCompare,
  Sparkles,
  ArrowUpRight,
  Search,
  RotateCw,
  ChevronRight,
  Box,
  ArrowRight,
} from "lucide-react";
import { MapView, base } from "../src/MapView";
import { distances } from "../core/graph.ts";
import type { Report } from "../core/analyze.ts";
import type { compare } from "./compare";
import type { ask } from "./assistant";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "../src/style.css";
import "./studio.css";
declare function acquireVsCodeApi(): { postMessage: (data: unknown) => void };
const api = acquireVsCodeApi();
const send = (type: string, extra: object = {}) =>
  api.postMessage({ type, ...extra });
const jump = (path: string, line = 1) => send("jump", { path, line });
const tabs = [
  ["open", "Map", Network],
  ["review", "Impact", Waypoints],
  ["routes", "Routes", Route],
  ["health", "Health", Activity],
  ["compare", "Git", GitCompare],
  ["ask", "Ask Atlas", Sparkles],
] as const;
function Studio() {
  const [tab, go] = useState("open"),
    [r, setReport] = useState<Report>(),
    [selected, pick] = useState(""),
    [status, setStatus] = useState("Indexing…"),
    [name, title] = useState("Workspace"),
    [query, search] = useState(""),
    [manual, toggle] = useState<boolean>(),
    [filter, setFilter] = useState("");
  const focus = manual ?? (r?.files.length ?? 0) > 16;
  const [diff, change] = useState<
      ReturnType<typeof compare> & { labels: string[] }
    >(),
    [git, loading] = useState(false),
    [question, type] = useState(""),
    [waiting, wait] = useState(false),
    [answer, respond] = useState<Awaited<ReturnType<typeof ask>>>();
  useEffect(() => {
    function on({ data: m }: MessageEvent) {
      if (m.reset) {
        toggle(undefined);
        setFilter("");
        setReport(undefined);
        change(undefined);
        respond(undefined);
        wait(false);
        pick("");
        type("");
      }
      if (m.status) setStatus(m.status);
      if (m.name) title(m.name);
      if (m.tab) {
        go(m.tab);
        if (m.tab === "routes") setFilter("");
      }
      if (m.selected) pick(m.selected);
      if (m.diff) change(m.diff);
      if ("busyGit" in m) loading(m.busyGit);
      if (m.answer) {
        respond(m.answer);
        wait(false);
      }
      if (m.report) {
        for (const k of ["back", "forward"])
          m.report[k] = new Map(
            m.report[k].map(([path, list]: [string, string[]]) => [
              path,
              new Set(list),
            ]),
          );
        setReport(m.report);
      }
    }
    window.addEventListener("message", on);
    send("ready");
    return () => window.removeEventListener("message", on);
  }, []);
  const f = r?.files.find((f) => f.path === selected);
  function select(path: string) {
    pick(path);
    search("");
    send("select", { path });
  }
  function link(path: string, line = 1, label = path) {
    return (
      <button className="entry" onClick={() => jump(path, line)}>
        <span>{label}</span>
        <small>{line > 1 ? "L" + line : ""}</small>
        <ArrowUpRight />
      </button>
    );
  }
  const affected = r ? [...distances(selected, r.back)].slice(1) : [];
  const direct = new Map<string, number>(),
    inferred = new Set<string>();
  for (const l of r?.links ?? []) {
    if (l.to === selected) direct.set(l.from, l.line);
    if (l.from === selected && l.inferred) inferred.add(l.to);
  }
  const routes =
    r?.files.flatMap((file) =>
      file.routes.map((t) => ({ ...t, file: file.path })),
    ) ?? [];
  const groups = [
    ...Map.groupBy(routes, (t) => t.verb + " " + t.path).entries(),
  ];
  const match = (value: string) =>
    value.toLowerCase().includes(filter.trim().toLowerCase());
  const visible = groups.filter(
    ([label, items]) => match(label) || items.some((t) => match(t.file)),
  );
  const hits =
    query &&
    r?.files
      .flatMap((x) => {
        const q = query.toLowerCase();
        return [
          ...(x.path.toLowerCase().includes(q)
            ? [{ label: x.path, path: x.path, line: 0 }]
            : []),
          ...x.symbols
            .filter((s) => s.name.toLowerCase().includes(q))
            .map((s) => ({
              label: s.name + " · " + base(x.path),
              path: x.path,
              line: s.line,
            })),
        ];
      })
      .slice(0, 35);
  return (
    <div className="studio">
      <div className="top">
        <svg viewBox="0 0 36 34">
          <path fill="#cabcff" d="M18 1 35 32H26L14 10Z" />
          <path fill="#9574ff" d="M12 13 17 21 11 32H1Z M19 24 24 32H14Z" />
        </svg>
        <b>Atlas</b>
        <ChevronRight />
        <strong>{name}</strong>
        <div className="finder">
          <Search />
          <input
            aria-label="Search files and symbols"
            placeholder="Find file or symbol…"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") search("");
            }}
          />
          {hits && (
            <div className="hits">
              {hits.map((h, i) => (
                <button
                  key={i}
                  onClick={() => {
                    select(h.path);
                    go("open");
                    if (h.line) jump(h.path, h.line);
                  }}
                >
                  {h.label}
                </button>
              ))}
              {!hits.length && "No matches"}
            </div>
          )}
        </div>
        <button
          title="Refresh index"
          aria-label="Refresh index"
          onClick={() => send("refresh")}
        >
          <RotateCw />
        </button>
      </div>
      <nav>
        {tabs.map(([id, text, I]) => (
          <button
            key={id}
            className={tab === id ? "current" : ""}
            onClick={() => go(id)}
          >
            <I />
            {text}
          </button>
        ))}
      </nav>
      {!r || !f ? (
        <div className="empty">
          {status}
          <button className="primary" onClick={() => send("scope")}>
            Choose source folder
          </button>
        </div>
      ) : tab === "open" ? (
        <div className="viewport">
          <MapView
            r={r}
            demo={false}
            selected={selected}
            select={(path) => {
              if (path === selected) jump(path);
              else select(path);
            }}
            focus={focus}
            toggle={() => toggle(!focus)}
          />
          <div className="detail">
            {r.overview && (
              <button className="entry" onClick={() => send("scope")}>
                Overview · Choose folder for calls &amp; exports ↗
              </button>
            )}
            <div className="eyebrow">Selected module</div>
            <h2>
              <Box />
              {base(selected)}
            </h2>
            <small>{selected}</small>
            <button className="primary" onClick={() => jump(selected)}>
              Open source <ArrowUpRight />
            </button>
            <div className="numbers">
              <div>
                {f.lines}
                <small>Lines</small>
              </div>
              <div>
                {r.overview ? "—" : f.exports}
                <small>Exports</small>
              </div>
              <div>
                {affected.length}
                <small>Affected</small>
              </div>
            </div>
            <button className="impact" onClick={() => go("review")}>
              <Waypoints />
              Review impact <ChevronRight />
            </button>
            {(["forward", "back"] as const).map((k) => (
              <div key={k}>
                <h4>
                  {k === "forward" ? "Imports" : "Imported by"} ·{" "}
                  {r[k].get(selected)?.size}
                </h4>
                {[...r[k].get(selected)!].map((p) => (
                  <button
                    className="entry"
                    title={p}
                    key={p}
                    onClick={() => select(p)}
                  >
                    <span>
                      {base(p)}
                      {k === "forward" && inferred.has(p) ? " · inferred" : ""}
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            ))}
            {f.dynamic > 0 && (
              <>
                <h4>Runtime paths</h4>
                {f.unknownLines.map((line, i) => (
                  <div key={i}>
                    {link(selected, line, "Inspect expression")}
                  </div>
                ))}
              </>
            )}
            <h4>Symbols</h4>
            {f.symbols.slice(0, 80).map((s, i) => (
              <div key={i}>{link(selected, s.line, s.name)}</div>
            ))}
          </div>
        </div>
      ) : (
        <article key={tab}>
          {tab === "review" && (
            <>
              <div className="eyebrow">Change impact</div>
              <h2>{base(selected)}</h2>
              {link(selected)}
              <p>
                {affected.length} files depend on this module through imports.
                Reachability includes type references and inferred alternatives
                and is an estimate of potential impact.
              </p>
              {affected.length > 300 && <p>Showing the nearest 300 files.</p>}
              {affected.slice(0, 300).map(([path, n]) => (
                <div className="card" key={path}>
                  <small>{n === 1 ? "Direct" : n + " hops"}</small>
                  {link(path, direct.get(path))}
                </div>
              ))}
            </>
          )}
          {tab === "routes" && (
            <>
              <div className="eyebrow">Request journeys</div>
              <h2>
                {groups.length} endpoints · {routes.length} registrations
              </h2>
              <input
                type="search"
                aria-label="Filter routes and models"
                placeholder="Filter by path, method, file or Prisma model…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              {filter &&
                !visible.length &&
                !r.schema.some((m) => match(m.name)) && <p>No matches</p>}
              <p>
                Static handler calls in source order. Dotted steps have no
                resolved body. Express-style literal paths only.
              </p>
              {visible.map(([label, items]) => (
                <div className="card" key={label}>
                  <strong>{label}</strong>
                  {items.map((t, i) => (
                    <div key={i}>
                      {link(t.file, t.line)}
                      {t.journeys.map((chain, j) => (
                        <div key={j}>
                          {chain.map((step, n) => (
                            <div
                              className={
                                step.resolved ? "step" : "step unknown"
                              }
                              style={{ marginLeft: step.depth * 14 }}
                              key={n}
                            >
                              {link(
                                step.target,
                                step.line,
                                step.name + " · " + base(step.target),
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
              {r.schema.some((m) => match(m.name)) && <h2>Prisma models</h2>}
              {r.schema
                .filter((m) => match(m.name))
                .map((m) => (
                  <div className="card" key={m.path + m.name}>
                    {link(m.path, m.line, m.name)}
                    {m.fields.map((s) => (
                      <p key={s.name}>
                        {s.name} {s.relation ? "→" : "·"} {s.type}
                      </p>
                    ))}
                  </div>
                ))}
            </>
          )}
          {tab === "health" && (
            <>
              <div className="eyebrow">Code health</div>
              <h2>{r.cycles.length} circular groups</h2>
              {r.cycles.map((g, i) => (
                <div className="card" key={i}>
                  {g.map((p) => (
                    <div key={p}>{link(p)}</div>
                  ))}
                </div>
              ))}
              {r.files.some((x) => x.outside.length > 0) && (
                <p>
                  {r.files.reduce((n, f) => n + f.outside.length, 0)} relative
                  imports leave the selected folder. Change impact and cycle
                  results apply only within this folder.
                </p>
              )}
              <h3>Unresolved imports</h3>
              {!r.files.some((x) => x.dynamic || x.missed.length) && (
                <p>
                  No unresolved relative or dynamic paths detected inside this
                  scope.
                </p>
              )}
              {r.files
                .filter((x) => x.dynamic || x.missed.length)
                .map((x) => (
                  <div className="card" key={x.path}>
                    {link(x.path, x.unknownLines[0])}
                    <small>
                      {x.dynamic} dynamic · {x.missed.join(", ")}
                    </small>
                  </div>
                ))}
              <h3>Most branches</h3>
              {[...r.files]
                .sort((a, b) => b.branches - a.branches)
                .slice(0, 12)
                .map((x) => (
                  <div key={x.path}>
                    {link(x.path, 1, x.branches + " · " + x.path)}
                  </div>
                ))}
            </>
          )}
          {tab === "compare" && (
            <>
              <div className="eyebrow">Architecture diff</div>
              <h2>Compare Git revisions</h2>
              <p>
                Choose two branches or commits. Atlas reads committed code
                without switching branches.
              </p>
              <button
                className="primary"
                disabled={git}
                onClick={() => send("compare")}
              >
                {git ? "Comparing…" : "Choose revisions"}
                <GitCompare />
              </button>
              {diff && (
                <>
                  <h3>{diff.labels.join(" → ")}</h3>
                  <p>Cycle groups · {diff.cycles.join(" → ")}</p>
                  {(
                    [
                      "added",
                      "removed",
                      "changed",
                      "newLinks",
                      "lostLinks",
                    ] as const
                  ).map((k, i) => (
                    <div key={k} className="card">
                      <strong>
                        {
                          [
                            "Added files",
                            "Removed files",
                            "Modified files",
                            "New imports",
                            "Removed imports",
                          ][i]
                        }{" "}
                        · {diff[k].length}
                      </strong>
                      {diff[k].map((item, j) => (
                        <p key={j}>{item}</p>
                      ))}
                    </div>
                  ))}
                </>
              )}
            </>
          )}
          {tab === "ask" && (
            <>
              <div className="eyebrow">Local · Llama 3.2</div>
              <h2>Ask Atlas</h2>
              <p>
                Focused on {selected}. Sending a question shares up to four
                short source excerpts with Ollama on this device. Check
                suggestions against the linked evidence.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (question.trim() && !waiting) {
                    send("ask", { query: question });
                    respond(undefined);
                    wait(true);
                  }
                }}
              >
                <textarea
                  placeholder="How does this module work?"
                  maxLength={600}
                  value={question}
                  onChange={(e) => type(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={waiting || !question.trim()}
                >
                  {waiting ? "Reading local sources…" : "Ask Atlas"}
                  <ArrowRight />
                </button>
              </form>
              {answer && (
                <div className="card">
                  <p style={{ whiteSpace: "pre-wrap" }}>{answer.answer}</p>
                  {answer.sources.map((s, i) => (
                    <div key={i}>
                      {link(s.path, s.line, "[" + (i + 1) + "] " + s.path)}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </article>
      )}
      <div className="status">
        <span className="dot" />
        {status}
        <small>Local workspace</small>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Studio />);
