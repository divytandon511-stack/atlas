import { candidates } from "./dynamic.ts";
import ts from "typescript";
type Step = {
  name: string;
  target: string;
  line: number;
  depth: number;
  resolved: boolean;
};
export function parse(source: ts.SourceFile, checker?: ts.TypeChecker) {
  const imports: { spec: string; line: number; inferred?: boolean }[] = [],
    symbols: { name: string; line: number; kind: string; exported: boolean }[] =
      [],
    calls: {
      name: string;
      line: number;
      target: string;
      definition: number;
    }[] = [],
    routes: {
      verb: string;
      path: string;
      line: number;
      handlers: string[];
      journeys: Step[][];
    }[] = [];
  const unknownLines: number[] = [];
  let dynamic = 0,
    branches = 0;
  const line = (node: ts.Node) =>
    source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const mod = checker?.getSymbolAtLocation(source);
  const exported = new Set(
    mod && checker ? checker.getExportsOfModule(mod).map((s) => s.name) : [],
  );
  function definition(expr: ts.Node) {
    if (!checker) return;
    let sym = checker.getSymbolAtLocation(
      ts.isPropertyAccessExpression(expr) ? expr.name : expr,
    );
    if (sym && sym.flags & ts.SymbolFlags.Alias)
      sym = checker.getAliasedSymbol(sym);
    return sym?.valueDeclaration;
  }
  function journey(handler: ts.Expression) {
    const steps: Step[] = [],
      seen = new Set<ts.Node>();
    function walk(expr: ts.Expression, depth: number) {
      if (depth > 6 || steps.length >= 60) return;
      const def =
        ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)
          ? expr
          : definition(expr);
      const origin = def ?? expr;
      const file = origin.getSourceFile();
      const callable =
        def && ts.isVariableDeclaration(def) ? def.initializer : def;
      const body =
        callable && ts.isFunctionLike(callable) && "body" in callable
          ? callable.body
          : undefined;
      steps.push({
        name: expr.getText().slice(0, 70),
        target: file.fileName,
        line:
          file.getLineAndCharacterOfPosition(origin.getStart(file)).line + 1,
        depth,
        resolved: !!body,
      });
      if (!body || seen.has(body)) return;
      seen.add(body);
      function scan(n: ts.Node) {
        if (ts.isFunctionLike(n) || steps.length >= 60) return;
        if (ts.isCallExpression(n)) walk(n.expression, depth + 1);
        ts.forEachChild(n, scan);
      }
      scan(body);
    }
    walk(handler, 0);
    return steps;
  }
  function visit(n: ts.Node) {
    if (ts.isNewExpression(n) && n.expression.getText(source) === "Worker") {
      const url = n.arguments?.[0];
      if (
        url &&
        ts.isNewExpression(url) &&
        url.expression.getText(source) === "URL"
      ) {
        const path = url.arguments?.[0];
        if (path && ts.isStringLiteralLike(path))
          imports.push({ spec: path.text, line: line(path) });
      }
    }

    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
      if (n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier))
        imports.push({
          spec: n.moduleSpecifier.text,
          line: line(n.moduleSpecifier),
        });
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
      n.name &&
      (checker || symbols.length < 50)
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
          imports.push({ spec: a.text, line: line(a) });
        else {
          const choices = a ? candidates(a, checker) : [];
          if (!choices.length) {
            dynamic++;
            unknownLines.push(line(n));
          }
          for (const spec of choices)
            imports.push({ spec, line: line(a), inferred: true });
        }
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
            journeys: n.arguments.slice(1).map(journey),
            handlers: n.arguments
              .slice(1)
              .map((h) => h.getText(source).slice(0, 60)),
          });
        }
        const def = definition(expr);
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
    unknownLines,
    branches,
    exports: exported.size,
    lines: source.getLineStarts().length,
  };
}
