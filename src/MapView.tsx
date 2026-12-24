import { useEffect, useRef, useState, useMemo } from "react";
import { graphlib, layout } from "@dagrejs/dagre";
import {
  Box,
  Database,
  GitFork,
  FileCode2,
  ScanText,
  Workflow,
  Terminal,
  FlaskConical,
  Layers,
  Maximize,
  Minus,
  Plus,
  Download,
  Focus,
} from "lucide-react";
import type { Report } from "../core/analyze.ts";
export const base = (p: string) => p.split("/").pop()!;
export function glyph(p: string) {
  const n = base(p);
  return n.includes("test")
    ? FlaskConical
    : n.includes("worker")
      ? Layers
      : n.includes("snapshot")
        ? Terminal
        : n.includes("analyze")
          ? Box
          : n.includes("graph")
            ? GitFork
            : n.includes("parser")
              ? ScanText
              : n.includes("schema")
                ? Database
                : n.includes("resolver")
                  ? Workflow
                  : FileCode2;
}
export function save(data: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
type Point = { x: number; y: number };
const W = 183,
  H = 70;
function place(paths: string[], r: Report, demo: boolean, center = "") {
  const positions = new Map<string, Point>();
  if (center && paths.length > 1) {
    const left = paths.filter(
        (p) => p !== center && r.back.get(center)!.has(p),
      ),
      right = paths.filter((p) => p !== center && !r.back.get(center)!.has(p));
    const cap = Math.max(5, Math.ceil((paths.length - 1) / 2));
    while (left.length > cap) right.push(left.pop()!);
    while (right.length > cap) left.push(right.pop()!);
    const cy = 50 + (Math.max(left.length, right.length) - 1) * 45;
    positions.set(center, { x: left.length ? 367 : 100, y: cy });
    for (const [list, x] of [
      [left, 100],
      [right, left.length ? 634 : 367],
    ] as const)
      list.forEach((p, i) =>
        positions.set(p, { x, y: cy + (i - (list.length - 1) / 2) * 90 }),
      );
  } else if (demo) {
    const order = [
      "src/worker.ts",
      "scripts/snapshot.ts",
      "tests/engine.test.ts",
      "core/analyze.ts",
      "core/parser.ts",
      "core/resolver.ts",
      "core/graph.ts",
      "core/schema.ts",
    ];
    order.forEach((p, i) =>
      positions.set(
        p,
        i < 3
          ? { x: 100, y: 116 + i * 158 }
          : i === 3
            ? { x: 373, y: 274 }
            : { x: 646, y: 49 + (i - 4) * 150 },
      ),
    );
  } else {
    const g = new graphlib.Graph()
      .setGraph({
        rankdir: "LR",
        nodesep: 40,
        ranksep: 102,
        marginx: 10,
        marginy: 10,
      })
      .setDefaultEdgeLabel(() => ({}));
    const ids = new Map(paths.map((p, i) => [p, String(i)]));
    for (const [p, id] of ids) {
      g.setNode(id, { width: W, height: H });
      for (const t of r.forward.get(p)!)
        if (ids.has(t) && p !== t) g.setEdge(id, ids.get(t)!);
    }
    layout(g);
    for (const [p, id] of ids) {
      const { x, y } = g.node(id);
      positions.set(p, { x, y });
    }
  }
  const all = [...positions.values()];
  return {
    positions,
    w: Math.max(...all.map((p) => p.x)) + 100,
    h: Math.max(...all.map((p) => p.y)) + 49,
  };
}
export function MapView({
  r,
  selected,
  select,
  demo,
  focus,
  toggle,
}: {
  r: Report;
  selected: string;
  select: (path: string) => void;
  demo: boolean;
  focus: boolean;
  toggle: () => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    svg = useRef<SVGSVGElement>(null);
  const [size, resize] = useState({ w: 800, h: 600 });
  const [view, set] = useState({ x: 0, y: 0, z: 1 });
  const drag = useRef<Point | null>(null);
  const local = focus || r.files.length > 80;
  const key = local ? selected : "";
  const { positions, w, h } = useMemo(
    () =>
      place(
        local
          ? [
              ...new Set([key, ...r.back.get(key)!, ...r.forward.get(key)!]),
            ].slice(0, 80)
          : r.files.map((f) => f.path),
        r,
        demo && !local,
        key,
      ),
    [r, key, demo, local],
  );
  useEffect(() => {
    const obs = new ResizeObserver(([e]) =>
      resize({ w: e.contentRect.width, h: e.contentRect.height }),
    );
    obs.observe(host.current!);
    return () => obs.disconnect();
  }, []);
  const fit = () =>
    set({
      x: size.w / 2,
      y: size.h / 2,
      z: Math.max(0.09, Math.min(1.32, (size.w - 40) / w, (size.h - 90) / h)),
    });
  useEffect(fit, [size, w, h, key, r]);
  const zoom = (by: number, x = size.w / 2, y = size.h / 2) =>
    set((v) => {
      const z = Math.max(0.06, Math.min(3, v.z * by));
      return { z, x: x + ((v.x - x) * z) / v.z, y: y + ((v.y - y) * z) / v.z };
    });
  const nodes = [...positions].map(([p, pt]) => {
    const inbound = r.back.get(selected)?.has(p),
      out = r.forward.get(selected)?.has(p);
    const color =
      p === selected
        ? "#b29aff"
        : inbound
          ? "#6ebafd"
          : out
            ? "#4fdbbf"
            : "#a1a6bd";
    const Icon = glyph(p),
      active = p === selected;
    return (
      <g
        key={p}
        transform={`translate(${pt.x - W / 2} ${pt.y - H / 2})`}
        role="button"
        tabIndex={0}
        aria-label={"Inspect " + p}
        className="node"
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            select(p);
          }
        }}
        onClick={() => select(p)}
      >
        <title>{p}</title>
        {active && (
          <rect
            x="-5"
            y="-5"
            width={W + 10}
            height={H + 10}
            rx="17"
            fill="#997aff"
            opacity=".14"
          />
        )}
        <rect
          width={W}
          height={H}
          rx="13"
          fill={active ? "#30264f" : "#1a1c26"}
          stroke={active ? color : "#393b4b"}
          strokeWidth={active ? 1.8 : 1}
        />
        <rect
          x="12"
          y="17"
          width="36"
          height="36"
          rx="10"
          fill={color}
          opacity=".115"
        />
        <Icon
          x={20}
          y={25}
          width={20}
          height={20}
          color={color}
          strokeWidth={1.7}
        />
        <text x="58" y="31" fontSize="13.5" fontWeight="700" fill="#f4f4ff">
          {base(p).length > 15 ? base(p).slice(0, 13) + "…" : base(p)}
        </text>
        <text x="58" y="49" fontFamily="monospace" fontSize="10" fill="#adb0c8">
          {r.forward.get(p)!.size} out · {r.back.get(p)!.size} in
        </text>
        {[
          ...(r.back.get(p)!.size ? [0] : []),
          ...(r.forward.get(p)!.size ? [W] : []),
        ].map((x) => (
          <circle
            key={x}
            cx={x}
            cy={H / 2}
            r="3.7"
            fill="#171720"
            stroke={color}
            strokeWidth="1.7"
          />
        ))}
      </g>
    );
  });
  const lines = [...positions].flatMap(([from, a]) =>
    [...r.forward.get(from)!].map((to) => {
      const b = positions.get(to);
      if (!b || from === to || (local && from !== selected && to !== selected))
        return null;
      const sign = b.x < a.x ? -1 : 1,
        x = a.x + (sign * W) / 2,
        y = b.x - (sign * W) / 2,
        k = sign * Math.max(44, Math.abs(y - x) * 0.55);
      const d = `M${x} ${a.y} C${x + k} ${a.y} ${y - k} ${b.y} ${y} ${b.y}`;
      const color =
        to === selected ? "#6ebafd" : from === selected ? "#4fdbbf" : "#63657e";
      return (
        <g key={JSON.stringify([from, to])}>
          <path
            d={d}
            stroke={color}
            strokeWidth="1.55"
            opacity=".68"
            fill="none"
          />
          <path
            d={`M${y - sign * 12} ${b.y - 4} l${6 * sign} 4 ${-6 * sign} 4`}
            stroke={color}
            fill="none"
            strokeWidth="1.6"
          />
          {color !== "#63657e" && (
            <circle className="particle" r="2.5" fill={color}>
              <animateMotion path={d} dur="3.7s" repeatCount="indefinite" />
            </circle>
          )}
        </g>
      );
    }),
  );
  function download() {
    const el = svg.current!.cloneNode(true) as SVGSVGElement;
    el.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    el.setAttribute("viewBox", `0 0 ${w} ${h}`);
    el.setAttribute("width", String(w));
    el.setAttribute("height", String(h));
    el.querySelector("g")!.removeAttribute("transform");
    el.querySelectorAll(".particle").forEach((n) => n.remove());
    el.style.background = "#101116";
    el.style.fontFamily = "sans-serif";
    save(el.outerHTML, "image/svg+xml", "atlas-map.svg");
  }
  return (
    <div
      className="canvas"
      ref={host}
      onWheel={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        zoom(
          Math.exp(-e.deltaY * 0.002),
          e.clientX - b.left,
          e.clientY - b.top,
        );
      }}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX - view.x, y: e.clientY - view.y };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current)
          set({
            ...view,
            x: e.clientX - drag.current.x,
            y: e.clientY - drag.current.y,
          });
      }}
      onLostPointerCapture={() => (drag.current = null)}
    >
      <svg width="100%" height="100%" ref={svg}>
        <g
          transform={`translate(${view.x} ${view.y}) scale(${view.z}) translate(${-w / 2} ${-h / 2})`}
        >
          {lines}
          {nodes}
        </g>
      </svg>
      <div className="legend">
        <span>Imported by</span>
        <span>Selected</span>
        <span>Imports</span>
      </div>
      <div className="tools" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-label="Zoom out" onClick={() => zoom(0.8)}>
          <Minus />
        </button>
        <small>{Math.round(view.z * 100)}%</small>
        <button aria-label="Zoom in" onClick={() => zoom(1.25)}>
          <Plus />
        </button>
        <button title="Fit map" aria-label="Fit map" onClick={fit}>
          <Maximize />
        </button>
        <button
          title={local ? "Show full map" : "Focus on neighbors"}
          aria-pressed={local}
          aria-label="Focus on neighbors"
          disabled={r.files.length > 80}
          className={local ? "active" : ""}
          onClick={toggle}
        >
          <Focus />
        </button>
        <button
          aria-label="Download SVG"
          title="Download SVG"
          onClick={download}
        >
          <Download />
        </button>
      </div>
      {local && (
        <small className="limit">
          Direct links · {positions.size} of {r.files.length} files
        </small>
      )}
    </div>
  );
}
