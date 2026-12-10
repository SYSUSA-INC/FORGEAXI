/**
 * BL-STAB-15 part 6 — which server actions wait on an AI call.
 *
 * A static call graph over `src/`: every top-level function, the
 * functions it calls (resolved through imports, `@/` paths, re-exports
 * and `(await import("…")).fn()`), and from that, which functions reach
 * one of the AI gateway's calls in `src/lib/ai.ts` (`complete`,
 * `completeForTenant`, `completeStructuredForTenant`). Work handed to
 * `runInBackground` (or `after` / `waitUntil`) or started with `void` is
 * not waited on, so it is not followed: that is how a background job
 * starts. Name-level only (no types): a method call on an object is not
 * followed, which is fine because the gateway is called by name.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const AI_MODULE = "src/lib/ai.ts";
const AI_ROOTS = new Set(["complete", "completeForTenant", "completeStructuredForTenant"].map((n) => `${AI_MODULE}#${n}`));
/** Calls whose function arguments run after the response, not awaited by it. */
const DETACHED = new Set(["runInBackground", "after", "waitUntil"]);

type FileInfo = {
  path: string;
  directive: "use server" | "use client" | null;
  /** local name → "file#export" or "ns:file" for a namespace import. */
  imports: Map<string, string>;
  /** export name → "file#name" (own functions and re-exports). */
  exports: Map<string, string>;
  /** `export * from` targets. */
  star: string[];
  /** own top-level functions: name → node. */
  functions: Map<string, ts.Node>;
  exportedFunctions: Set<string>;
};

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts")) out.push(p);
  }
  return out;
}

function resolveModule(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(join(ROOT, from)), spec);
  else return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(c) && statSync(c).isFile()) return relative(ROOT, c);
  }
  return null;
}

function directiveOf(sf: ts.SourceFile): FileInfo["directive"] {
  const first = sf.statements[0];
  if (first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression)) {
    const v = first.expression.text;
    if (v === "use server" || v === "use client") return v;
  }
  return null;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return !!(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === kind));
}

function parseFile(path: string): { info: FileInfo; sf: ts.SourceFile } {
  const sf = ts.createSourceFile(path, readFileSync(join(ROOT, path), "utf8"), ts.ScriptTarget.Latest, true, path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const info: FileInfo = { path, directive: directiveOf(sf), imports: new Map(), exports: new Map(), star: [], functions: new Map(), exportedFunctions: new Set() };
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && st.importClause && !st.importClause.isTypeOnly) {
      const mod = resolveModule(path, st.moduleSpecifier.text);
      if (!mod) continue;
      const clause = st.importClause;
      if (clause.name) info.imports.set(clause.name.text, `${mod}#default`);
      const nb = clause.namedBindings;
      if (nb && ts.isNamespaceImport(nb)) info.imports.set(nb.name.text, `ns:${mod}`);
      if (nb && ts.isNamedImports(nb)) for (const el of nb.elements) if (!el.isTypeOnly) info.imports.set(el.name.text, `${mod}#${(el.propertyName ?? el.name).text}`);
    } else if (ts.isExportDeclaration(st) && !st.isTypeOnly) {
      const mod = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? resolveModule(path, st.moduleSpecifier.text) : null;
      if (!st.exportClause) {
        if (mod) info.star.push(mod);
      } else if (ts.isNamedExports(st.exportClause)) {
        for (const el of st.exportClause.elements) {
          const local = (el.propertyName ?? el.name).text;
          info.exports.set(el.name.text, mod ? `${mod}#${local}` : `local:${local}`);
        }
      }
    } else if (ts.isFunctionDeclaration(st) && st.name && st.body) {
      info.functions.set(st.name.text, st);
      if (hasModifier(st, ts.SyntaxKind.ExportKeyword)) {
        info.exportedFunctions.add(st.name.text);
        info.exports.set(hasModifier(st, ts.SyntaxKind.DefaultKeyword) ? "default" : st.name.text, `${path}#${st.name.text}`);
      }
    } else if (ts.isVariableStatement(st)) {
      const exported = hasModifier(st, ts.SyntaxKind.ExportKeyword);
      for (const d of st.declarationList.declarations) {
        if (!ts.isIdentifier(d.name) || !d.initializer) continue;
        let init: ts.Expression = d.initializer;
        while (ts.isAsExpression(init) || ts.isParenthesizedExpression(init) || ts.isSatisfiesExpression(init)) init = init.expression;
        if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
          info.functions.set(d.name.text, init);
          if (exported) {
            info.exportedFunctions.add(d.name.text);
            info.exports.set(d.name.text, `${path}#${d.name.text}`);
          }
        }
      }
    }
  }
  return { info, sf };
}

export type AiReach = {
  /** Server-action key ("file#name") → one AI path, for the message. */
  actions: Map<string, string[]>;
  files: Map<string, FileInfo>;
  importers: Map<string, string[]>;
};

export function analyseAiReach(): AiReach {
  const files = new Map<string, FileInfo>();
  const nodes = new Map<string, ts.Node>();
  for (const abs of walk(SRC)) {
    const { info } = parseFile(relative(ROOT, abs));
    files.set(info.path, info);
    for (const [name, node] of info.functions) nodes.set(`${info.path}#${name}`, node);
  }

  // "file#export" → the function it names, following re-exports.
  const canon = (key: string, seen = new Set<string>()): string | null => {
    if (seen.has(key)) return null;
    seen.add(key);
    const [file, name] = key.split("#") as [string, string];
    const info = files.get(file);
    if (!info) return null;
    if (info.functions.has(name) && (info.exportedFunctions.has(name) || info.exports.get(name) === `${file}#${name}`)) return `${file}#${name}`;
    const ex = info.exports.get(name);
    if (ex?.startsWith("local:")) return info.functions.has(ex.slice(6)) ? `${file}#${ex.slice(6)}` : null;
    if (ex && ex !== key) return canon(ex, seen);
    for (const s of info.star) {
      const hit = canon(`${s}#${name}`, seen);
      if (hit) return hit;
    }
    return null;
  };

  const callees = new Map<string, Set<string>>();
  for (const [key, node] of nodes) {
    const file = key.split("#")[0]!;
    const info = files.get(file)!;
    const out = new Set<string>();
    const byName = (name: string): string | null => {
      if (info.functions.has(name)) return `${file}#${name}`;
      const imp = info.imports.get(name);
      if (imp && !imp.startsWith("ns:")) return canon(imp);
      return null;
    };
    const visit = (n: ts.Node): void => {
      if (ts.isVoidExpression(n)) return;
      if (ts.isCallExpression(n)) {
        const callee = n.expression;
        let target: string | null = null;
        let calleeName = "";
        if (ts.isIdentifier(callee)) {
          calleeName = callee.text;
          target = byName(callee.text);
        } else if (ts.isPropertyAccessExpression(callee)) {
          calleeName = callee.name.text;
          let obj: ts.Expression = callee.expression;
          while (ts.isParenthesizedExpression(obj)) obj = obj.expression;
          if (ts.isIdentifier(obj)) {
            const imp = info.imports.get(obj.text);
            if (imp?.startsWith("ns:")) target = canon(`${imp.slice(3)}#${callee.name.text}`);
          } else if (ts.isAwaitExpression(obj) && ts.isCallExpression(obj.expression) && obj.expression.expression.kind === ts.SyntaxKind.ImportKeyword) {
            const spec = obj.expression.arguments[0];
            const mod = spec && ts.isStringLiteral(spec) ? resolveModule(file, spec.text) : null;
            if (mod) target = canon(`${mod}#${callee.name.text}`);
          }
        }
        if (target) out.add(target);
        if (DETACHED.has(calleeName)) {
          // Its function arguments run after the response: not followed.
          ts.forEachChild(callee, visit);
          for (const a of n.arguments) if (!ts.isArrowFunction(a) && !ts.isFunctionExpression(a)) visit(a);
          return;
        }
      }
      if (ts.isIdentifier(n) && !ts.isCallExpression(n.parent)) {
        // A function passed by reference (`.then(fn)`, `map(fn)`) is called too.
        const ref = n.parent && (ts.isCallExpression(n.parent) || ts.isArrayLiteralExpression(n.parent)) ? byName(n.text) : null;
        if (ref) out.add(ref);
      }
      ts.forEachChild(n, visit);
    };
    const body = (node as ts.FunctionLikeDeclaration).body;
    if (body) visit(body);
    callees.set(key, out);
  }

  // Fixpoint: the path to an AI call from each function that has one.
  const path = new Map<string, string[]>();
  for (const r of AI_ROOTS) path.set(r, [r]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [key, outs] of callees) {
      if (path.has(key)) continue;
      for (const c of outs) {
        const p = path.get(c);
        if (p) {
          path.set(key, [key, ...p]);
          changed = true;
          break;
        }
      }
    }
  }

  // Who imports each "file#name" (to tell a button's action from a route's).
  const importers = new Map<string, string[]>();
  for (const info of files.values()) {
    for (const target of info.imports.values()) {
      if (target.startsWith("ns:")) continue;
      const c = canon(target);
      if (!c) continue;
      importers.set(c, [...(importers.get(c) ?? []), info.path]);
    }
  }

  const actions = new Map<string, string[]>();
  for (const info of files.values()) {
    if (info.directive !== "use server") continue;
    for (const name of info.exportedFunctions) {
      const key = `${info.path}#${name}`;
      const p = path.get(key);
      if (p) actions.set(key, p);
    }
  }
  return { actions, files, importers };
}

/** A route handler (a `route.ts` under `app`) asks with a plain request; anything else is a button or a form. */
export function isRouteFile(path: string): boolean {
  return /(^|\/)route\.tsx?$/.test(path);
}

/**
 * The screens that call a server action: every file importing it except
 * route handlers (a plain request), other server-action files (their own
 * actions are checked themselves) and tests.
 */
export function screensCalling(reach: AiReach, key: string): string[] {
  return (reach.importers.get(key) ?? []).filter((f) => !f.startsWith("tests/") && !isRouteFile(f) && reach.files.get(f)?.directive !== "use server");
}
