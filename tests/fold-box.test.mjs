import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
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
