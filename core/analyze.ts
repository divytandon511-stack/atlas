import ts from "typescript";
import { parse } from "./parser.ts";
import { compiler, resolvePath } from "./resolver.ts";
import { cycles, adjacency, type Link } from "./graph.ts";
import { models } from "./schema.ts";
export type Input = { path: string; text: string };
export const supported = /\.(?:[cm]?[jt]s|[jt]sx|prisma)$/i;
export const excluded =
  /(^|\/)(?:\.[^/]+|node_modules|dist|build|vendor|coverage|out|target)(\/|$)|(?:\.min\.js|\.d\.ts)$/i;
export function analyze(input: Input[]) {
  const sources = new Map<string, ts.SourceFile>();
  const schema = input
    .filter((f) => f.path.endsWith(".prisma"))
    .flatMap((f) => models(f.text).map((m) => ({ ...m, path: f.path })));
  for (const { path, text } of input)
    if (supported.test(path) && !path.endsWith(".prisma"))
      sources.set(
        path,
        ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true),
      );
  const paths = [...sources.keys()],
    names = new Set(paths);
  const checker = compiler(sources, names),
    links: Link[] = [];
  const files = paths.map((path) => {
    const source = sources.get(path)!;
    const info = parse(source, checker);
    const missed: string[] = [],
      assets: string[] = [],
      external: string[] = [];
    for (const { spec, line } of info.imports) {
      const to = resolvePath(path, spec.split("?")[0], names);
      if (to) links.push({ from: path, to, line, spec });
      else if (
        /\.(?:css|s[ac]ss|less|svg|webp|png|jpg|json|woff2?)(?:\?|$)/i.test(
          spec,
        )
      )
        assets.push(spec);
      else if (spec.startsWith(".")) missed.push(spec);
      else external.push(spec);
    }
    return { path, text: source.text, ...info, assets, missed, external };
  });
  const forward = adjacency(paths, links),
    back = adjacency(paths, links, true);
  return { files, links, forward, back, schema, cycles: cycles(forward) };
}
export type Report = ReturnType<typeof analyze>;
