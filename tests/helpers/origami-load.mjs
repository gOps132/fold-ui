// A page where `<fold-origami>` can fail to load: registering it throws while
// `registry.failing` is set, and the observers are fired by hand.
import { React, window } from "./dom.mjs";

globalThis.addEventListener ??= window.addEventListener.bind(window);
globalThis.removeEventListener ??= window.removeEventListener.bind(window);
globalThis.innerHeight ??= 800;
globalThis.DOMParser ??= window.DOMParser;

const defined = new Map();
export const registry = {
  failing: true,
  get: (name) => defined.get(name),
  define(name, ctor) {
    if (this.failing) throw new Error("load failed");
    defined.set(name, ctor);
  },
};
Object.defineProperty(globalThis, "customElements", { value: registry, configurable: true });

export const observers = [];
globalThis.IntersectionObserver = window.IntersectionObserver = class {
  constructor(cb, options = {}) {
    Object.assign(this, { cb, options, disconnected: false });
    observers.push(this);
  }
  observe(target) {
    this.target = target;
  }
  disconnect() {
    this.disconnected = true;
  }
};

export const wait = (ms = 0) => React.act(() => new Promise((done) => setTimeout(done, ms)));

/** The section with this margin comes near the screen, or leaves. */
export async function comesNear(margin, isIntersecting = true) {
  for (const io of observers.filter((o) => o.options.rootMargin === margin && !o.disconnected)) {
    await React.act(async () => io.cb([{ isIntersecting, target: io.target }]));
  }
  await wait(20);
}
export const watching = (margin) => observers.some((o) => o.options.rootMargin === margin && !o.disconnected);
