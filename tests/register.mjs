// Library files import siblings without extensions, as bundlers and the
// shadcn CLI expect. Node needs one, so try ".ts" or ".tsx" when a relative
// import has none. "@/" is the repo root, as in tsconfig. ".tsx" files are
// compiled with TypeScript, because Node only strips types.
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const base = join(root, specifier.slice(2));
      for (const file of [base, `${base}.ts`, `${base}.tsx`]) {
        try {
          return next(pathToFileURL(file).href, context);
        } catch {}
      }
    }
    try {
      return next(specifier, context);
    } catch (error) {
      if (!/^\.\.?\//.test(specifier) || /\.[a-z]+$/i.test(specifier)) throw error;
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        return next(`${specifier}.tsx`, context);
      }
    }
  },
  load(url, context, next) {
    if (!url.endsWith(".tsx")) return next(url, context);
    const source = readFileSync(fileURLToPath(url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
