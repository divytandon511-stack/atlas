export type Link = {
  from: string;
  to: string;
  line: number;
  spec: string;
  inferred?: boolean;
};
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
  function enter(v: string) {
    const i = order.size;
    order.set(v, i);
    low.set(v, i);
    stack.push(v);
    active.add(v);
    return { v, children: (adj.get(v) ?? new Set<string>()).values() };
  }
  for (const key of adj.keys()) {
    if (order.has(key)) continue;
    const frames = [enter(key)];
    while (frames.length) {
      const { v, children } = frames.at(-1)!;
      const next = children.next();
      if (!next.done) {
        const w = next.value;
        if (!order.has(w)) frames.push(enter(w));
        else if (active.has(w))
          low.set(v, Math.min(low.get(v)!, order.get(w)!));
        continue;
      }
      frames.pop();
      const parent = frames.at(-1);
      if (parent) low.set(parent.v, Math.min(low.get(parent.v)!, low.get(v)!));
      if (low.get(v) === order.get(v)) {
        const group: string[] = [];
        do {
          const w = stack.pop()!;
          active.delete(w);
          group.push(w);
        } while (group.at(-1) !== v);
        if (group.length > 1 || adj.get(v)?.has(v)) groups.push(group);
      }
    }
  }
  return groups;
}
