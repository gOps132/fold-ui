import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, click, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  Crease,
  Sheet,
  cornerTipLanding,
  resolveCornerLeg,
} = await import("@/registry/fold-ui/lib/fold-ui/fold-primitives");

afterEach(async () => {
  setReducedMotion(false);
  await cleanup();
});

const h = React.createElement;

test("cornerTipLanding places each corner tip at (size, size) inward and meets at centre at 50% on a square", () => {
  const w = 240;
  const hgt = 160;
  const size = 40;

  assert.deepEqual(cornerTipLanding("top-left", w, hgt, size), { x: 40, y: 40 });
  assert.deepEqual(cornerTipLanding("top-right", w, hgt, size), { x: 200, y: 40 });
  assert.deepEqual(cornerTipLanding("bottom-left", w, hgt, size), { x: 40, y: 120 });
  assert.deepEqual(cornerTipLanding("bottom-right", w, hgt, size), { x: 200, y: 120 });

  // Square sheet with size="50%" and all four corners: all tips meet at the exact centre.
  const sq = 200;
  const leg = resolveCornerLeg("50%", sq, sq);
  assert.equal(leg, 100);
  for (const corner of ["top-left", "top-right", "bottom-left", "bottom-right"]) {
    assert.deepEqual(cornerTipLanding(corner, sq, sq, leg), { x: 100, y: 100 });
  }
});

test("resolveCornerLeg produces equal legs on a non-square sheet and clamps so corners never meet past the middle", () => {
  // 25% on a 320x160 sheet uses min(320, 160) = 160 -> leg = 40 (45-degree crease).
  assert.equal(resolveCornerLeg("25%", 320, 160), 40);
  assert.equal(resolveCornerLeg("25%", 160, 320), 40);
  // 80% is clamped to 50% of the shorter side -> 80px.
  assert.equal(resolveCornerLeg("80%", 320, 160), 80);
  // Fixed length larger than half the shorter side is clamped.
  assert.equal(resolveCornerLeg("120px", 320, 160), 80);
  assert.equal(resolveCornerLeg("30px", 320, 160), 30);
  // Default size is 25%.
  assert.equal(resolveCornerLeg(undefined, 200, 120), 30);
});

test("Crease mode=corner renders equal-leg corner boxes on a non-square sheet without duplicating children", async () => {
  const box = await render(
    h(
      Crease,
      {
        mode: "corner",
        corner: ["top-left", "top-right", "bottom-left", "bottom-right"],
        size: "25%",
        open: false,
        "data-test-width": "320",
        "data-test-height": "160",
      },
      h(Sheet, { tone: "surface" }, h("button", { type: "button", id: "live-child" }, "Inside")),
    ),
  );

  const root = box.querySelector('[data-fold-primitive="crease"][data-fold-mode="corner"]');
  assert.ok(root);
  assert.equal(root.getAttribute("data-state"), "closed");
  // Equal legs: 25% of min(320, 160) = 40px.
  assert.equal(root.style.getPropertyValue("--fold-corner-size"), "40px");

  // Children appear exactly once (never duplicated into corner flaps).
  assert.equal(box.querySelectorAll("#live-child").length, 1);

  const flaps = box.querySelectorAll("[data-fold-corner]");
  assert.equal(flaps.length, 4);

  // Body is clipped so the vacated corner triangles expose what is behind the sheet.
  const body = root.querySelector(".fold-corner-body");
  assert.ok(body);
  assert.ok(body.style.clipPath.includes("polygon("));

  // At flat folded rest (progress=0), transform and will-change are cleared.
  for (const leaf of flaps) {
    assert.equal(leaf.style.transform, "");
    assert.equal(leaf.style.willChange, "");
    const front = leaf.querySelector('[data-side="front"]');
    const back = leaf.querySelector('[data-side="back"]');
    assert.equal(front.getAttribute("aria-hidden"), "true");
    assert.ok(front.hasAttribute("inert"));
    assert.equal(back.getAttribute("aria-hidden"), "true");
  }
});

test("Crease mode=corner rotates mid-fold via progress and clears transform/will-change at flat open rest", async () => {
  const box = await render(
    h(
      Crease,
      {
        mode: "corner",
        corner: "top-right",
        size: "40px",
        open: true,
        progress: 0.5,
      },
      h(Sheet, null, "Note"),
    ),
  );

  const root = box.querySelector('[data-fold-primitive="crease"][data-fold-mode="corner"]');
  const leaf = root.querySelector(".fold-corner-leaf");
  const body = root.querySelector(".fold-corner-body");
  assert.ok(leaf.style.transform.includes("rotate3d("));
  assert.ok(leaf.style.transform.includes("90"));
  assert.equal(leaf.style.willChange, "transform");
  assert.ok(body.style.clipPath.includes("polygon("));

  // Re-render flat open (progress=1).
  await cleanup();
  const openBox = await render(
    h(
      Crease,
      {
        mode: "corner",
        corner: "top-right",
        size: "40px",
        open: true,
        progress: 1,
      },
      h(Sheet, null, "Note"),
    ),
  );
  const openRoot = openBox.querySelector('[data-fold-primitive="crease"][data-fold-mode="corner"]');
  const openLeaf = openRoot.querySelector(".fold-corner-leaf");
  const openBody = openRoot.querySelector(".fold-corner-body");
  assert.equal(openRoot.getAttribute("data-state"), "open");
  assert.equal(openLeaf.style.transform, "");
  assert.equal(openLeaf.style.willChange, "");
  assert.equal(openBody.style.clipPath, "");
});

test("Crease mode=corner uses opacity cross-fade with no rotation under reduced motion", async () => {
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
  const back = box.querySelector('[data-side="back"]');
  assert.equal(leaf.style.transform, "");
  assert.equal(leaf.style.willChange, "");
  assert.equal(back.style.opacity, "0.5");
});

test("Crease mode=corner server markup matches each initial state without flashing", () => {
  const openHtml = renderToStaticMarkup(
    h(Crease, { mode: "corner", corner: "top-left", open: true }, h("div", null, "Open")),
  );
  const closedHtml = renderToStaticMarkup(
    h(Crease, { mode: "corner", corner: "top-left", open: false }, h("div", null, "Closed")),
  );

  assert.ok(openHtml.includes('data-fold-mode="corner"'));
  assert.ok(openHtml.includes('data-state="open"'));
  assert.ok(!openHtml.includes("clip-path:polygon"));

  assert.ok(closedHtml.includes('data-fold-mode="corner"'));
  assert.ok(closedHtml.includes('data-state="closed"'));
  assert.ok(closedHtml.includes("polygon("));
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
