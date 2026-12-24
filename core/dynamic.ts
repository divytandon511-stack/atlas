import ts from "typescript";

// Resolve a finite set of possible strings without executing workspace code.
export function candidates(node: ts.Expression, checker?: ts.TypeChecker) {
  let fuel = 96;
  const bounded = (values: string[]) =>
    values.length > 16 || values.some((v) => v.length > 2048)
      ? []
      : [...new Set(values)];
  function combine(a: string[], b: string[]) {
    if (!a.length || !b.length || a.length * b.length > 16) return [];
    return bounded(a.flatMap((x) => b.map((y) => x + y)));
  }
  function walk(n: ts.Expression): string[] {
    if (--fuel < 0) return [];
    if (ts.isStringLiteralLike(n)) return bounded([n.text]);
    if (
      ts.isParenthesizedExpression(n) ||
      ts.isAsExpression(n) ||
      ts.isSatisfiesExpression(n) ||
      ts.isNonNullExpression(n)
    )
      return walk(n.expression);
    if (ts.isConditionalExpression(n)) {
      const a = walk(n.whenTrue),
        b = walk(n.whenFalse);
      return a.length && b.length ? bounded([...a, ...b]) : [];
    }
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind === ts.SyntaxKind.PlusToken
    )
      return combine(walk(n.left), walk(n.right));
    if (ts.isTemplateExpression(n)) {
      let parts = bounded([n.head.text]);
      for (const span of n.templateSpans) {
        parts = combine(
          combine(parts, walk(span.expression)),
          bounded([span.literal.text]),
        );
        if (!parts.length) break;
      }
      return parts;
    }
    if (checker && ts.isIdentifier(n)) {
      const decl = checker.getSymbolAtLocation(n)?.valueDeclaration;
      if (
        decl &&
        ts.isVariableDeclaration(decl) &&
        ts.isIdentifier(decl.name) &&
        decl.initializer &&
        decl.getSourceFile() === node.getSourceFile() &&
        decl.end < n.pos &&
        ts.isVariableDeclarationList(decl.parent) &&
        decl.parent.flags & ts.NodeFlags.Const
      )
        return walk(decl.initializer);
    }
    return [];
  }
  return walk(node);
}
