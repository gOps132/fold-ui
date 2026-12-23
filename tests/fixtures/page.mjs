/** A canvas in a page of its own: counts what is drawn and keeps what listens to it. */
export function fakeCanvas() {
  const calls = [];
  const listeners = new Map();
  const attributes = new Map();
  const pointers = new Set();
  const ctx = new Proxy({}, {
    get: (_, name) => (...args) => {
      calls.push(name);
      if (name === "createImageData") return { data: new Uint8ClampedArray(args[0] * args[1] * 4) };
      return String(name).startsWith("create") ? { addColorStop() {} } : undefined;
    },
    set: (_, name, value) => {
      if (name === "fillStyle" && typeof value === "string") calls.push(value);
      return true;
    },
  });
  const canvas = {
    width: 300, height: 200, clientWidth: 300, clientHeight: 200,
    style: { removeProperty() {} },
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 300, height: 200 }),
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type, fn) =>
      listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn)),
    setPointerCapture: (id) => pointers.add(id),
    hasPointerCapture: (id) => pointers.has(id),
    getAttribute: (name) => attributes.get(name) ?? null,
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: (name) => attributes.delete(name),
  };
  const listening = () => [...listeners.values()].flat().length;
  const send = (type, event) => {
    (listeners.get(type) ?? []).forEach((fn) => fn(event));
    if (type === "pointerup" || type === "pointercancel") pointers.delete(event.pointerId);
  };
  return { canvas, calls, attributes, listening, send };
}

/** Time that only moves when told to. */
export function fakeClock() {
  let now = 0;
  let queue = [];
  const clock = {
    now: () => now,
    request: (fn) => (queue.push(fn), queue.length),
    cancel: () => (queue = []),
  };
  const run = (frames) => {
    for (let i = 0; i < frames && queue.length; i++) {
      now += 16;
      const due = queue;
      queue = [];
      due.forEach((fn) => fn(now));
    }
  };
  return { clock, run, waiting: () => queue.length };
}
