export function models(text: string) {
  const result = [
    ...text
      .replace(/\/\/[^\n]*/g, "")
      .matchAll(/\bmodel\s+(\w+)\s*\{([^}]*)\}/g),
  ];
  return result.map((match) => {
    const [, name, body] = match;
    return {
      line: match.input.slice(0, match.index).split("\n").length,
      name,
      fields: body.split("\n").flatMap((line) => {
        const f = line.trim().match(/^(\w+)\s+([\w?\[\]]+)(.*)/);
        if (!f) return [];
        return [
          {
            name: f[1],
            type: f[2],
            id: /@id\b/.test(f[3]),
            relation: result.some((m) => m[1] === f[2].replace(/\W/g, "")),
          },
        ];
      }),
    };
  });
}
