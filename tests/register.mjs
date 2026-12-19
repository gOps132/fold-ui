// Library files import siblings without extensions, as bundlers and the
// shadcn CLI expect. Node needs one, so try ".ts" when a relative import
// has none.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (!/^\.\.?\//.test(specifier) || /\.[a-z]+$/i.test(specifier)) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});
