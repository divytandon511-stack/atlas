export type Link = { from: string; to: string; line: number; spec: string };
export function adjacency(paths: string[], links: Link[], reverse = false) {
  const map = new Map(paths.map((p) => [p, new Set<string>()]));
  for (const { from, to } of links)
    map.get(reverse ? to : from)?.add(reverse ? from : to);
  return map;
}
export function distances(start: string, adj: ReturnType<typeof adjacency>) {
  const result = new Map([[start, 0]]);
  for (const [path, d] of result)
    for (const next of adj.get(path) ?? [])
      if (!result.has(next)) result.set(next, d + 1);
  return result;
}
export function cycles(adj: ReturnType<typeof adjacency>) {
  const order = new Map<string, number>(),
    low = new Map<string, number>(),
    active = new Set<string>(),
    stack: string[] = [],
    groups: string[][] = [];
  function visit(v: string) {
    const i = order.size;
    order.set(v, i);
    low.set(v, i);
    stack.push(v);
    active.add(v);
    for (const w of adj.get(v) ?? []) {
      if (!order.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (active.has(w))
        low.set(v, Math.min(low.get(v)!, order.get(w)!));
    }
    if (low.get(v) === i) {
      const group: string[] = [];
      do {
        const w = stack.pop()!;
        active.delete(w);
        group.push(w);
      } while (group.at(-1) !== v);
      if (group.length > 1 || adj.get(v)?.has(v)) groups.push(group);
    }
  }
  for (const key of adj.keys()) if (!order.has(key)) visit(key);
  return groups;
}
