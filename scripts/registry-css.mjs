// The shadcn CLI installs styles from each item's `css` and `cssVars` keys, so both
// are generated from fold-foundation.css as the single source of truth. Run after
// editing the stylesheet or registry files:
//   node scripts/registry-css.mjs && pnpm registry:build
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const SHEET = new URL("../registry/fold-ui/lib/fold-ui/fold-foundation.css", import.meta.url);
const REGISTRY = new URL("../registry.json", import.meta.url);
const DARK_KEY = '.dark, [data-theme="dark"], [data-color-mode="dark"]';
const HEX_VARS = new Set(["--fold-face", "--fold-back", "--fold-on-back"]);

// Shared library files whose exports are pulled selectively by components.
// Scanning the whole file would copy every primitive/mechanic rule into every consumer.
const SHARED_LIB_FILES = new Set([
  "registry/fold-ui/lib/fold-ui/fold-primitives.tsx",
  "registry/fold-ui/lib/fold-ui/fold-mechanics.tsx",
  "registry/fold-ui/lib/fold-ui/fold-piece.tsx",
  "registry/fold-ui/lib/fold-ui/fold-motion.ts",
  "registry/fold-ui/lib/fold-ui/paper.ts",
]);

// Multi-component bundle items that intentionally expose every shipped shared export.
const SHARED_EXPORT_BUNDLES = new Set(["fold-foundation", "fold-ui"]);

const defaultReadSource = (relPath) =>
  readFileSync(new URL(`../${relPath}`, import.meta.url), "utf8");

/** Splits at `sep`, but never inside brackets or quotes. */
function split(text, sep) {
  const out = [""];
  let depth = 0, quote = "";
  for (const c of text) {
    if (quote) quote = c === quote ? "" : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "{") depth++;
    else if (c === ")" || c === "}") depth--;
    if (c === sep && !depth && !quote) out.push("");
    else out[out.length - 1] += c;
  }
  return out;
}

function mergeBlocks(target, source) {
  for (const [k, v] of Object.entries(source)) {
    if (v && typeof v === "object" && target[k] && typeof target[k] === "object") {
      mergeBlocks(target[k], v);
    } else {
      target[k] = v;
    }
  }
  return target;
}

function normalizeValue(value) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")");
}

export function parse(css) {
  const out = {};
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    let depth = 1, end = open + 1;
    for (; depth; end++) depth += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0;
    const key = css.slice(i, open).trim().replace(/\s+/g, " ");
    const body = css.slice(open + 1, end - 1);
    if (body.includes("{")) {
      out[key] = mergeBlocks(out[key] ?? {}, parse(body));
    } else {
      const rule = (out[key] ??= {});
      for (const line of split(body, ";")) {
        const at = line.indexOf(":");
        if (at > 0) rule[line.slice(0, at).trim()] = normalizeValue(line.slice(at + 1));
      }
    }
    i = end;
  }
  return out;
}

const varRefs = (text) => [...text.matchAll(/var\(\s*(--fold-[a-z0-9-]+)\b/g)].map((m) => m[1]);
const propReads = (text) => [...text.matchAll(/getPropertyValue\(\s*["'](--fold-[a-z0-9-]+)["']\s*\)/g)].map((m) => m[1]);

function resolveShared(fromFile, spec) {
  let base;
  if (spec.startsWith("@/registry/")) base = spec.slice(2);
  else if (spec.startsWith("@/lib/fold-ui/")) base = `registry/fold-ui/lib/fold-ui/${spec.slice("@/lib/fold-ui/".length)}`;
  else if (spec.startsWith(".")) base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  else return undefined;
  for (const cand of [base, `${base}.ts`, `${base}.tsx`]) {
    if (SHARED_LIB_FILES.has(cand)) return cand;
  }
  return undefined;
}

function parseSourceFile(relPath, code) {
  return ts.createSourceFile(
    relPath,
    code,
    ts.ScriptTarget.Latest,
    true,
    relPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

function hasModifier(node, kind) {
  return Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === kind));
}

function addBindingNames(nameNode, target) {
  if (ts.isIdentifier(nameNode)) {
    target.add(nameNode.text);
  } else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
    for (const el of nameNode.elements) {
      if (ts.isBindingElement(el)) addBindingNames(el.name, target);
    }
  }
}

function unwrapExpr(node) {
  while (
    node &&
    (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node))
  ) {
    node = node.expression;
  }
  return node;
}

/** True when a `"--fold-*"` string literal is a CSS custom property write rather than a read. */
function isCssPropWrite(node) {
  const p = node.parent;
  if (!p) return false;
  if (ts.isPropertyAssignment(p) && p.name === node) return true;
  if (ts.isElementAccessExpression(p) && p.argumentExpression === node) {
    const gp = p.parent;
    if (gp && ts.isBinaryExpression(gp) && gp.left === p && gp.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      return true;
    }
  }
  if (
    ts.isCallExpression(p) &&
    p.arguments[0] === node &&
    ts.isPropertyAccessExpression(p.expression) &&
    p.expression.name.text === "setProperty"
  ) {
    return true;
  }
  return false;
}

/** True if `localName` is ever used in `sf` in a way that could reach `mode="${targetMode}"`. */
function mayUseCreaseMode(sf, localName, targetMode) {
  let sawJsx = false;
  let mayMatch = false;
  const visit = (node) => {
    if (mayMatch) return;
    if (
      ts.isImportDeclaration(node) ||
      ts.isTypeNode(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isTypeParameterDeclaration(node)
    ) {
      return;
    }
    if (ts.isExportDeclaration(node) && node.isTypeOnly) return;
    if (ts.isExportSpecifier(node) && node.isTypeOnly) return;
    if (ts.isJsxOpeningLikeElement(node) && ts.isIdentifier(node.tagName) && node.tagName.text === localName) {
      sawJsx = true;
      for (const attr of node.attributes.properties) {
        if (ts.isJsxSpreadAttribute(attr)) {
          mayMatch = true;
          return;
        }
        if (ts.isJsxAttribute(attr) && ts.isIdentifier(attr.name) && attr.name.text === "mode") {
          if (!attr.initializer || !ts.isStringLiteral(attr.initializer) || attr.initializer.text === targetMode) {
            mayMatch = true;
            return;
          }
        }
      }
      visit(node.attributes);
      return;
    }
    if (ts.isJsxClosingElement(node) && ts.isIdentifier(node.tagName) && node.tagName.text === localName) {
      return;
    }
    if (ts.isIdentifier(node) && node.text === localName) {
      const p = node.parent;
      const isNonRef =
        (ts.isPropertyAccessExpression(p) && p.name === node) ||
        (ts.isPropertyAssignment(p) && p.name === node) ||
        (ts.isJsxAttribute(p) && p.name === node) ||
        (ts.isExportSpecifier(p) && Boolean(p.propertyName) && p.name === node);
      if (!isNonRef) {
        mayMatch = true;
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return !sawJsx || mayMatch;
}

function createSharedAnalyzer(readSource) {
  const cache = new Map();

  function loadModule(relPath) {
    if (cache.has(relPath)) return cache.get(relPath);
    const sf = parseSourceFile(relPath, readSource(relPath));
    const bindings = new Map();
    const exports = new Map();
    const imports = new Map();
    const starReexports = [];

    for (const stmt of sf.statements) {
      if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
        if (stmt.importClause?.isTypeOnly) continue;
        const targetPath = resolveShared(relPath, stmt.moduleSpecifier.text);
        if (!targetPath) continue;
        const clause = stmt.importClause;
        if (clause?.name) imports.set(clause.name.text, { targetPath, importedName: "default" });
        if (clause?.namedBindings) {
          if (ts.isNamedImports(clause.namedBindings)) {
            for (const el of clause.namedBindings.elements) {
              if (el.isTypeOnly) continue;
              imports.set(el.name.text, {
                targetPath,
                importedName: el.propertyName?.text ?? el.name.text,
              });
            }
          } else if (ts.isNamespaceImport(clause.namedBindings)) {
            imports.set(clause.namedBindings.name.text, { targetPath, importedName: "*" });
          }
        }
      } else if ((ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)) && stmt.name) {
        bindings.set(stmt.name.text, stmt);
        if (hasModifier(stmt, ts.SyntaxKind.ExportKeyword)) {
          const name = hasModifier(stmt, ts.SyntaxKind.DefaultKeyword) ? "default" : stmt.name.text;
          exports.set(name, { kind: "local", name: stmt.name.text });
        }
      } else if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
        bindings.set("default", stmt.expression);
        exports.set("default", { kind: "local", name: "default" });
      } else if (ts.isVariableStatement(stmt)) {
        const exp = hasModifier(stmt, ts.SyntaxKind.ExportKeyword);
        for (const decl of stmt.declarationList.declarations) {
          const names = new Set();
          addBindingNames(decl.name, names);
          for (const name of names) {
            bindings.set(name, decl.initializer ?? decl);
            if (exp) exports.set(name, { kind: "local", name });
          }
        }
      } else if (ts.isExportDeclaration(stmt) && !stmt.isTypeOnly) {
        const targetPath =
          stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)
            ? resolveShared(relPath, stmt.moduleSpecifier.text)
            : undefined;
        if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
          for (const el of stmt.exportClause.elements) {
            if (el.isTypeOnly) continue;
            const orig = el.propertyName?.text ?? el.name.text;
            if (targetPath) exports.set(el.name.text, { kind: "reexport", targetPath, importedName: orig });
            else exports.set(el.name.text, { kind: "local", name: orig });
          }
        } else if (!stmt.exportClause && targetPath) {
          starReexports.push(targetPath);
        }
      }
    }

    const mod = { sf, bindings, exports, imports, starReexports };
    cache.set(relPath, mod);
    return mod;
  }

  function resolveExport(modPath, name, seen = new Set()) {
    const key = `${modPath}#${name}`;
    if (seen.has(key)) return undefined;
    seen.add(key);
    const mod = loadModule(modPath);
    const direct = mod.exports.get(name);
    if (direct) {
      if (direct.kind === "reexport") return resolveExport(direct.targetPath, direct.importedName, seen);
      if (mod.bindings.has(direct.name)) return { modPath, bindingName: direct.name };
      const imp = mod.imports.get(direct.name);
      if (imp) return resolveExport(imp.targetPath, imp.importedName, seen);
      return undefined;
    }
    for (const targetPath of mod.starReexports) {
      const found = resolveExport(targetPath, name, seen);
      if (found) return found;
    }
    return undefined;
  }

  function allExportNames(modPath, seen = new Set()) {
    if (seen.has(modPath)) return [];
    seen.add(modPath);
    const mod = loadModule(modPath);
    const names = new Set(mod.exports.keys());
    for (const targetPath of mod.starReexports) {
      for (const n of allExportNames(targetPath, seen)) names.add(n);
    }
    return [...names];
  }

  function analyzeExport(relPath, exportName, { itemName, excludeTurn = false, excludeCorner = false } = {}) {
    const classes = new Set();
    const props = new Set();
    const visited = new Set();

    function visitBinding(modPath, name, propName = null) {
      const key = `${modPath}#${name}${propName ? `.${propName}` : ""}`;
      if (visited.has(key)) return;
      visited.add(key);
      const mod = loadModule(modPath);
      const node = mod.bindings.get(name);
      if (!node) {
        const imp = mod.imports.get(name);
        if (imp) visitExport(imp.targetPath, imp.importedName, propName);
        return;
      }
      if (propName) {
        const unwrapped = unwrapExpr(node);
        if (unwrapped && ts.isObjectLiteralExpression(unwrapped)) {
          const prop = unwrapped.properties.find(
            (p) =>
              (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) &&
              p.name &&
              (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) &&
              p.name.text === propName,
          );
          if (prop) {
            walk(modPath, ts.isPropertyAssignment(prop) ? prop.initializer : prop, new Set());
            return;
          }
        }
      }
      walk(modPath, node, new Set());
    }

    function visitExport(modPath, name, propName = null) {
      if (name === "*") {
        for (const expName of allExportNames(modPath)) visitExport(modPath, expName);
        return;
      }
      const resolved = resolveExport(modPath, name);
      if (!resolved) {
        throw new Error(`${itemName}: cannot resolve export "${name}" from ${modPath}`);
      }
      visitBinding(resolved.modPath, resolved.bindingName, propName);
    }

    function walk(modPath, node, locals) {
      if (!node) return;
      if (
        ts.isTypeNode(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node) ||
        ts.isTypeParameterDeclaration(node)
      ) {
        return;
      }

      if (excludeTurn && ts.isIfStatement(node) && /\.mode\s*===\s*["']turn["']/.test(node.expression.getText())) {
        if (node.elseStatement) walk(modPath, node.elseStatement, locals);
        return;
      }
      if (excludeCorner && ts.isIfStatement(node) && /\.mode\s*===\s*["']corner["']/.test(node.expression.getText())) {
        if (node.elseStatement) walk(modPath, node.elseStatement, locals);
        return;
      }

      if (
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)
      ) {
        const text = node.text;
        for (const c of text.match(/(?<![\w./-])fold-[a-z0-9-]+/g) ?? []) classes.add(c);
        for (const p of varRefs(text)) props.add(p);
        if (/^--fold-[a-z0-9-]+$/.test(text) && !isCssPropWrite(node)) props.add(text);
        return;
      }

      if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
        const base = node.expression.text;
        if (!locals.has(base)) {
          const mod = loadModule(modPath);
          const imp = mod.imports.get(base);
          if (imp?.importedName === "*") {
            visitExport(imp.targetPath, node.name.text);
            return;
          }
          if (mod.bindings.has(base) || imp) {
            visitBinding(modPath, base, node.name.text);
            return;
          }
        }
      }

      if (ts.isIdentifier(node)) {
        const p = node.parent;
        const isNonRef =
          (ts.isPropertyAccessExpression(p) && p.name === node) ||
          (ts.isPropertyAssignment(p) && p.name === node) ||
          (ts.isParameter(p) && p.name === node) ||
          (ts.isVariableDeclaration(p) && p.name === node) ||
          (ts.isFunctionDeclaration(p) && p.name === node) ||
          (ts.isClassDeclaration(p) && p.name === node) ||
          (ts.isBindingElement(p) && p.name === node) ||
          (ts.isJsxAttribute(p) && p.name === node);
        if (!isNonRef && !locals.has(node.text)) {
          const mod = loadModule(modPath);
          if (mod.bindings.has(node.text) || mod.imports.has(node.text)) {
            visitBinding(modPath, node.text);
          }
        }
        return;
      }

      if (
        ts.isFunctionLike(node) ||
        ts.isBlock(node) ||
        ts.isForStatement(node) ||
        ts.isForOfStatement(node) ||
        ts.isForInStatement(node) ||
        ts.isCatchClause(node)
      ) {
        const nextLocals = new Set(locals);
        if (ts.isFunctionLike(node)) {
          for (const param of node.parameters) addBindingNames(param.name, nextLocals);
        }
        if (ts.isBlock(node)) {
          for (const stmt of node.statements) {
            if (ts.isVariableStatement(stmt)) {
              for (const d of stmt.declarationList.declarations) addBindingNames(d.name, nextLocals);
            } else if (ts.isFunctionDeclaration(stmt) && stmt.name) {
              nextLocals.add(stmt.name.text);
            }
          }
        }
        if ((ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node)) && node.initializer && ts.isVariableDeclarationList(node.initializer)) {
          for (const d of node.initializer.declarations) addBindingNames(d.name, nextLocals);
        }
        if (ts.isCatchClause(node) && node.variableDeclaration) {
          addBindingNames(node.variableDeclaration.name, nextLocals);
        }
        ts.forEachChild(node, (child) => walk(modPath, child, nextLocals));
        return;
      }

      ts.forEachChild(node, (child) => walk(modPath, child, locals));
    }

    visitExport(relPath, exportName);
    return { classes, props };
  }

  return { analyzeExport, allExportNames };
}

function animationNames(rule) {
  const out = [];
  for (const [prop, val] of Object.entries(rule)) {
    if (prop === "animation-name" || prop === "animation") {
      for (const token of String(val).split(/[\s,]+/)) {
        if (/^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(token) && token !== "none") out.push(token);
      }
    }
  }
  return out;
}

function isRuleObject(obj) {
  if (!obj || typeof obj !== "object") return false;
  const vals = Object.values(obj);
  return vals.length > 0 && vals.every((v) => typeof v === "string");
}

function filterBlock(block, named) {
  const out = {};
  for (const [key, val] of Object.entries(block)) {
    if (key.startsWith("@") && !isRuleObject(val)) {
      const sub = filterBlock(val, named);
      if (Object.keys(sub).length) out[key] = sub;
    } else if (
      split(key, ",").some((part) => {
        const classes = part.match(/\.fold-[a-z0-9-]+/g);
        return classes?.every((c) => named.has(c.slice(1)));
      })
    ) {
      out[key] = val;
    }
  }
  return out;
}

function collectFromRules(block, propsOut, animsOut) {
  for (const val of Object.values(block)) {
    if (isRuleObject(val)) {
      for (const p of varRefs(JSON.stringify(val))) propsOut.add(p);
      for (const a of animationNames(val)) animsOut.add(a);
    } else if (val && typeof val === "object") {
      collectFromRules(val, propsOut, animsOut);
    }
  }
}

function resolveItemTs(fromFile, spec, fileSet) {
  let base;
  if (spec.startsWith("@/registry/")) base = spec.slice(2);
  else if (spec.startsWith("@/lib/fold-ui/")) base = `registry/fold-ui/lib/fold-ui/${spec.slice("@/lib/fold-ui/".length)}`;
  else if (spec.startsWith("@/lib/")) base = spec.slice(2);
  else if (spec.startsWith(".")) base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  else return undefined;
  for (const cand of [base, `${base}.ts`, `${base}.tsx`]) {
    if (fileSet.has(cand)) return cand;
  }
  return undefined;
}

function isDirectivePrologue(stmt) {
  return ts.isExpressionStatement(stmt) && ts.isStringLiteral(stmt.expression);
}

/**
 * True when an item exposes its shipped shared library files directly as a library or
 * multi-component bundle, rather than pulling them transitively for a single entry component.
 * Independent of `item.files` order; handles barrel files and non-UI entry types such as
 * `registry:block` and `registry:hook`.
 */
function shipsAllSharedExports(item, tsFiles, readSource) {
  const hasShared = tsFiles.some(({ path: p }) => SHARED_LIB_FILES.has(p));
  if (!hasShared) return false;
  if (item.type === "registry:lib" || SHARED_EXPORT_BUNDLES.has(item.name)) return true;

  // Every non-shared, non-library file (ui, component, block, hook, page, etc.) is a candidate entry.
  const entryFiles = tsFiles.filter(
    ({ path: p, type }) => !SHARED_LIB_FILES.has(p) && p !== "lib/utils.ts" && type !== "registry:lib",
  );
  if (entryFiles.length === 0) return true;

  const fileSet = new Set(tsFiles.map(({ path: p }) => p));
  const entrySet = new Set(entryFiles.map(({ path: p }) => p));
  const edges = new Map();
  const barrelFiles = new Set();

  for (const { path: filePath } of tsFiles) {
    if (SHARED_LIB_FILES.has(filePath) || filePath === "lib/utils.ts") continue;
    const sf = parseSourceFile(filePath, readSource(filePath));
    const deps = new Set();
    const reexportedEntries = new Set();
    let onlyReexports = sf.statements.length > 0;

    for (const stmt of sf.statements) {
      if (isDirectivePrologue(stmt)) continue;
      if (
        (ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)) &&
        stmt.moduleSpecifier &&
        ts.isStringLiteral(stmt.moduleSpecifier)
      ) {
        const next = resolveItemTs(filePath, stmt.moduleSpecifier.text, fileSet);
        if (next) {
          deps.add(next);
          if (ts.isExportDeclaration(stmt) && !stmt.isTypeOnly && entrySet.has(next)) {
            reexportedEntries.add(next);
          }
        }
        if (ts.isImportDeclaration(stmt)) onlyReexports = false;
      } else {
        onlyReexports = false;
      }
    }

    edges.set(filePath, deps);
    if (entrySet.has(filePath) && onlyReexports && reexportedEntries.size > 0) {
      barrelFiles.add(filePath);
      if (reexportedEntries.size >= 2) return true;
    }
  }

  const nonBarrelEntries = entryFiles.filter(({ path: p }) => !barrelFiles.has(p));
  if (nonBarrelEntries.length <= 1) return false;

  const canReachAll = (start) => {
    const reached = new Set();
    const stack = [start];
    while (stack.length) {
      const cur = stack.pop();
      if (reached.has(cur)) continue;
      reached.add(cur);
      for (const next of edges.get(cur) ?? []) {
        if (!reached.has(next)) stack.push(next);
      }
    }
    return nonBarrelEntries.every(({ path: p }) => reached.has(p));
  };

  return !nonBarrelEntries.some(({ path: p }) => canReachAll(p));
}

/** Classes and `--fold-*` properties actually used by an item's shipped source files. */
export function usageFor(item, readSource = defaultReadSource, analyzer = createSharedAnalyzer(readSource)) {
  const classes = new Set();
  const props = new Set();
  const tsFiles = item.files.filter(({ path: filePath }) => /\.tsx?$/.test(filePath));
  const scanAllShared = shipsAllSharedExports(item, tsFiles, readSource);

  if (scanAllShared) {
    // Library and bundle items expose every building block in their shipped shared library files.
    for (const { path: filePath } of tsFiles) {
      if (!SHARED_LIB_FILES.has(filePath)) continue;
      for (const expName of analyzer.allExportNames(filePath)) {
        const used = analyzer.analyzeExport(filePath, expName, { itemName: item.name });
        for (const c of used.classes) classes.add(c);
        for (const p of used.props) props.add(p);
      }
    }
  }

  for (const { path: filePath } of tsFiles) {
    if (SHARED_LIB_FILES.has(filePath) || filePath === "lib/utils.ts") continue;
    const code = readSource(filePath);
    for (const c of code.match(/(?<![\w./-])fold-[a-z0-9-]+/g) ?? []) classes.add(c);
    for (const p of varRefs(code)) props.add(p);
    for (const p of propReads(code)) props.add(p);
    if (filePath === "registry/fold-ui/lib/fold-ui/origami/css-style.ts") {
      // cssProperty() builds --fold-back dynamically from STYLE via `--fold-${key}`.
      props.add("--fold-face");
      props.add("--fold-back");
    }

    const sf = parseSourceFile(filePath, code);
    for (const stmt of sf.statements) {
      if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier) && !stmt.importClause?.isTypeOnly) {
        const targetPath = resolveShared(filePath, stmt.moduleSpecifier.text);
        if (!targetPath) continue;
        const clause = stmt.importClause;
        if (clause?.name) {
          const used = analyzer.analyzeExport(targetPath, "default", { itemName: item.name });
          for (const c of used.classes) classes.add(c);
          for (const p of used.props) props.add(p);
        }
        if (clause?.namedBindings) {
          if (ts.isNamedImports(clause.namedBindings)) {
            for (const el of clause.namedBindings.elements) {
              if (el.isTypeOnly) continue;
              const orig = el.propertyName?.text ?? el.name.text;
              const excludeTurn = orig === "Crease" && !mayUseCreaseMode(sf, el.name.text, "turn");
              const excludeCorner = orig === "Crease" && !mayUseCreaseMode(sf, el.name.text, "corner");
              const used = analyzer.analyzeExport(targetPath, orig, { itemName: item.name, excludeTurn, excludeCorner });
              for (const c of used.classes) classes.add(c);
              for (const p of used.props) props.add(p);
            }
          } else if (ts.isNamespaceImport(clause.namedBindings)) {
            const used = analyzer.analyzeExport(targetPath, "*", { itemName: item.name });
            for (const c of used.classes) classes.add(c);
            for (const p of used.props) props.add(p);
          }
        }
      } else if (ts.isExportDeclaration(stmt) && !stmt.isTypeOnly && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
        const targetPath = resolveShared(filePath, stmt.moduleSpecifier.text);
        if (!targetPath) continue;
        if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
          for (const el of stmt.exportClause.elements) {
            if (el.isTypeOnly) continue;
            const orig = el.propertyName?.text ?? el.name.text;
            const used = analyzer.analyzeExport(targetPath, orig, { itemName: item.name });
            for (const c of used.classes) classes.add(c);
            for (const p of used.props) props.add(p);
          }
        } else if (!stmt.exportClause) {
          const used = analyzer.analyzeExport(targetPath, "*", { itemName: item.name });
          for (const c of used.classes) classes.add(c);
          for (const p of used.props) props.add(p);
        }
      }
    }
  }

  return { classes, props };
}

function subtractBlock(mine, dep) {
  if (!dep || typeof dep !== "object") return mine;
  const out = {};
  for (const [key, val] of Object.entries(mine)) {
    if (!(key in dep)) {
      out[key] = val;
      continue;
    }
    if (isRuleObject(val) && isRuleObject(dep[key])) {
      if (key === ":root" || key === DARK_KEY) {
        const diff = {};
        for (const [p, v] of Object.entries(val)) {
          if (dep[key][p] !== v) diff[p] = v;
        }
        if (Object.keys(diff).length) out[key] = diff;
      } else if (JSON.stringify(val) !== JSON.stringify(dep[key])) {
        out[key] = val;
      }
    } else if (val && typeof val === "object" && dep[key] && typeof dep[key] === "object") {
      const sub = subtractBlock(val, dep[key]);
      if (Object.keys(sub).length) out[key] = sub;
    }
  }
  return out;
}

/**
 * Computes every item's minimal `css` and `cssVars` from `fold-foundation.css`
 * (or an explicit `cssSource` string), including nested `@media`, `@keyframes`,
 * transitive `--fold-*` custom properties, and `registryDependencies` deduplication.
 */
export function synced(
  registry = JSON.parse(readFileSync(REGISTRY, "utf8")),
  cssSource = readFileSync(SHEET, "utf8"),
  readSource = defaultReadSource,
) {
  const sheet = parse(cssSource.replace(/\/\*[\s\S]*?\*\//g, ""));
  const sheetRoot = sheet[":root"] ?? {};
  const sheetDark = Object.entries(sheet).find(([k]) => k.includes(".dark"))?.[1] ?? {};
  const keyframes = new Map(
    Object.entries(sheet)
      .filter(([k]) => k.startsWith("@keyframes "))
      .map(([k, v]) => [k.slice("@keyframes ".length).trim(), v]),
  );
  const styleBlocks = Object.entries(sheet).filter(
    ([k]) => k === "@layer components" || (k.startsWith("@media") && !k.includes("color-scheme")),
  );
  const analyzer = createSharedAnalyzer(readSource);

  // Pass 1: build each item's full minimal css + cssVars before subtracting registryDependencies.
  const fullByName = new Map();

  for (const item of registry.items) {
    const { classes, props } = usageFor(item, readSource, analyzer);
    const anims = new Set();
    const keptBlocks = [];

    for (const [key, block] of styleBlocks) {
      const mine = filterBlock(block, classes);
      if (Object.keys(mine).length) {
        collectFromRules(mine, props, anims);
        keptBlocks.push([key, mine]);
      }
    }

    const keptKeyframes = [];
    for (const [name, kf] of keyframes) {
      if (anims.has(name)) {
        collectFromRules(kf, props, anims);
        keptKeyframes.push([`@keyframes ${name}`, kf]);
      }
    }

    // Expand transitive --fold-* references across :root and .dark declarations.
    let grew = true;
    while (grew) {
      grew = false;
      for (const prop of [...props]) {
        for (const val of [sheetRoot[prop], sheetDark[prop]]) {
          if (!val) continue;
          for (const ref of varRefs(val)) {
            if (!props.has(ref)) {
              props.add(ref);
              grew = true;
            }
          }
        }
      }
    }

    // Separate hex paper tokens (installed via cssVars) from theme-aware tokens (installed via css).
    const isCustomPalette = Boolean(
      item.cssVars?.light &&
        Object.entries(item.cssVars.light).some(
          ([k, v]) => sheetRoot[`--${k}`] !== v || !HEX_VARS.has(`--${k}`),
        ),
    );
    const nextCssVars = {};
    const varsInRoot = new Set();

    if (isCustomPalette) {
      const light = {};
      for (const [k, v] of Object.entries(item.cssVars.light ?? {})) {
        if (props.has(`--${k}`)) {
          light[k] = v;
          varsInRoot.add(`--${k}`);
        }
      }
      if (Object.keys(light).length) nextCssVars.light = light;
      const dark = {};
      for (const [k, v] of Object.entries(item.cssVars.dark ?? {})) {
        if (props.has(`--${k}`)) dark[k] = v;
      }
      if (Object.keys(dark).length) nextCssVars.dark = dark;
    } else {
      const light = {};
      const dark = {};
      for (const prop of HEX_VARS) {
        if (!props.has(prop)) continue;
        const name = prop.slice(2);
        if (prop in sheetRoot) {
          light[name] = sheetRoot[prop];
          varsInRoot.add(prop);
        }
        if (prop in sheetDark) dark[name] = sheetDark[prop];
      }
      if (Object.keys(light).length) nextCssVars.light = light;
      if (Object.keys(dark).length) nextCssVars.dark = dark;
    }

    const rootOut = {};
    for (const [prop, val] of Object.entries(sheetRoot)) {
      if (props.has(prop) && !HEX_VARS.has(prop) && !varsInRoot.has(prop)) rootOut[prop] = val;
    }
    const hasCssContent = Boolean(keptBlocks.length || keptKeyframes.length || Object.keys(rootOut).length);
    const darkOut = {};
    for (const [prop, val] of Object.entries(sheetDark)) {
      if (
        props.has(prop) &&
        !HEX_VARS.has(prop) &&
        !(nextCssVars.dark && prop.slice(2) in nextCssVars.dark) &&
        (!varsInRoot.has(prop) || hasCssContent)
      ) {
        darkOut[prop] = val;
      }
    }

    const nextCss = {};
    if (Object.keys(rootOut).length) nextCss[":root"] = rootOut;
    if (Object.keys(darkOut).length) nextCss[DARK_KEY] = darkOut;
    for (const [k, v] of keptKeyframes) nextCss[k] = v;
    for (const [k, v] of keptBlocks) nextCss[k] = v;

    fullByName.set(item.name, {
      css: Object.keys(nextCss).length ? nextCss : undefined,
      cssVars: Object.keys(nextCssVars).length ? nextCssVars : undefined,
    });
  }

  // Pass 2: strip anything already provided by an item's declared local registryDependencies.
  const depChain = (name, seen = new Set()) => {
    const found = registry.items.find((i) => i.name === name);
    if (!found) return seen;
    for (const dep of found.registryDependencies ?? []) {
      const slug = dep.replace(/^.*\/|\.json$/g, "");
      if (!seen.has(slug)) {
        seen.add(slug);
        depChain(slug, seen);
      }
    }
    return seen;
  };

  for (const item of registry.items) {
    const full = fullByName.get(item.name);
    let css = full.css ? structuredClone(full.css) : undefined;
    let cssVars = full.cssVars ? structuredClone(full.cssVars) : undefined;

    for (const depName of depChain(item.name)) {
      const dep = fullByName.get(depName);
      if (!dep) continue;
      if (css && dep.css) {
        css = subtractBlock(css, dep.css);
        if (!Object.keys(css).length) css = undefined;
      }
      if (cssVars && dep.cssVars) {
        for (const mode of ["light", "dark"]) {
          if (!cssVars[mode] || !dep.cssVars[mode]) continue;
          for (const [k, v] of Object.entries(dep.cssVars[mode])) {
            if (cssVars[mode][k] === v) delete cssVars[mode][k];
          }
          if (!Object.keys(cssVars[mode]).length) delete cssVars[mode];
        }
        if (!Object.keys(cssVars).length) cssVars = undefined;
      }
    }

    if (css) item.css = css;
    else delete item.css;
    if (cssVars) item.cssVars = cssVars;
    else delete item.cssVars;
  }

  return registry;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(REGISTRY, `${JSON.stringify(synced(), null, 2)}\n`);
}
