import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, click, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const primitives = await import("@/registry/fold-ui/lib/fold-ui/fold-primitives");
const { Crease, Sheet, resolveCornerLeg } = primitives;

afterEach(async () => {
  setReducedMotion(false);
  await cleanup();
});

const h = React.createElement;

function applyRenderedAxisAt180(corner, width, height, leg, transformStr) {
  const match = /rotate3d\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,/.exec(transformStr);
  assert.ok(match, `expected rotate3d(...) transform for ${corner}, got ${transformStr}`);
  const ax = Number.parseFloat(match[1]);
  const ay = Number.parseFloat(match[2]);
  const boxX = corner === "top-right" || corner === "bottom-right" ? width - leg : 0;
  const boxY = corner === "bottom-left" || corner === "bottom-right" ? height - leg : 0;
  const tipLocalX = corner === "top-right" || corner === "bottom-right" ? leg : 0;
  const tipLocalY = corner === "bottom-left" || corner === "bottom-right" ? leg : 0;
  const cx = leg / 2;
  const cy = leg / 2;
  const vx = tipLocalX - cx;
  const vy = tipLocalY - cy;
  const norm = Math.hypot(ax, ay);
  const ux = ax / norm;
  const uy = ay / norm;
  const dot = ux * vx + uy * vy;
  const rx = -vx + 2 * ux * dot;
  const ry = -vy + 2 * uy * dot;
  return { x: Math.round(boxX + cx + rx), y: Math.round(boxY + cy + ry) };
}

test("cornerTipLanding test-only helper is not exported from fold-primitives", () => {
  assert.equal("cornerTipLanding" in primitives, false);
});

test("rendered rotate3d axis lands each corner tip at (size, size) inward and meets at centre at 50% on a square", async () => {
  const w = 240;
  const hgt = 160;
  const size = 40;
  const expected = {
    "top-left": { x: 40, y: 40 },
    "top-right": { x: 200, y: 40 },
    "bottom-left": { x: 40, y: 120 },
    "bottom-right": { x: 200, y: 120 },
  };

  const box = await render(
    h(
      Crease,
      {
        mode: "corner",
        corner: ["top-left", "top-right", "bottom-left", "bottom-right"],
        size: `${size}px`,
        open: true,
        progress: 0.5,
        "data-test-width": String(w),
        "data-test-height": String(hgt),
      },
      h(Sheet, null, "Rect"),
    ),
  );

  for (const corner of Object.keys(expected)) {
    const leaf = box.querySelector(`[data-fold-corner="${corner}"]`);
    assert.ok(leaf, `missing leaf for ${corner}`);
    assert.deepEqual(
      applyRenderedAxisAt180(corner, w, hgt, size, leaf.style.transform),
      expected[corner],
    );
  }

  // Square sheet with size="50%" and all four corners: all tips meet at exact centre.
  const sq = 200;
  const leg = resolveCornerLeg("50%", sq, sq);
  assert.equal(leg, 100);
  for (const corner of Object.keys(expected)) {
    const leaf = box.querySelector(`[data-fold-corner="${corner}"]`);
    assert.deepEqual(
      applyRenderedAxisAt180(corner, sq, sq, leg, leaf.style.transform),
      { x: 100, y: 100 },
    );
  }
});

test("resolveCornerLeg handles non-square percentages, negative clamping, and em vs rem font sizes", () => {
  assert.equal(resolveCornerLeg("25%", 320, 160), 40);
  assert.equal(resolveCornerLeg("25%", 160, 320), 40);
  assert.equal(resolveCornerLeg("80%", 320, 160), 80);
  assert.equal(resolveCornerLeg("120px", 320, 160), 80);
  assert.equal(resolveCornerLeg("30px", 320, 160), 30);
  assert.equal(resolveCornerLeg(undefined, 200, 120), 30);

  // Negative sizes clamp to 0.
  assert.equal(resolveCornerLeg(-20, 200, 200), 0);
  assert.equal(resolveCornerLeg("-20px", 200, 200), 0);
  assert.equal(resolveCornerLeg("-10%", 200, 200), 0);
  assert.equal(resolveCornerLeg("-2em", 200, 200, 16, 24), 0);
  assert.equal(resolveCornerLeg("-2rem", 200, 200, 16, 24), 0);

  // rem uses root font size; em uses element's own font size.
  assert.equal(resolveCornerLeg("2rem", 200, 200, 16, 24), 32);
  assert.equal(resolveCornerLeg("2em", 200, 200, 16, 24), 48);
});

test("Crease mode=corner resolves em against element font-size and rem against root font-size in DOM", async () => {
  const prevRootFont = document.documentElement.style.fontSize;
  document.documentElement.style.fontSize = "16px";
  try {
    const box = await render(
      h(
        Crease,
        {
          mode: "corner",
          corner: "top-right",
          size: "2em",
          open: false,
          style: { fontSize: "24px" },
          "data-test-width": "200",
          "data-test-height": "200",
        },
        h(Sheet, null, "EM"),
      ),
    );
    const root = box.querySelector('[data-fold-mode="corner"]');
    assert.equal(root.style.getPropertyValue("--fold-corner-size"), "48px");
  } finally {
    document.documentElement.style.fontSize = prevRootFont;
  }
});

test("Crease mode=corner does not paint destination state before next rAF on toggle or mid-fold reversal", async () => {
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
      const [open, setOpen] = React.useState(true);
      const [tick, setTick] = React.useState(0);
      return h(
        "div",
        null,
        h("button", { type: "button", id: "toggle", onClick: () => setOpen((v) => !v) }, "Toggle"),
        h("button", { type: "button", id: "rerender", onClick: () => setTick((t) => t + 1) }, `R:${tick}`),
        h(
          Crease,
          {
            mode: "corner",
            corner: "top-right",
            size: "40px",
            open,
            "data-test-width": "160",
            "data-test-height": "160",
          },
          h(Sheet, null, `Body ${tick}`),
        ),
      );
    }

    const box = await render(h(Harness));
    const root = box.querySelector('[data-fold-mode="corner"]');
    const body = root.querySelector(".fold-corner-body");
    const leaf = root.querySelector(".fold-corner-leaf");
    const back = leaf.querySelector('[data-side="back"]');

    // Resting open initially.
    assert.equal(root.getAttribute("data-state"), "open");
    assert.equal(leaf.style.visibility, "hidden");
    assert.equal(body.style.clipPath, "");

    const mutations = [];
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "attributes") {
          mutations.push({
            target: r.target.className || r.target.tagName,
            attr: r.attributeName,
          });
        }
      }
    });
    mo.observe(root, { attributes: true, subtree: true });

    // Toggle open -> closed, BEFORE any animation frame runs: must still look open!
    await click(box.querySelector("#toggle"));
    assert.equal(root.getAttribute("data-state"), "open", "data-state must not jump to closed before first frame");
    assert.equal(leaf.style.visibility, "hidden", "leaf must not jump to closed before first frame");
    assert.equal(body.style.clipPath, "", "body must not clip to closed before first frame");
    assert.equal(back.style.visibility, "hidden", "back face must stay hidden before first frame");
    assert.deepEqual(mutations, [], `React must not write paint-owned styles/attrs on toggle before rAF, got: ${JSON.stringify(mutations)}`);

    // Advance a few frames into mid-fold.
    mo.disconnect();
    let now = performance.now();
    for (let i = 0; i < 4; i++) {
      now += 16;
      const batch = queued.splice(0);
      for (const item of batch) item.fn(now);
    }
    const midTransform = leaf.style.transform;
    const midClip = body.style.clipPath;
    const midState = root.getAttribute("data-state");
    assert.ok(midTransform.includes("rotate3d("), "expected mid-fold transform");

    // Parent re-render mid-fold must not clobber live styles or mutate paint-owned attrs.
    mutations.length = 0;
    mo.observe(root, { attributes: true, subtree: true });
    await click(box.querySelector("#rerender"));
    assert.equal(leaf.style.transform, midTransform, "parent re-render must not alter leaf transform");
    assert.equal(body.style.clipPath, midClip, "parent re-render must not alter body clipPath");
    assert.deepEqual(mutations, [], `parent re-render must not mutate paint-owned styles/attrs, got: ${JSON.stringify(mutations)}`);

    // Reverse mid-fold (closed -> open), BEFORE next rAF: must stay at live mid-fold state!
    mutations.length = 0;
    await click(box.querySelector("#toggle"));
    assert.equal(root.getAttribute("data-state"), midState, "mid-fold reversal must not jump data-state before rAF");
    assert.equal(leaf.style.transform, midTransform, "mid-fold reversal must not snap to open before rAF");
    assert.equal(body.style.clipPath, midClip, "mid-fold reversal must not clear body clip before rAF");
    assert.deepEqual(mutations, [], `mid-fold reversal must not mutate paint-owned styles/attrs before rAF, got: ${JSON.stringify(mutations)}`);
    mo.disconnect();
  } finally {
    globalThis.requestAnimationFrame = window.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = window.cancelAnimationFrame = origCancel;
  }
});

test("Crease mode=corner renders integer legs on odd sizes, hides fully covered body, clears transform at rest, and uses single seam rules", async () => {
  const box = await render(
    h(
      Crease,
      {
        mode: "corner",
        corner: ["top-left", "top-right", "bottom-left", "bottom-right"],
        size: "50%",
        open: false,
        "data-test-width": "145",
        "data-test-height": "145",
      },
      h(Sheet, { tone: "surface" }, h("button", { type: "button", id: "live-child" }, "Inside")),
    ),
  );

  const root = box.querySelector('[data-fold-mode="corner"]');
  // Odd size 145px -> ceil(72.5) = 73px (no half-pixel legs).
  assert.equal(root.style.getPropertyValue("--fold-corner-size"), "73px");

  // Children appear exactly once (never duplicated into corner flaps).
  assert.equal(box.querySelectorAll("#live-child").length, 1);

  // Fully covered body is hidden so zero text can show through seams.
  const body = root.querySelector(".fold-corner-body");
  assert.equal(body.style.visibility, "hidden");

  // Resting closed leaves and faces leave no `transform: none` and use single-side seams.
  const leaves = root.querySelectorAll("[data-fold-corner]");
  assert.equal(leaves.length, 4);
  for (const leaf of leaves) {
    assert.equal(leaf.style.transform, "");
    assert.equal(leaf.style.willChange, "");
    const front = leaf.querySelector('[data-side="front"]');
    const back = leaf.querySelector('[data-side="back"]');
    assert.equal(front.style.transform, "");
    assert.equal(back.style.transform, "", "resting back face must clear transform, not set transform: none");
    assert.ok(back.querySelector("svg.fold-corner-crease line"), "diagonal crease must use real SVG line for forced-colors");
  }

  // Joined seams suppress duplicate borders on top-left/top-right/bottom-left.
  assert.equal(root.querySelector('[data-fold-corner="top-left"]').getAttribute("data-seam-right"), "shared");
  assert.equal(root.querySelector('[data-fold-corner="top-left"]').getAttribute("data-seam-bottom"), "shared");
  assert.equal(root.querySelector('[data-fold-corner="bottom-right"]').getAttribute("data-seam-right"), null);
  assert.equal(root.querySelector('[data-fold-corner="bottom-right"]').getAttribute("data-seam-bottom"), null);
});

test("Crease mode=corner shades front face via shade(), swaps to flat open at 1 - 3e-3, and ships grain + forced-colors borders", async () => {
  // At progress = 0.75 (angle = 45deg), front face is visible and shaded.
  const midBox = await render(
    h(
      Crease,
      {
        mode: "corner",
        corner: "top-right",
        size: "40px",
        open: true,
        progress: 0.75,
        creaseOpacity: 0.4,
      },
      h(Sheet, null, "Note"),
    ),
  );
  const frontShade = midBox.querySelector('[data-side="front"] .fold-corner-shade');
  assert.ok(frontShade, "front face must have a shade layer");
  const expectedFrontShade = (1 - Math.cos((45 * Math.PI) / 180)) * 0.4;
  assert.ok(
    Math.abs(Number.parseFloat(frontShade.style.opacity) - expectedFrontShade) < 0.01,
    `expected front shade ~${expectedFrontShade.toFixed(3)}, got ${frontShade.style.opacity}`,
  );

  // At progress = 1 - 2e-3 (>= 1 - 3e-3), swaps cleanly to flat sheet.
  await cleanup();
  const nearFlatBox = await render(
    h(
      Crease,
      {
        mode: "corner",
        corner: "top-right",
        size: "40px",
        open: true,
        progress: 1 - 2e-3,
      },
      h(Sheet, null, "Note"),
    ),
  );
  const nearRoot = nearFlatBox.querySelector('[data-fold-mode="corner"]');
  assert.equal(nearRoot.querySelector(".fold-corner-leaf").style.visibility, "hidden");
  assert.equal(nearRoot.querySelector(".fold-corner-body").style.clipPath, "");

  // CSS checks: grain on both corner faces + forced-colors uses borders/SVG, not box-shadow/background-image.
  const css = readFileSync("registry/fold-ui/lib/fold-ui/fold-foundation.css", "utf8");
  assert.match(css, /\.fold-corner-face::before\s*\{[^}]*--fold-washi[^}]*--fold-grain/s);
  const forcedBlock = css.slice(css.indexOf("@media (forced-colors: active)"));
  assert.ok(!/\.fold-corner[^{]*\{[^}]*box-shadow/s.test(forcedBlock), "forced-colors must not rely on box-shadow for corner");
  assert.ok(!/\.fold-corner[^{]*\{[^}]*background-image/s.test(forcedBlock), "forced-colors must not rely on background-image for corner");
  assert.ok(forcedBlock.includes(".fold-corner-crease"), "forced-colors must style .fold-corner-crease SVG line");
});

test("Crease mode=corner reduced motion cross-fades cleanly without rotation or empty frame", async () => {
  setReducedMotion(true);
  const box = await render(
    h(
      Crease,
      {
        mode: "corner",
        corner: "bottom-left",
        open: false,
        progress: 0.5,
      },
      h(Sheet, null, "Card"),
    ),
  );

  const leaf = box.querySelector(".fold-corner-leaf");
  const front = box.querySelector('[data-side="front"]');
  const back = box.querySelector('[data-side="back"]');
  assert.equal(leaf.style.transform, "");
  assert.equal(leaf.style.willChange, "");
  assert.equal(front.style.opacity, "0.5");
  assert.equal(back.style.opacity, "0.5");
});

test("Crease mode=corner server markup gives equal-leg percentage sizing and clamps negative sizes", () => {
  const openHtml = renderToStaticMarkup(
    h(Crease, { mode: "corner", corner: "top-left", open: true }, h("div", null, "Open")),
  );
  const closedPctHtml = renderToStaticMarkup(
    h(Crease, { mode: "corner", corner: "top-left", size: "25%", open: false }, h("div", null, "Closed")),
  );
  const negHtml = renderToStaticMarkup(
    h(Crease, { mode: "corner", corner: "top-left", size: "-20px", open: false }, h("div", null, "Neg")),
  );

  assert.ok(openHtml.includes('data-fold-mode="corner"'));
  assert.ok(openHtml.includes('data-state="open"'));
  assert.ok(!openHtml.includes("clip-path:polygon"));

  // Percentage size uses cqmin for equal legs on non-square sheets on SSR.
  assert.ok(closedPctHtml.includes('data-state="closed"'));
  assert.ok(closedPctHtml.includes("25cqmin"), "expected 25cqmin equal-leg leaf sizing in SSR markup");

  // Negative size clamps to 0px in SSR markup.
  assert.ok(!negHtml.includes("-20px"), "negative size must be clamped to 0px in SSR markup");
});

test("Crease mode=corner calls onSettle when transitioning open to closed", async () => {
  const settled = [];
  function Toggle() {
    const [open, setOpen] = React.useState(true);
    return h(
      "div",
      null,
      h("button", { type: "button", id: "toggle", onClick: () => setOpen((v) => !v) }, "Toggle"),
      h(
        Crease,
        {
          mode: "corner",
          corner: "top-left",
          open,
          speed: 4,
          onSettle: (p) => settled.push(p),
        },
        h("div", null, "Cloth"),
      ),
    );
  }
  const box = await render(h(Toggle));
  await click(box.querySelector("#toggle"));
  await wait(350);
  assert.ok(settled.includes(0), `expected settle at 0, got ${JSON.stringify(settled)}`);
});
