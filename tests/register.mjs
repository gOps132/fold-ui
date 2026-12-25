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

const NEXT_SHIMS = {
  "next/link": `
    import React from "react";
    export default function Link({ href, prefetch: _prefetch, replace: _replace, scroll: _scroll, shallow: _shallow, ...props }) {
      const url = typeof href === "string" ? href : href?.pathname ?? "";
      return React.createElement("a", { href: url, ...props });
    }
  `,
  "next/navigation": `
    export function usePathname() {
      return typeof window !== "undefined" ? window.location.pathname : "/";
    }
  `,
  "next/dynamic": `
    import React from "react";
    export default function dynamic(loader, options = {}) {
      return function DynamicComponent(props) {
        const [Comp, setComp] = React.useState(null);
        React.useEffect(() => {
          let alive = true;
          Promise.resolve(loader()).then((m) => {
            if (alive) setComp(() => m.default ?? m);
          });
          return () => { alive = false; };
        }, []);
        if (!Comp) return options.loading ? options.loading() : null;
        return React.createElement(Comp, props);
      };
    }
  `,
};

const SHIM_PREFIX = pathToFileURL(join(root, "__next_shim__/")).href;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier in NEXT_SHIMS) {
      return { url: `${SHIM_PREFIX}${specifier}`, shortCircuit: true };
    }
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
    if (url.startsWith(SHIM_PREFIX)) {
      return { format: "module", source: NEXT_SHIMS[url.slice(SHIM_PREFIX.length)], shortCircuit: true };
    }
    if (!url.endsWith(".tsx")) return next(url, context);
    const source = readFileSync(fileURLToPath(url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
