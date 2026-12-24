import ts from "typescript";
import { parse } from "./parser.ts";
import { compiler, createResolver } from "./resolver.ts";
import { cycles, adjacency, type Link } from "./graph.ts";
import { models } from "./schema.ts";
export type Input = { path: string; text: string };
export const supported = /\.(?:[cm]?[jt]s|[jt]sx|prisma)$/i;
export const excluded =
  /(^|\/)(?:\.[^/]+|node_modules|dist|build|vendor|coverage|out|target)(\/|$)|(?:\.min\.js)$/i;
export function analyze(input: Input[], scope = "") {
  const overview =
    input.length > 3500 ||
    input.reduce((n, f) => n + new TextEncoder().encode(f.text).length, 0) >
      16e6;
  const byPath = new Map(
    input
      .filter((f) => supported.test(f.path) && !f.path.endsWith(".prisma"))
      .map((f) => [f.path, f.text]),
  );
  const sources = new Map<string, ts.SourceFile>();
  const schema = input
    .filter((f) => f.path.endsWith(".prisma"))
    .flatMap((f) => models(f.text).map((m) => ({ ...m, path: f.path })));
  if (!overview)
    for (const { path, text } of input)
      if (supported.test(path) && !path.endsWith(".prisma"))
        sources.set(
          path,
          ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true),
        );
  const paths = [...byPath.keys()],
    names = new Set(paths);
  const resolve = createResolver(input, names),
    checker = overview ? undefined : compiler(sources, resolve),
    links: Link[] = [];
  const files = paths.map((path) => {
    const source =
      sources.get(path) ??
      ts.createSourceFile(
        path,
        byPath.get(path)!,
        ts.ScriptTarget.Latest,
        true,
      );
    const info = parse(source, checker);
    const outside: string[] = [],
      missed: string[] = [],
      assets: string[] = [],
      external: string[] = [];
    for (const { spec, line, inferred } of info.imports) {
      const to = resolve(path, spec);
      if (to)
        links.push({
          from: path,
          to,
          line,
          spec,
          ...(inferred ? { inferred } : {}),
        });
      else if (
        /\.(?:css|s[ac]ss|less|html|md|svelte|vue|astro|svg|webp|png|jpg|json|woff2?)(?:\?|$)/i.test(
          spec,
        )
      )
        assets.push(spec);
      else if (spec.startsWith(".")) {
        let depth = path.split("/").length - 1 - scope.split("/").length;
        let leaves = false;
        for (const part of spec.split("/")) {
          if (part === "..") {
            if (--depth < 0) leaves = true;
          } else if (part && part !== ".") depth++;
        }
        if (scope && leaves) outside.push(spec);
        else missed.push(spec);
      } else external.push(spec);
    }
    return {
      path,
      text: overview ? "" : source.text,
      ...info,
      outside,
      assets,
      missed,
      external,
    };
  });
  const forward = adjacency(paths, links),
    back = adjacency(paths, links, true);
  return {
    overview,
    files,
    links,
    forward,
    back,
    schema,
    cycles: cycles(forward),
  };
}
export type Report = ReturnType<typeof analyze>;
