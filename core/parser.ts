import ts from "typescript";
export function parse(source: ts.SourceFile, checker: ts.TypeChecker) {
  const imports: { spec: string; line: number }[] = [],
    symbols: { name: string; line: number; kind: string; exported: boolean }[] =
      [],
    calls: {
      name: string;
      line: number;
      target: string;
      definition: number;
    }[] = [],
    routes: { verb: string; path: string; line: number; handlers: string[] }[] =
      [];
  let dynamic = 0,
    branches = 0;
  const line = (node: ts.Node) =>
    source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const mod = checker.getSymbolAtLocation(source);
  const exported = new Set(
    mod ? checker.getExportsOfModule(mod).map((s) => s.name) : [],
  );
  function visit(n: ts.Node) {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
      if (n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier))
        imports.push({ spec: n.moduleSpecifier.text, line: line(n) });
    }
    if (
      ts.isIfStatement(n) ||
      ts.isConditionalExpression(n) ||
      ts.isCaseClause(n) ||
      ts.isForStatement(n) ||
      ts.isWhileStatement(n) ||
      ts.isCatchClause(n)
    )
      branches++;
    if (
      (ts.isFunctionDeclaration(n) ||
        ts.isClassDeclaration(n) ||
        ts.isTypeAliasDeclaration(n) ||
        ts.isInterfaceDeclaration(n) ||
        ts.isEnumDeclaration(n) ||
        ts.isVariableDeclaration(n) ||
        ts.isMethodDeclaration(n)) &&
      n.name
    ) {
      const name = n.name.getText(source);
      symbols.push({
        name,
        line: line(n),
        kind: ts.SyntaxKind[n.kind].replace("Declaration", ""),
        exported: exported.has(name),
      });
    }
    if (ts.isCallExpression(n)) {
      const expr = n.expression,
        a = n.arguments[0];
      if (
        expr.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(expr) && expr.text === "require")
      ) {
        if (a && ts.isStringLiteralLike(a))
          imports.push({ spec: a.text, line: line(n) });
        else dynamic++;
      } else {
        if (
          ts.isPropertyAccessExpression(expr) &&
          /^(router|app|server)$/.test(expr.expression.getText(source)) &&
          /^(get|post|put|patch|delete)$/.test(expr.name.text) &&
          a &&
          ts.isStringLiteralLike(a)
        ) {
          routes.push({
            verb: expr.name.text.toUpperCase(),
            path: a.text,
            line: line(n),
            handlers: n.arguments
              .slice(1)
              .map((h) => h.getText(source).slice(0, 60)),
          });
        }
        let symbol = checker.getSymbolAtLocation(
          ts.isPropertyAccessExpression(expr) ? expr.name : expr,
        );
        if (symbol && symbol.flags & ts.SymbolFlags.Alias)
          symbol = checker.getAliasedSymbol(symbol);
        const def = symbol?.valueDeclaration;
        if (def) {
          const file = def.getSourceFile();
          calls.push({
            name: expr.getText(source).slice(0, 70),
            line: line(n),
            target: file.fileName,
            definition:
              file.getLineAndCharacterOfPosition(def.getStart(file)).line + 1,
          });
        }
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(source);
  return {
    imports,
    symbols,
    calls,
    routes,
    dynamic,
    branches,
    exports: exported.size,
    lines: source.getLineStarts().length,
  };
}
