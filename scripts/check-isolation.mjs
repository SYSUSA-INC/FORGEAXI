#!/usr/bin/env node
/**
 * Multi-tenant isolation check — static analyzer.
 *
 * BL-19 acceptance criterion: "CI fails if any new server action
 * lacks the isolation assertion." This script enforces it without
 * needing a runtime test framework. It catches the regression class
 * where a developer adds code that queries a tenant-scoped table
 * without scoping by `organizationId`.
 *
 * Surfaces (BL-TENANT-AUDIT follow-up widened the original
 * server-action-only check, because most DB reads now live in
 * server-only libs and API routes the first version never saw):
 *
 *   A. Server actions — every "use server" file under src/; each
 *      exported async function that touches a tenant-scoped table must
 *      call an auth gate AND reference `organizationId`.
 *   B. API route handlers — src/app/api/** /route.ts; same rule as A.
 *      Handlers gated by the cron bearer secret (`CRON_SECRET`, checked
 *      by `verifyCronAuth` in src/lib/cron-auth.ts) are
 *      cross-tenant by design and are exempt from the org reference;
 *      they are counted and printed so the exemption stays visible.
 *   C. Server-only libs — every module under src/lib that imports
 *      "@/db"; each exported async function that touches a tenant-scoped
 *      table must reference `organizationId` (or `organization_id` in
 *      raw SQL). No gate requirement: libs are called by gated code,
 *      but they must still take and apply the tenant.
 *   D. pgvector statements — every `<=>` / `<->` must sit inside a
 *      sql`` template that filters `organization_id`. The IVFFlat index
 *      is on the embedding alone, so a missing filter silently scans
 *      every tenant.
 *   H. Raw SQL writes (part 2c-3, T-4) — every sql`` INSERT / UPDATE /
 *      DELETE naming a tenant-scoped table must name organization_id,
 *      or say why not in an `isolation:` comment. Aliases of tenant
 *      tables (`alias(t, "x")`) are watched as the table in every rule.
 *
 * Pipeline:
 *   1. Parse every drizzle/*.sql migration to derive the set of
 *      tenant-scoped tables (those with an `organization_id` column).
 *   2. Map each scoped SQL table to its Drizzle TypeScript identifier
 *      (read from src/db/schema.ts).
 *   3. Walk each surface and check every exported async function that
 *      reads/writes a scoped table (`.from(X)`, `.insert(X)`,
 *      `.update(X)`, `.delete(X)` where X is a scoped identifier).
 *   4. Violations are reported. CI fails non-zero.
 *
 * Allow-list:
 *   .isolation-allow.json maps "file:functionName" → "reason". Used
 *   for legitimately cross-tenant code (super-admin platform ops,
 *   token-scoped public surfaces, reference-data lookups, etc.). Every
 *   allow-listed entry MUST have a documented reason.
 *
 * Exit codes:
 *   0 — clean
 *   1 — violations found
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename } from "node:path";

const REPO_ROOT = process.cwd();
const MIGRATIONS_DIR = join(REPO_ROOT, "drizzle");
const SCHEMA_FILE = join(REPO_ROOT, "src/db/schema.ts");
const SRC_DIR = join(REPO_ROOT, "src");
const API_DIR = join(REPO_ROOT, "src/app/api");
const LIB_DIR = join(REPO_ROOT, "src/lib");
const ALLOW_LIST_FILE = join(REPO_ROOT, ".isolation-allow.json");

const AUTH_GATES = [
  "requireAuth",
  "requireCurrentOrg",
  "requireOrgAdmin",
  "requireOrgMember",
  "requireSuperadmin",
  "requireApiTenant",
];

// ── step 1: which SQL tables are tenant-scoped? ─────────────────────

/**
 * Returns the set of SQL table names that contain an organization_id
 * column. Derived from the migrations rather than hard-coded so the
 * check stays accurate as the schema evolves.
 */
function deriveScopedTableNames() {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const scoped = new Set();
  for (const f of files) {
    const sql = readFileSync(join(MIGRATIONS_DIR, f), "utf-8");
    // Match each CREATE TABLE "name" ( ... ); block. The body is
    // everything until the matching closing paren at column 0.
    // Crude but adequate for canonical Drizzle-generated migrations.
    const createRe = /CREATE TABLE\s+(IF NOT EXISTS\s+)?"([^"]+)"\s*\(([\s\S]+?)\n\)\s*;/gi;
    let m;
    while ((m = createRe.exec(sql)) !== null) {
      const tableName = m[2];
      const body = m[3];
      if (/"organization_id"/.test(body)) {
        scoped.add(tableName);
      }
    }
    // Also: a later migration could add organization_id via ALTER.
    // `IF NOT EXISTS` allowed (part 2d-1: the child tables gain it so);
    // [^;]*? keeps the match inside one statement.
    const alterRe =
      /ALTER TABLE\s+(?:IF EXISTS\s+)?"([^"]+)"[^;]*?ADD COLUMN\s+(?:IF NOT EXISTS\s+)?"organization_id"/gi;
    let mm;
    while ((mm = alterRe.exec(sql)) !== null) {
      scoped.add(mm[1]);
    }
  }
  // Auth/system tables are exempt — they're scoped by user, not org.
  for (const t of [
    "user",
    "account",
    "session",
    "verificationToken",
    "_forge_migration",
    "rate_limit_counter",
    "platform_setting",
  ]) {
    scoped.delete(t);
  }
  return scoped;
}

// ── step 2: SQL table → Drizzle const name ──────────────────────────

/**
 * Reads src/db/schema.ts and builds a map from SQL table name (the
 * pgTable() first argument) to the exported TS const name.
 */
function buildTableConstMap() {
  const src = readFileSync(SCHEMA_FILE, "utf-8");
  const map = new Map();
  const re =
    /export const (\w+)\s*=\s*pgTable\s*\(\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    map.set(m[2], m[1]);
  }
  return map;
}

// ── step 3: walk the surfaces ───────────────────────────────────────

function walkFiles(dir, predicate) {
  const out = [];
  function walk(d) {
    let entries;
    try {
      entries = readdirSync(d);
    } catch {
      return;
    }
    for (const entry of entries) {
      const p = join(d, entry);
      const st = statSync(p);
      if (st.isDirectory()) {
        if (entry === "node_modules" || entry.startsWith(".")) continue;
        walk(p);
      } else if (
        (p.endsWith(".ts") || p.endsWith(".tsx")) &&
        !p.endsWith(".d.ts")
      ) {
        if (predicate(p)) out.push(p);
      }
    }
  }
  walk(dir);
  return out;
}

/** Surface A: files that start with "use server". */
function listServerActionFiles() {
  return walkFiles(SRC_DIR, (p) => {
    const head = readFileSync(p, "utf-8").slice(0, 200);
    return /^\s*"use server"|^\s*'use server'/m.test(head);
  });
}

/** Surface B: App Router route handlers. */
function listRouteFiles() {
  return walkFiles(API_DIR, (p) => basename(p) === "route.ts");
}

/** Surface C: lib modules that talk to the database. */
function listDbLibFiles() {
  return walkFiles(LIB_DIR, (p) => /from\s+"@\/db"/.test(readFileSync(p, "utf-8")));
}

/**
 * Splits a file's source into top-level async functions with their
 * bodies, by walking braces. Returns [{ name, body, line, exported }].
 * Exported functions get every rule; non-exported helpers only get the
 * write rule (they are reached through a gated export, but a write by
 * bare id is a write by bare id wherever it lives). Not a real parser —
 * relies on canonical formatting where `async function name(...) {`
 * starts its own line.
 */
function extractExportedFunctions(src) {
  const out = [];
  const lines = src.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(/^(export\s+)?async\s+function\s+(\w+)/);
    if (!m) continue;
    const exported = Boolean(m[1]);
    const name = m[2];
    // Find the opening brace of the function body: past the parameter
    // list (parentheses matched, so an object type in the parameters is
    // not taken for the body — part 2d-1) and the return type (braces
    // inside `<...>`).
    const fnStart = lines.slice(0, i).join("\n").length + (i > 0 ? 1 : 0);
    const open = src.indexOf("(", fnStart);
    if (open === -1) continue;
    let k = matchParen(src, open);
    let angle = 0;
    for (; k < src.length; k++) {
      const ch = src[k];
      if (ch === "<") angle++;
      else if (ch === ">" && src[k - 1] !== "=") angle--;
      else if (ch === "{" && angle <= 0) break;
    }
    if (k >= src.length) continue;
    const braceLine = src.slice(0, k).split("\n").length - 1;
    let depth = 0;
    let started = false;
    const bodyLines = [];
    for (let j = braceLine; j < lines.length; j++) {
      const l = j === braceLine ? lines[j].slice(k - (src.lastIndexOf("\n", k - 1) + 1)) : lines[j];
      for (const ch of l) {
        if (ch === "{") {
          depth++;
          started = true;
        } else if (ch === "}") depth--;
      }
      bodyLines.push(l);
      if (started && depth === 0) break;
    }
    out.push({
      name,
      body: bodyLines.join("\n"),
      line: i + 1,
      bodyStartLine: braceLine + 1,
      exported,
    });
  }
  return out;
}

// ── step 4: violations ──────────────────────────────────────────────

/** Allow-list keys that still excuse a finding this run; any other key is stale (T-1). */
const USED_ALLOW_KEYS = new Set();

function loadAllowList() {
  try {
    const raw = readFileSync(ALLOW_LIST_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed;
  } catch {
    return {};
  }
}

function touchedScopedTables(body, scopedConsts) {
  const touched = [];
  for (const c of scopedConsts) {
    // Look for any of: .from(c) .insert(c) .update(c) .delete(c)
    // Use word boundary so `companies` doesn't match `companies2`.
    const re = new RegExp(`\\.(from|insert|update|delete)\\(\\s*${c}\\b`);
    if (re.test(body)) touched.push(c);
  }
  return touched;
}

/**
 * T-4 (BL-TENANT-AUDIT 2026-12 part 2c-3) — `alias(tenantTable, "x")`
 * makes a second name for a tenant table; `.from(x)` is the same read.
 * The file's aliases of tenant tables join the watched names for that
 * file, so every rule sees them (and asks for `x.organizationId`).
 */
function withAliases(src, scopedConsts) {
  const re = /\b(?:const|let)\s+(\w+)\s*=\s*alias\(\s*(\w+)\s*,/g;
  let out = scopedConsts;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (!scopedConsts.has(m[2])) continue;
    if (out === scopedConsts) out = new Set(scopedConsts);
    out.add(m[1]);
  }
  return out;
}

function hasAuthGate(body) {
  return AUTH_GATES.some((g) => new RegExp(`\\b${g}\\s*\\(`).test(body));
}

function hasOrgRef(body) {
  return /\borganizationId\b|\borganization_id\b/.test(body);
}

/** Index just past the matching close paren for the "(" at `openIdx`. */
function matchParen(src, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return src.length;
}

/** Index of the ";" that ends the statement containing `from`, at depth 0. */
function statementEnd(src, from) {
  let depth = 0;
  for (let i = from; i < src.length; i++) {
    const ch = src[i];
    if (ch === "(" || ch === "{" || ch === "[") depth++;
    else if (ch === ")" || ch === "}" || ch === "]") depth--;
    else if (ch === ";" && depth <= 0) return i;
  }
  return src.length;
}

/**
 * Rule E — every UPDATE / DELETE on a tenant-scoped table must carry
 * the organization filter in its own WHERE clause. The body-level
 * check accepts "organizationId appears somewhere in the function",
 * which lets the classic slip through: verify the parent by org, then
 * write the child by bare id. Writes are where a slip becomes another
 * tenant's data loss, so they get the strict rule.
 */
function checkWriteStatements(fn, scopedConsts) {
  const problems = [];
  const body = fn.body;
  const lineOf = (idx) => fn.bodyStartLine + (body.slice(0, idx).match(/\n/g) ?? []).length;
  for (const c of scopedConsts) {
    const re = new RegExp(`\\.(update|delete)\\(\\s*${c}\\b\\s*\\)`, "g");
    let m;
    while ((m = re.exec(body)) !== null) {
      const stmt = body.slice(m.index, statementEnd(body, m.index));
      const whereIdx = stmt.indexOf(".where(");
      if (whereIdx === -1) {
        problems.push({ line: lineOf(m.index), text: `${m[1]}(${c}) has no .where() clause` });
        continue;
      }
      const open = whereIdx + ".where".length;
      const whereArg = stmt.slice(open, matchParen(stmt, open));
      if (!hasOrgRef(whereArg)) {
        problems.push({ line: lineOf(m.index), text: `${m[1]}(${c}).where(...) lacks organizationId` });
      }
    }
  }
  return problems;
}

/**
 * Checks one surface. `mode` decides the rule:
 *   "action" / "route" — gate + org reference (cron handlers exempt from org ref)
 *   "lib"              — org reference only
 */
function checkSurface(files, scopedConsts, allowList, mode) {
  const violations = [];
  let fnCount = 0;
  let touching = 0;
  let cronExempt = 0;

  for (const file of files) {
    const src = readFileSync(file, "utf-8");
    const relativeFile = file.slice(REPO_ROOT.length + 1);
    const consts = withAliases(src, scopedConsts);
    for (const fn of extractExportedFunctions(src)) {
      if (fn.exported) fnCount++;
      const allowKey = `${relativeFile}:${fn.name}`;
      if (allowList[allowKey]) {
        // An entry counts as used only while it still excuses something (BL-TENANT-AUDIT 2026-12, T-1).
        const would = checkFunction(fn, relativeFile, consts, mode);
        if (would.violations.length > 0) USED_ALLOW_KEYS.add(allowKey);
        continue;
      }
      const res = checkFunction(fn, relativeFile, consts, mode);
      violations.push(...res.violations);
      if (res.touching) touching++;
      if (res.cronExempt) cronExempt++;
    }
  }
  return { violations, fnCount, touching, cronExempt };
}

/** Every rule for one function; returns what it would report, without the allow-list. */
function checkFunction(fn, relativeFile, scopedConsts, mode) {
  const violations = [];
  {
    {
      const tables = touchedScopedTables(fn.body, scopedConsts);
      if (tables.length === 0) return { violations, touching: false, cronExempt: false };

      if (!fn.exported) {
        // Helper: write rule only.
        for (const problem of checkWriteStatements(fn, scopedConsts)) {
          violations.push({
            file: relativeFile,
            line: problem.line,
            name: fn.name,
            tables,
            missing: `organizationId in the WHERE of the write — ${problem.text}`,
          });
        }
        return { violations, touching: false, cronExempt: false };
      }

      const isCron = mode === "route" && /\bCRON_SECRET\b|\bverifyCronAuth\(/.test(fn.body);
      if (isCron) return { violations, touching: true, cronExempt: true };

      if (mode !== "lib" && !hasAuthGate(fn.body)) {
        violations.push({
          file: relativeFile,
          line: fn.line,
          name: fn.name,
          tables,
          missing:
            "auth gate (requireCurrentOrg / requireOrgAdmin / requireSuperadmin / requireApiTenant)",
        });
      }
      if (!hasOrgRef(fn.body)) {
        violations.push({
          file: relativeFile,
          line: fn.line,
          name: fn.name,
          tables,
          missing:
            mode === "lib"
              ? "organizationId reference (lib loaders must take and apply the tenant)"
              : "organizationId reference (queries must scope by org)",
        });
      }
      for (const problem of checkWriteStatements(fn, scopedConsts)) {
        violations.push({
          file: relativeFile,
          line: problem.line,
          name: fn.name,
          tables,
          missing: `organizationId in the WHERE of the write — ${problem.text}`,
        });
      }
    }
  }
  return { violations, touching: true, cronExempt: false };
}

/**
 * Surface D: pgvector distance operators. Finds the enclosing sql``
 * template for each `<=>` / `<->` and requires `organization_id` in
 * the same statement.
 */
function findTemplateEnd(src, from) {
  let depth = 0;
  for (let i = from; i < src.length; i++) {
    const ch = src[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "$" && src[i + 1] === "{") {
      depth++;
      i++;
      continue;
    }
    if (ch === "}" && depth > 0) {
      depth--;
      continue;
    }
    if (ch === "`" && depth === 0) return i;
  }
  return src.length;
}

function lineAt(src, idx) {
  return src.slice(0, idx).split("\n").length;
}

/**
 * Surface D: raw SQL that touches embeddings. Every sql`` template that
 * uses a pgvector operator, or names the embedding column inside a
 * SELECT / UPDATE / INSERT / DELETE, must filter organization_id in the
 * same statement. The IVFFlat index is org-blind, and an org-blind
 * UPDATE of an embedding is a cross-tenant write by another name.
 */
function checkVectorStatements(allowList) {
  const violations = [];
  let statements = 0;
  for (const file of walkFiles(SRC_DIR, () => true)) {
    const src = readFileSync(file, "utf-8");
    if (!src.includes("sql`")) continue;
    const relativeFile = file.slice(REPO_ROOT.length + 1);
    let idx = 0;
    while ((idx = src.indexOf("sql`", idx)) !== -1) {
      const at = idx;
      const end = findTemplateEnd(src, idx + 4);
      idx = end + 1;
      const stmt = src.slice(at, end);
      const isVector = /<=>|<->|<#>/.test(stmt);
      const touchesEmbedding =
        /\bembedding\b/.test(stmt) && /\b(select|update|insert|delete)\b/i.test(stmt);
      if (!isVector && !touchesEmbedding) continue;
      statements++;
      const lineNo = lineAt(src, at);
      const lineKey = `${relativeFile}:${lineNo}`;
      const unscoped = !/\borganization_id\b|\borganizationId\b/.test(stmt);
      if (allowList[lineKey]) {
        if (unscoped) USED_ALLOW_KEYS.add(lineKey);
        continue;
      }
      if (unscoped) {
        violations.push({
          file: relativeFile,
          line: lineNo,
          name: isVector ? "<vector statement>" : "<embedding statement>",
          tables: ["embedding"],
          missing:
            "organization_id filter in the same sql`` statement (IVFFlat index and embedding writes are org-blind)",
        });
      }
    }
  }
  return { violations, statements };
}

/**
 * Rule H (BL-TENANT-AUDIT 2026-12 part 2c-3, T-4) — raw SQL writes. A
 * sql`` template that INSERTs into, UPDATEs or DELETEs from a
 * tenant-scoped table (by its SQL name, or interpolated as `${table}`)
 * must name `organization_id` in the same template. The Drizzle rules
 * never see inside a template, so before this rule only embedding
 * writes were checked. A write that is right without it (a cron sweep
 * across every tenant, a row reached by a primary key the same
 * statement just took from an org-scoped row) says why in a comment
 * starting `isolation:` on the line above the template or inside it
 * (`-- isolation:` in the SQL). Files excused in `.isolation-allow.json`
 * are excused here too.
 */
function checkRawWrites(scopedSqlTables, scopedConsts, allowList) {
  const violations = [];
  let statements = 0;
  let explained = 0;
  for (const file of walkFiles(SRC_DIR, () => true)) {
    const raw = readFileSync(file, "utf-8");
    if (!raw.includes("sql`")) continue;
    const relativeFile = file.slice(REPO_ROOT.length + 1);
    const consts = withAliases(raw, scopedConsts);
    const lines = raw.split("\n");
    let idx = 0;
    while ((idx = raw.indexOf("sql`", idx)) !== -1) {
      const at = idx;
      const end = findTemplateEnd(raw, idx + 4);
      idx = end + 1;
      const stmt = raw.slice(at, end);
      const re = /\b(insert\s+into|update|delete\s+from)\s+(?:"(\w+)"|(\w+)|\$\{\s*(\w+)\s*\})/gi;
      const hits = new Set();
      let m;
      while ((m = re.exec(stmt)) !== null) {
        const name = m[2] ?? m[3];
        if (name && scopedSqlTables.has(name)) hits.add(name);
        if (m[4] && consts.has(m[4])) hits.add(m[4]);
      }
      if (hits.size === 0) continue;
      statements++;
      if (/\borganization_id\b|\borganizationId\b/.test(stmt)) continue;
      const lineNo = lineAt(raw, at);
      if (/(\/\/|--)\s*isolation:/.test(stmt) || /\/\/\s*isolation:/.test(lines[lineNo - 2] ?? "")) {
        explained++;
        continue;
      }
      if (fileAllowed(allowList, relativeFile)) continue;
      violations.push({
        file: relativeFile,
        line: lineNo,
        name: "<raw write>",
        tables: [...hits],
        missing: 'organization_id in the same sql`` write, or an "// isolation: <reason>" comment above it',
      });
    }
  }
  return { violations, statements, explained };
}

/** Start of the statement holding `idx`: back to the ";" or block "{" that opens it, skipping nested brackets. */
function statementStart(src, idx) {
  let depth = 0;
  for (let i = idx - 1; i >= 0; i--) {
    const ch = src[i];
    if (ch === ")" || ch === "]" || ch === "}") depth++;
    else if (ch === "(" || ch === "[" || ch === "{") {
      if (depth === 0) {
        if (ch === "{") return i + 1;
      } else depth--;
    } else if (ch === ";" && depth === 0) return i + 1;
  }
  return 0;
}

/**
 * The source with every line comment blanked to spaces (same length, so
 * indices and line numbers still match): a comment's words never satisfy
 * a rule, and a ";" or bracket inside one never cuts a statement short.
 */
function blankComments(src) {
  return src.replace(/(^|[^:"'`])\/\/[^\n]*/g, (m, lead) => lead + " ".repeat(m.length - lead.length));
}

/** Helpers whose WHERE carries a table's organization filter (BL-TENANT-AUDIT 2026-12, C-3). */
const ORG_SCOPING_HELPERS = { memberships: /\bteamMemberWhere\s*\(/ };

/**
 * Rule F (BL-TENANT-AUDIT 2026-12 part 2b, L-3 / L-103 / C-7 / C-12) —
 * every join of a tenant-scoped table must check that table's own
 * organization: in the join condition (`eq(b.organizationId,
 * a.organizationId)`) or in the same statement (`b.organizationId` in
 * the WHERE). Matching on the foreign key alone trusts that the key
 * never points into another environment. The rule runs over every
 * line of the action, route and lib files, not only exported
 * functions, and has no allow-list: the predicate is always correct,
 * cross-tenant superadmin reads included, so the fix is to add it.
 */
function checkJoins(files, scopedConsts) {
  const violations = [];
  let joins = 0;
  for (const file of files) {
    const src = blankComments(readFileSync(file, "utf-8"));
    const relativeFile = file.slice(REPO_ROOT.length + 1);
    for (const c of withAliases(src, scopedConsts)) {
      const re = new RegExp(`\\.(innerJoin|leftJoin|rightJoin|fullJoin)\\(\\s*${c}\\b`, "g");
      let m;
      while ((m = re.exec(src)) !== null) {
        joins++;
        const open = src.indexOf("(", m.index);
        const on = src.slice(open, matchParen(src, open));
        if (hasOrgRef(on)) continue;
        const stmt = src.slice(statementStart(src, m.index), statementEnd(src, m.index));
        if (new RegExp(`\\b${c}\\.organizationId\\b`).test(stmt)) continue;
        if (ORG_SCOPING_HELPERS[c]?.test(stmt)) continue;
        violations.push({
          file: relativeFile,
          line: lineAt(src, m.index),
          name: "<join>",
          tables: [c],
          missing: `${c}.organizationId in the join condition or the statement — .${m[1]}(${c}) matches on the foreign key only`,
        });
      }
    }
  }
  return { violations, joins };
}

/**
 * Rule G (BL-TENANT-AUDIT 2026-12 part 2b, T-3) — the per-statement read
 * rule. Every `.from(t)` of a tenant-scoped table in an action, route or
 * library file must check `t`'s own organization in the same statement
 * (`t.organizationId` / `organization_id`, or a helper that applies it),
 * whatever the rest of the function does: "parent checked first, child
 * read by the parent's id" is one reorder away from a leak. A statement
 * that is correct without it (a cron sweep, a superadmin view, a public
 * token, the caller's own rows) says why in a comment that starts with
 * `isolation:` on the line above the statement or inside it. Functions
 * and files excused in `.isolation-allow.json` are excused here too.
 * Components have their own, equivalent rule (surface E).
 */
function functionRanges(src) {
  return extractExportedFunctions(src).map((fn) => ({
    name: fn.name,
    start: fn.line,
    end: fn.bodyStartLine + fn.body.split("\n").length - 1,
  }));
}

function checkReads(files, scopedConsts, allowList) {
  const violations = [];
  let reads = 0;
  let explained = 0;
  for (const file of files) {
    const relativeFile = file.slice(REPO_ROOT.length + 1);
    if (fileAllowed(allowList, relativeFile)) continue;
    const raw = readFileSync(file, "utf-8");
    const src = blankComments(raw);
    const lines = raw.split("\n");
    const ranges = functionRanges(src);
    for (const c of withAliases(src, scopedConsts)) {
      const re = new RegExp(`\\.from\\(\\s*${c}\\s*\\)`, "g");
      let m;
      while ((m = re.exec(src)) !== null) {
        reads++;
        const startIdx = statementStart(src, m.index);
        const stmt = src.slice(startIdx, statementEnd(src, m.index));
        if (new RegExp(`\\b${c}\\.organizationId\\b`).test(stmt) || /\borganization_id\b/.test(stmt)) continue;
        if (ORG_SCOPING_HELPERS[c]?.test(stmt)) continue;
        const firstLine = lineAt(src, startIdx + (src.slice(startIdx).match(/^\s*/)?.[0].length ?? 0));
        const above = lines[firstLine - 2] ?? "";
        const rawStmt = raw.slice(startIdx, statementEnd(src, m.index));
        if (/\/\/\s*isolation:/.test(rawStmt) || /\/\/\s*isolation:/.test(above)) {
          explained++;
          continue;
        }
        const line = lineAt(src, m.index);
        const fn = ranges.find((r) => line >= r.start && line <= r.end);
        if (fn) {
          const key = `${relativeFile}:${fn.name}`;
          if (allowList[key]) {
            USED_ALLOW_KEYS.add(key);
            continue;
          }
        }
        violations.push({
          file: relativeFile,
          line,
          name: fn?.name ?? "<read>",
          tables: [c],
          missing: `${c}.organizationId in the same statement as .from(${c}), or an "// isolation: <reason>" comment above it`,
        });
      }
    }
  }
  return { violations, reads, explained };
}

/**
 * Surface E: server components — every non-"use client" .tsx under
 * src/app and src/components that imports "@/db". A component that reads
 * a tenant-scoped table must call a gate itself, and every
 * .from() / join of a tenant-scoped table must carry organizationId in
 * the same statement. Function granularity is not enough here: the
 * "parent first, then children by params.id" pattern is one reorder
 * away from a leak, and the statement is the unit that survives a
 * refactor. Superadmin and public token pages are allow-listed by path.
 */
function listComponentFiles() {
  const out = [];
  for (const dir of [join(REPO_ROOT, "src/app"), join(REPO_ROOT, "src/components")]) {
    for (const p of walkFiles(dir, (f) => f.endsWith(".tsx"))) {
      const src = readFileSync(p, "utf-8");
      if (/^\s*["']use client["']/m.test(src.slice(0, 400))) continue;
      if (!/from\s+"@\/db"/.test(src)) continue;
      out.push(p);
    }
  }
  return out;
}

function fileAllowed(allowList, relativeFile) {
  const exact = `${relativeFile}:*`;
  if (allowList[exact]) {
    USED_ALLOW_KEYS.add(exact);
    return true;
  }
  const glob = Object.keys(allowList).find((k) => k.endsWith("/**") && relativeFile.startsWith(k.slice(0, -2)));
  if (glob) USED_ALLOW_KEYS.add(glob);
  return !!glob;
}

function checkComponents(files, scopedConsts, allowList) {
  const violations = [];
  let touching = 0;
  for (const file of files) {
    const relativeFile = file.slice(REPO_ROOT.length + 1);
    if (fileAllowed(allowList, relativeFile)) continue;
    const src = readFileSync(file, "utf-8");
    const consts = withAliases(src, scopedConsts);
    const touches = [...consts].filter((c) =>
      new RegExp(`\\.(from|innerJoin|leftJoin|insert|update|delete)\\(\\s*${c}\\b`).test(src),
    );
    if (touches.length === 0) continue;
    touching++;

    if (!hasAuthGate(src)) {
      violations.push({
        file: relativeFile,
        line: 1,
        name: "<component>",
        tables: touches,
        missing:
          "auth gate (a server component reading tenant tables must call requireCurrentOrg / requireSuperadmin itself)",
      });
    }
    for (const c of touches) {
      const re = new RegExp(`\\.(from|innerJoin|leftJoin)\\(\\s*${c}\\b`, "g");
      let m;
      while ((m = re.exec(src)) !== null) {
        const start = src.lastIndexOf(";", m.index) + 1;
        const stmt = src.slice(start, statementEnd(src, m.index));
        if (!hasOrgRef(stmt)) {
          violations.push({
            file: relativeFile,
            line: lineAt(src, m.index),
            name: "<component>",
            tables: [c],
            missing: `organizationId in the same statement as .${m[1]}(${c})`,
          });
        }
      }
    }
    for (const problem of checkWriteStatements({ body: src, bodyStartLine: 1 }, consts)) {
      violations.push({
        file: relativeFile,
        line: problem.line,
        name: "<component>",
        tables: touches,
        missing: `organizationId in the WHERE of the write — ${problem.text}`,
      });
    }
  }
  return { violations, count: files.length, touching };
}

function check() {
  const scopedSqlTables = deriveScopedTableNames();
  const tableConstMap = buildTableConstMap();
  // Build the set of TS identifiers we care about flagging on.
  const scopedConsts = new Set();
  for (const sqlName of scopedSqlTables) {
    const constName = tableConstMap.get(sqlName);
    if (constName) scopedConsts.add(constName);
  }

  const allowList = loadAllowList();
  const actions = checkSurface(listServerActionFiles(), scopedConsts, allowList, "action");
  const routes = checkSurface(listRouteFiles(), scopedConsts, allowList, "route");
  const libs = checkSurface(listDbLibFiles(), scopedConsts, allowList, "lib");
  const vectors = checkVectorStatements(allowList);
  const rawWrites = checkRawWrites(scopedSqlTables, scopedConsts, allowList);
  const components = checkComponents(listComponentFiles(), scopedConsts, allowList);
  const reads = checkReads(
    [...new Set([...listServerActionFiles(), ...listRouteFiles(), ...listDbLibFiles()])],
    scopedConsts,
    allowList,
  );
  const joins = checkJoins(
    [...new Set([...listServerActionFiles(), ...listRouteFiles(), ...listDbLibFiles(), ...listComponentFiles()])],
    scopedConsts,
  );

  // T-1: an entry that excuses nothing any more is itself a failure, so the list cannot go stale.
  const stale = Object.keys(allowList)
    .filter((k) => !USED_ALLOW_KEYS.has(k))
    .map((k) => ({
      file: ".isolation-allow.json",
      line: 1,
      name: k,
      tables: ["-"],
      missing: "nothing: this allow-list entry no longer excuses any finding; remove it",
    }));

  return {
    scopedSqlTables,
    scopedConsts,
    actions,
    routes,
    libs,
    vectors,
    components,
    joins,
    reads,
    rawWrites,
    violations: [
      ...actions.violations,
      ...routes.violations,
      ...libs.violations,
      ...vectors.violations,
      ...components.violations,
      ...joins.violations,
      ...reads.violations,
      ...rawWrites.violations,
      ...stale,
    ],
  };
}

// ── main ────────────────────────────────────────────────────────────

const { scopedSqlTables, scopedConsts, actions, routes, libs, vectors, components, joins, reads, rawWrites, violations } =
  check();

console.log(
  `[isolation] ${scopedSqlTables.size} tenant-scoped SQL tables; ${scopedConsts.size} Drizzle consts watched.`,
);
console.log(
  `[isolation] surfaces — actions: ${actions.fnCount} fns (${actions.touching} touch tenant tables); ` +
    `routes: ${routes.fnCount} handlers (${routes.touching} touch, ${routes.cronExempt} cron-exempt); ` +
    `libs: ${libs.fnCount} fns (${libs.touching} touch); ` +
    `components: ${components.count} files (${components.touching} touch); ` +
    `embedding/vector statements: ${vectors.statements}; ` +
    `joins of tenant tables: ${joins.joins}; ` +
    `reads of tenant tables: ${reads.reads} (${reads.explained} explained); ` +
    `raw sql writes of tenant tables: ${rawWrites.statements} (${rawWrites.explained} explained).`,
);

if (violations.length === 0) {
  console.log("✓ No isolation violations.");
  process.exit(0);
}

console.error(
  `✗ ${violations.length} isolation violation${violations.length === 1 ? "" : "s"}:\n`,
);
for (const v of violations) {
  console.error(`  ${v.file}:${v.line}  ${v.name}()`);
  console.error(`    touches tables: ${v.tables.join(", ")}`);
  console.error(`    missing: ${v.missing}\n`);
}
console.error(
  "To allow-list a legitimate exception, add it to .isolation-allow.json\n" +
    'with a one-line reason. Example: { "src/app/(app)/admin/foo.ts:bar": "super-admin platform op, no tenant context" }\n' +
    'Vector statements are keyed by line: { "src/lib/foo.ts:123": "reason" }',
);
process.exit(1);
