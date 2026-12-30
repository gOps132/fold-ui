// jsdom draws nothing: a canvas context that accepts every call, so a controller can run.
import { window } from "./dom.mjs";

window.HTMLCanvasElement.prototype.getContext = function () {
  return new Proxy({}, {
    get: (_, name) => (...args) => {
      if (name === "createImageData") return { data: new Uint8ClampedArray(args[0] * args[1] * 4) };
      return String(name).startsWith("create") ? { addColorStop() {}, setTransform() {} } : undefined;
    },
    set: () => true,
  });
};
globalThis.devicePixelRatio ??= 1;
// jsdom has no DOMMatrix, which the paper grain is turned with.
globalThis.DOMMatrix ??= class {
  translate() { return this; }
  rotate() { return this; }
  scale() { return this; }
};
