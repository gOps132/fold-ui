import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import {
  assertFocus,
  cleanup,
  click,
  focus,
  render,
  setReducedMotion,
  wait,
  React,
} from "./helpers/dom.mjs";

const {
  FoldBox,
  computeBoxFrame,
  lidStateToProgress,
} = await import("@/registry/fold-ui/fold-box/fold-box");

afterEach(async () => {
  setReducedMotion(false);
  await cleanup();
});

const h = React.createElement;

function cssEscape(id) {
  return id.replace(/[^\w-]/g, "\\$&");
}

test("computeBoxFrame produces the three resting states and lifts past wall depth before moving sideways", () => {
  assert.equal(lidStateToProgress("open"), -1);
  assert.equal(lidStateToProgress("closed"), 0);
  assert.equal(lidStateToProgress("off"), 1);

  const depth = 28;
  const w = 220;
  const hgt = 160;

  const open = computeBoxFrame(-1, { hinge: "top", depth, width: w, height: hgt });
  assert.equal(open.rest, "open");
  assert.equal(open.angle, 180);
  assert.equal(open.showingInside, true);
  assert.equal(open.z, 0);
  assert.equal(open.contentCovered, false);

  const closed = computeBoxFrame(0, { hinge: "top", depth, width: w, height: hgt });
  assert.equal(closed.rest, "closed");
  assert.equal(closed.angle, 0);
  assert.equal(closed.showingInside, false);
  assert.equal(closed.z, 0);
  assert.equal(closed.tx, 0);
  assert.equal(closed.ty, 0);
  assert.equal(closed.contentCovered, true);

  const off = computeBoxFrame(1, { hinge: "top", depth, width: w, height: hgt });
  assert.equal(off.rest, "off");
  assert.equal(off.angle, 0);
  assert.equal(off.showingInside, false);
  assert.equal(off.z, 0);
  assert.equal(off.slideFraction, 1);
  assert.equal(off.contentCovered, false);
  // Lid separated by a gap beyond the box height.
  assert.ok(Math.abs(off.ty) > hgt, `expected |ty| (${Math.abs(off.ty)}) > height (${hgt})`);

  // During the entire off trajectory [0, 1], the lid MUST clear the wall depth
  // before any sideways movement occurs, and stay above depth until fully aside.
  for (let i = 0; i <= 200; i += 1) {
    const p = i / 200;
    const f = computeBoxFrame(p, { hinge: "right", depth, width: w, height: hgt });
    if (f.slideFraction > 1e-4 && f.slideFraction < 1 - 1e-4) {
      assert.ok(
        f.z > depth,
        `at p=${p}, slideFraction=${f.slideFraction}, z=${f.z} must exceed wall depth ${depth}`,
      );
    }
    // Outside stays up throughout off branch.
    assert.equal(f.angle, 0);
    assert.equal(f.showingInside, false);
  }
});

test("FoldBox open to off passes through closed, uses translateZ (never scale), and is interruptible", async () => {
  const seenProgress = [];
  function Demo() {
    const [state, setState] = React.useState("open");
    return h(
      "div",
      null,
      h("button", { type: "button", id: "to-off", onClick: () => setState("off") }, "Off"),
      h("button", { type: "button", id: "to-open", onClick: () => setState("open") }, "Open"),
      h("button", { type: "button", id: "to-closed", onClick: () => setState("closed") }, "Close"),
      h(
        FoldBox,
        {
          lidState: state,
          onLidStateChange: setState,
          hinge: "top",
          depth: 24,
          speed: 0.9,
          lid: h("span", null, "Outside"),
          lidInside: h("span", null, "Inside lid"),
        },
        h("p", null, "Tray contents"),
      ),
    );
  }

  const box = await render(h(Demo));
  const root = box.querySelector('[data-fold-component="box"]');
  const lid = box.querySelector('[data-slot="box-lid"]');
  assert.equal(root.getAttribute("data-lid-state"), "open");
  assert.equal(Number.parseFloat(root.dataset.foldProgress), -1);

  await click(box.querySelector("#to-off"));
  // Sample progress over the transition from -1 to +1.
  let sawTranslateZ = false;
  let sawScale = false;
  seenProgress.push(Number.parseFloat(root.dataset.foldProgress ?? "0"));
  for (let i = 0; i < 20; i += 1) {
    await wait(25);
    const p = Number.parseFloat(root.dataset.foldProgress ?? "0");
    seenProgress.push(p);
    const tf = lid.style.transform;
    if (tf.includes("translate3d(")) sawTranslateZ = true;
    if (tf.includes("scale")) sawScale = true;
  }

  assert.ok(!sawScale, "FoldBox must never use scale()");
  assert.ok(sawTranslateZ, "FoldBox must lift using translate3d / translateZ");
  // Must pass through closed (0): we saw values < 0 and values > 0.
  assert.ok(seenProgress.some((p) => p < -0.05), `expected negative progress before crossing 0: ${seenProgress}`);
  assert.ok(seenProgress.some((p) => p > 0.05), `expected positive progress after crossing 0: ${seenProgress}`);

  await wait(700);
  assert.equal(root.getAttribute("data-lid-state"), "off");
  assert.equal(lid.style.transform, "");
  assert.equal(lid.style.willChange, "");

  // Interruptible: start going from off back to open, reverse to closed mid-flight.
  await click(box.querySelector("#to-open"));
  await wait(60);
  const mid = Number.parseFloat(root.dataset.foldProgress ?? "0");
  assert.ok(mid < 0.99 && mid > -0.99, `expected live mid-flight progress, got ${mid}`);
  await click(box.querySelector("#to-closed"));
  await wait(900);
  assert.equal(root.getAttribute("data-lid-state"), "closed");
  assert.equal(lid.style.transform, "");
  assert.equal(lid.style.willChange, "");
});

test("FoldBox enforces inert, aria-hidden, and focus handover to trigger across closed, open, and off", async () => {
  function Demo() {
    const [state, setState] = React.useState("open");
    return h(
      FoldBox,
      {
        lidState: state,
        onLidStateChange: setState,
        speed: 4,
        trigger: h("button", { type: "button", id: "box-trigger", onClick: (e) => { e.preventDefault(); setState(state === "closed" ? "open" : "closed"); } }, "Lid"),
        lid: h("span", { id: "lid-out" }, "Lid top"),
        lidInside: h("span", { id: "lid-in" }, "Lid lining"),
      },
      h("button", { type: "button", id: "inside-btn" }, "Pick up"),
    );
  }

  const box = await render(h(Demo));
  const trigger = box.querySelector("#box-trigger");
  const content = box.querySelector('[data-slot="box-content"]');
  const outsideFace = box.querySelector('[data-slot="box-lid"] [data-side="outside"]');
  const insideFace = box.querySelector('[data-slot="box-lid"] [data-side="inside"]');

  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(box.querySelector(`#${cssEscape(trigger.getAttribute("aria-controls"))}`), content);

  // Open: content interactive, inside lid active, outside lid inert & aria-hidden.
  assert.ok(!content.hasAttribute("inert"));
  assert.ok(!insideFace.hasAttribute("inert"));
  assert.ok(outsideFace.hasAttribute("inert"));
  assert.equal(outsideFace.getAttribute("aria-hidden"), "true");

  // Focus inside box, then close -> focus hands back to trigger and content becomes inert.
  const insideBtn = box.querySelector("#inside-btn");
  await focus(insideBtn);
  assertFocus(insideBtn);

  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.ok(content.hasAttribute("inert"));
  assert.equal(content.getAttribute("aria-hidden"), "true");
  assertFocus(trigger);

  await wait(350);
  // Closed at rest: outside lid active, inside lid inert & aria-hidden.
  assert.ok(!outsideFace.hasAttribute("inert"));
  assert.ok(insideFace.hasAttribute("inert"));
  assert.equal(insideFace.getAttribute("aria-hidden"), "true");
});

test("FoldBox reduced motion cross-fades without rotation or travel", async () => {
  setReducedMotion(true);
  const box = await render(
    h(
      FoldBox,
      {
        defaultLidState: "closed",
        trigger: h("button", { type: "button", id: "t" }, "Cycle"),
        lid: h("span", null, "Top"),
        lidInside: h("span", null, "Lining"),
      },
      h("p", null, "Items"),
    ),
  );

  await click(box.querySelector("#t"));
  await wait(60);
  const lid = box.querySelector('[data-slot="box-lid"]');
  assert.equal(lid.style.transform, "");
  assert.equal(lid.style.willChange, "");
});

test("FoldBox server markup matches all three initial lid states", () => {
  for (const state of ["closed", "open", "off"]) {
    const html = renderToStaticMarkup(
      h(
        FoldBox,
        {
          defaultLidState: state,
          trigger: h("button", { type: "button" }, "Toggle"),
          lid: h("span", null, "Outside"),
          lidInside: h("span", null, "Inside"),
        },
        h("div", null, "Contents"),
      ),
    );
    assert.ok(html.includes(`data-lid-state="${state}"`), `missing state ${state}`);
    assert.ok(html.includes(`data-lid-rest="${state}"`), `missing rest ${state}`);
    if (state === "closed") {
      assert.ok(html.includes('aria-expanded="false"'));
    } else {
      assert.ok(html.includes('aria-expanded="true"'));
    }
  }
});

test("FoldBox does not paint destination state before next rAF on toggle, parent re-render, or mid-fold reversal, and clears transform at rest", async () => {
  const queued = [];
  const origRaf = globalThis.requestAnimationFrame;
  const origCancel = globalThis.cancelAnimationFrame;
  let nextId = 1;
  globalThis.requestAnimationFrame = window.requestAnimationFrame = (fn) => {
    const id = nextId++;
    queued.push({ id, fn });
    return id;
  };
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame = (id) => {
    const idx = queued.findIndex((q) => q.id === id);
    if (idx >= 0) queued.splice(idx, 1);
  };

  try {
    function Harness() {
      const [state, setState] = React.useState("closed");
      const [tick, setTick] = React.useState(0);
      return h(
        "div",
        null,
        h("button", { type: "button", id: "to-open", onClick: () => setState("open") }, "Open"),
        h("button", { type: "button", id: "to-off", onClick: () => setState("off") }, "Off"),
        h("button", { type: "button", id: "to-closed", onClick: () => setState("closed") }, "Close"),
        h("button", { type: "button", id: "rerender", onClick: () => setTick((t) => t + 1) }, `R:${tick}`),
        h(
          FoldBox,
          {
            lidState: state,
            onLidStateChange: setState,
            lid: h("span", null, "Outside"),
            lidInside: h("span", null, "Inside"),
          },
          h("p", null, `Contents ${tick}`),
        ),
      );
    }

    const box = await render(h(Harness));
    const lid = box.querySelector('[data-slot="box-lid"]');
    const outside = lid.querySelector('[data-side="outside"]');
    const inside = lid.querySelector('[data-side="inside"]');

    // Closed at rest: no transform: none left on resting faces.
    assert.equal(lid.getAttribute("data-lid-rest"), "closed");
    assert.equal(lid.style.transform, "");
    assert.equal(outside.style.transform, "");
    assert.equal(inside.style.transform, "");

    // Toggle closed -> open, BEFORE next rAF: must stay visually closed!
    await click(box.querySelector("#to-open"));
    assert.equal(lid.getAttribute("data-lid-rest"), "closed", "lid rest must not jump to open before first rAF");
    assert.equal(outside.style.visibility, "", "outside face must stay visible before first rAF");
    assert.equal(inside.style.visibility, "hidden", "inside face must stay hidden before first rAF");

    // Step several frames into mid-hinge.
    let now = performance.now();
    for (let i = 0; i < 6; i++) {
      now += 16;
      const batch = queued.splice(0);
      for (const item of batch) item.fn(now);
    }
    const midTransform = lid.style.transform;
    const midRest = lid.getAttribute("data-lid-rest");
    const midZ = lid.style.zIndex;
    assert.ok(midTransform.includes("rotateX("), `expected hinge rotateX mid-fold, got ${midTransform}`);

    // Parent re-render mid-fold changes nothing on screen.
    await click(box.querySelector("#rerender"));
    assert.equal(lid.style.transform, midTransform);
    assert.equal(lid.getAttribute("data-lid-rest"), midRest);
    assert.equal(lid.style.zIndex, midZ);

    // Reverse mid-fold to closed, BEFORE next rAF: stays at live mid-fold pose.
    await click(box.querySelector("#to-closed"));
    assert.equal(lid.style.transform, midTransform);
    assert.equal(lid.getAttribute("data-lid-rest"), midRest);
    assert.equal(lid.style.zIndex, midZ);
  } finally {
    globalThis.requestAnimationFrame = window.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = window.cancelAnimationFrame = origCancel;
  }
});

test("FoldBox lid click does not open the box, Fragment trigger is rejected, and docs snippet has trigger", async () => {
  const changes = [];
  const box = await render(
    h(
      FoldBox,
      {
        defaultLidState: "closed",
        onLidStateChange: (s) => changes.push(s),
        lid: h("span", null, "Outside"),
        lidInside: h("span", null, "Inside"),
      },
      h("p", null, "Tray"),
    ),
  );

  const lid = box.querySelector('[data-slot="box-lid"]');
  await click(lid);
  assert.deepEqual(changes, [], "clicking lid must not change lidState");
  assert.equal(lid.getAttribute("data-lid-rest"), "closed");

  assert.throws(
    () =>
      renderToStaticMarkup(
        h(
          FoldBox,
          {
            trigger: h(React.Fragment, null, "Lid"),
            lid: h("span", null, "Outside"),
          },
          h("p", null, "Tray"),
        ),
      ),
    /Fragment/i,
  );

  const docs = readFileSync("docs/fold-foundation.md", "utf8");
  const boxSection = docs.slice(docs.indexOf("### Box (`fold-box`)"));
  assert.match(boxSection, /<FoldBox[\s\S]*?trigger=/, "FoldBox docs snippet must include trigger");
});

test("FoldBox real change to off settles cleanly, supports all four hinges, and does not call getBoundingClientRect per frame", async () => {
  const hinges = [
    { hinge: "top", rot: "rotateX(", slideAxis: "y", slideSign: -1 },
    { hinge: "bottom", rot: "rotateX(", slideAxis: "y", slideSign: 1 },
    { hinge: "left", rot: "rotateY(", slideAxis: "x", slideSign: -1 },
    { hinge: "right", rot: "rotateY(", slideAxis: "x", slideSign: 1 },
  ];

  for (const cfg of hinges) {
    await cleanup();
    function Harness() {
      const [state, setState] = React.useState("closed");
      return h(
        "div",
        null,
        h("button", { type: "button", id: "to-open", onClick: () => setState("open") }, "Open"),
        h("button", { type: "button", id: "to-off", onClick: () => setState("off") }, "Off"),
        h(
          FoldBox,
          {
            lidState: state,
            onLidStateChange: setState,
            hinge: cfg.hinge,
            depth: 24,
            speed: 4,
            lid: h("span", null, "Outside"),
            lidInside: h("span", null, "Inside"),
          },
          h("button", { type: "button", id: "inner" }, "Inside"),
        ),
      );
    }

    const box = await render(h(Harness));
    const body = box.querySelector('[data-slot="box-body"]');
    const lid = box.querySelector('[data-slot="box-lid"]');
    const outside = lid.querySelector('[data-side="outside"]');
    const inside = lid.querySelector('[data-side="inside"]');
    const content = box.querySelector('[data-slot="box-content"]');

    // Spy on getBoundingClientRect after mount measurement.
    let rectCalls = 0;
    const origRect = body.getBoundingClientRect.bind(body);
    body.getBoundingClientRect = () => {
      rectCalls += 1;
      return origRect();
    };

    // Real transition closed -> off.
    await click(box.querySelector("#to-off"));
    let sawSlide = false;
    for (let i = 0; i < 16; i++) {
      await wait(16);
      const tf = lid.style.transform;
      const m = /translate3d\(([-\d.]+)px,\s*([-\d.]+)px,\s*([-\d.]+)px\)/.exec(tf);
      if (m) {
        const tx = Number.parseFloat(m[1]);
        const ty = Number.parseFloat(m[2]);
        const v = cfg.slideAxis === "x" ? tx : ty;
        if (Math.sign(v) === cfg.slideSign && Math.abs(v) > 2) sawSlide = true;
      }
    }
    assert.ok(sawSlide, `hinge=${cfg.hinge}: expected translate3d travel along ${cfg.slideAxis} (${cfg.slideSign})`);
    await wait(300);

    // Cleaned-up resting state after settling at "off".
    assert.equal(lid.getAttribute("data-lid-rest"), "off");
    assert.equal(lid.style.transform, "");
    assert.equal(lid.style.willChange, "");
    assert.equal(outside.style.transform, "");
    assert.equal(outside.style.visibility, "");
    assert.ok(!outside.hasAttribute("inert"));
    assert.equal(inside.style.visibility, "hidden");
    assert.ok(inside.hasAttribute("inert"));
    assert.ok(!content.hasAttribute("inert"));
    assert.equal(content.getAttribute("aria-hidden"), null);

    // Must not call getBoundingClientRect on every animation frame.
    assert.ok(rectCalls <= 1, `hinge=${cfg.hinge}: getBoundingClientRect called ${rectCalls} times during animation`);

    // Also verify hinge rotation axis for "open" on this hinge.
    await click(box.querySelector("#to-open"));
    let sawRotate = false;
    for (let i = 0; i < 16; i++) {
      await wait(16);
      if (lid.style.transform.includes(cfg.rot)) sawRotate = true;
    }
    assert.ok(sawRotate, `hinge=${cfg.hinge}: expected ${cfg.rot} when opening`);
  }
});

test("FoldBox interrupted reduced-motion fade starts from live progress and never shows an empty frame", async () => {
  setReducedMotion(true);
  const queued = [];
  const origRaf = globalThis.requestAnimationFrame;
  const origCancel = globalThis.cancelAnimationFrame;
  let nextId = 1;
  globalThis.requestAnimationFrame = window.requestAnimationFrame = (fn) => {
    const id = nextId++;
    queued.push({ id, fn });
    return id;
  };
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame = (id) => {
    const idx = queued.findIndex((q) => q.id === id);
    if (idx >= 0) queued.splice(idx, 1);
  };

  try {
    function Harness() {
      const [state, setState] = React.useState("closed");
      return h(
        "div",
        null,
        h("button", { type: "button", id: "to-open", onClick: () => setState("open") }, "Open"),
        h("button", { type: "button", id: "to-closed", onClick: () => setState("closed") }, "Close"),
        h(
          FoldBox,
          {
            lidState: state,
            onLidStateChange: setState,
            lid: h("span", null, "Outside"),
            lidInside: h("span", null, "Inside"),
          },
          h("p", null, "Tray"),
        ),
      );
    }

    const box = await render(h(Harness));
    const root = box.querySelector('[data-fold-component="box"]');
    const lid = box.querySelector('[data-slot="box-lid"]');
    const outside = lid.querySelector('[data-side="outside"]');
    const inside = lid.querySelector('[data-side="inside"]');

    // Start reduced-motion fade closed (0) -> open (-1).
    await click(box.querySelector("#to-open"));
    let now = performance.now();
    let minCombined = Infinity;
    for (let i = 0; i < 3; i++) {
      now += 16;
      const batch = queued.splice(0);
      for (const item of batch) item.fn(now);
      const lidOp = lid.style.opacity === "" ? 1 : Number.parseFloat(lid.style.opacity);
      const outOp = outside.style.visibility === "hidden" ? 0 : Number.parseFloat(outside.style.opacity || "1") * lidOp;
      const inOp = inside.style.visibility === "hidden" ? 0 : Number.parseFloat(inside.style.opacity || "1") * lidOp;
      minCombined = Math.min(minCombined, outOp + inOp);
    }
    assert.ok(
      minCombined >= 0.9,
      `reduced-motion cross-fade must never show an empty frame; min combined opacity was ${minCombined}`,
    );

    const midP = Number.parseFloat(root.dataset.foldProgress);
    assert.ok(midP < -0.15 && midP > -0.85, `expected mid-fade progress in (-0.85, -0.15), got ${midP}`);

    // Interrupt mid-fade back to closed (0): must start from live progress without snapping.
    await click(box.querySelector("#to-closed"));
    now += 16;
    const batch = queued.splice(0);
    for (const item of batch) item.fn(now);
    const afterInterrupt = Number.parseFloat(root.dataset.foldProgress);
    assert.ok(
      Math.abs(afterInterrupt - midP) < 0.25 && afterInterrupt > midP,
      `interrupted reduced-motion fade must reverse smoothly from ${midP}, got ${afterInterrupt}`,
    );
  } finally {
    globalThis.requestAnimationFrame = window.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = window.cancelAnimationFrame = origCancel;
  }
});

test("FoldBox uses shade() from paper.ts instead of Math.sin", () => {
  const src = readFileSync("registry/fold-ui/fold-box/fold-box.tsx", "utf8");
  assert.ok(!src.includes("Math.sin"), "fold-box.tsx must use shade() from paper.ts, not Math.sin");
  assert.match(src, /\bshade\(/, "fold-box.tsx must call shade()");
});
