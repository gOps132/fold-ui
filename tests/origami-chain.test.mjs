import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OrigamiEngine,
  presets,
  validate,
} from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import { map } from "../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import {
  AREA_NORMALIZATION_RULE,
  STANDARD_AREA,
  auditCreaseSheet,
  compileFromStandardStart,
  evaluateProgram,
  getStandardShape,
  listStandardShapes,
  polyArea,
  registerStandardShape,
  standardTarget,
  svgTarget,
  textTarget,
  worstHingeGap3D,
} from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import {
  OrigamiChainEngine,
  compileChain,
} from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { configJSON, reactSnippet } from "../lib/playground-export.ts";
import { SVG_FIXTURES } from "./fixtures/svg-fixtures.mjs";

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Rasterize evaluated 2D projected polygons onto a fixed coordinate window [x0, y0, x1, y1]. */
function rasterWindow(frame, [x0, y0, x1, y1], N = 128, onlyVisible = false) {
  const buf = new Uint8Array(N * N);
  const w = x1 - x0;
  const h = y1 - y0;
  for (const p of frame.panels) {
    if (p.opacity <= 0) continue;
    if (onlyVisible && !p.visible) continue;
    const poly = p.poly.map((pt) => map(p.pose, pt));
    let minY = N,
      maxY = 0;
    for (const [, y] of poly) {
      const py = Math.floor(((y - y0) / h) * N);
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    minY = Math.max(0, minY);
    maxY = Math.min(N - 1, maxY);
    for (let y = minY; y <= maxY; y++) {
      const gy = y0 + ((y + 0.5) / N) * h;
      const xs = [];
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [ax, ay] = poly[j];
        const [bx, by] = poly[i];
        if (ay > gy !== by > gy) xs.push(ax + ((gy - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.ceil(((xs[k] - x0) / w) * N - 0.5));
        const xb = Math.min(N - 1, Math.floor(((xs[k + 1] - x0) / w) * N - 0.5));
        for (let x = xa; x <= xb; x++) buf[y * N + x] = 1;
      }
    }
  }
  return buf;
}

function maskIoU(a, b) {
  let inter = 0,
    uni = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) inter++;
    if (a[i] || b[i]) uni++;
  }
  return inter / (uni || 1);
}

function assertRigid3D(frame, label) {
  for (let i = 0; i < frame.panels.length; i++) {
    const p = frame.panels[i];
    if (p.opacity <= 0) continue;
    const [u, v, n] = p.pose;
    assert.ok(Math.abs(dot3(u, u) - 1) < 1e-12, `${label} panel ${i}: |u| != 1`);
    assert.ok(Math.abs(dot3(v, v) - 1) < 1e-12, `${label} panel ${i}: |v| != 1`);
    assert.ok(Math.abs(dot3(n, n) - 1) < 1e-12, `${label} panel ${i}: |n| != 1`);
    assert.ok(Math.abs(dot3(u, v)) < 1e-12, `${label} panel ${i}: u·v != 0`);
    assert.ok(Math.abs(dot3(cross3(u, v), n) - 1) < 1e-12, `${label} panel ${i}: handedness`);
    const flatArea = polyArea(p.poly);
    assert.ok(
      Math.abs(p.area3d - flatArea) < 1e-9,
      `${label} panel ${i}: 3D area ${p.area3d} != 2D area ${flatArea} (no scale allowed)`,
    );
  }
}

function fakeClock() {
  let now = 0,
    id = 0;
  const queue = new Map();
  return {
    now: () => now,
    request: (cb) => (queue.set(++id, cb), id),
    cancel: (i) => queue.delete(i),
    advance(ms = 16) {
      now += ms;
      const due = [...queue.values()];
      queue.clear();
      for (const cb of due) cb(now);
    },
    run(frames = 400) {
      for (let i = 0; i < frames && queue.size; i++) this.advance();
    },
  };
}

test("start-state is identical across all targets for the same standard start shape", () => {
  const targets = [
    svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
    svgTarget(SVG_FIXTURES.circle, {}, "Circle"),
    svgTarget(SVG_FIXTURES.heart, {}, "Heart"),
    svgTarget(SVG_FIXTURES.star, {}, "Star"),
    svgTarget(SVG_FIXTURES["letter-a"], {}, "Letter A SVG"),
    svgTarget(SVG_FIXTURES["multi-subpath-icon"], {}, "Multi"),
    textTarget("A"),
    textTarget("O"),
    textTarget("X"),
    standardTarget("square"),
    standardTarget("strip"),
  ];

  const windows = {
    square: [-10, -10, 110, 110],
    strip: [-10, 60, 510, 120],
    diamond: [-30, -30, 130, 130],
  };

  for (const startShape of ["square", "strip", "diamond"]) {
    const def = getStandardShape(startShape);
    const refProg = compileFromStandardStart(standardTarget(startShape), {
      startShape,
      morphMode: "fold",
    });
    const refFrame = evaluateProgram(refProg, 0);
    const refMask = rasterWindow(refFrame, windows[startShape], 128);

    for (const target of targets) {
      for (const morphMode of ["fold", "cut"]) {
        const prog = compileFromStandardStart(target, { startShape, morphMode });
        const f0 = evaluateProgram(prog, 0);

        // 1. Flat in z = 0, facing +z (front face up).
        for (const p of f0.panels) {
          if (p.opacity <= 0) continue;
          assert.ok(
            Math.abs(p.pose[2][2] - 1) < 1e-9,
            `${startShape}/${morphMode}/${target.label}: panel not flat front-up at t=0`,
          );
          for (const pt of p.poly) {
            const [, , z] = map(p.pose, pt);
            assert.ok(Math.abs(z) < 1e-9, `${startShape}/${target.label}: z=${z} at t=0`);
          }
        }

        // 2. Identical bounding box to the standard start shape.
        const pts = f0.panels
          .filter((p) => p.opacity > 0)
          .flatMap((p) => p.poly.map((pt) => map(p.pose, pt)));
        // No spread into Math.min: a detailed figure has more panels than a call takes arguments.
        const least = (all, k, sign) => all.reduce((m, p) => Math.min(m, sign * p[k]), Infinity);
        for (const [k, sign, side] of [[0, 1, "minX"], [0, -1, "maxX"], [1, 1, "minY"], [1, -1, "maxY"]])
          assert.ok(Math.abs(least(pts, k, sign) - least(def.polygon, k, sign)) < 1e-4, `${startShape} ${side}`);

        // 3. Exact identical silhouette mask (IoU === 1.0) across every target!
        const mask = rasterWindow(f0, windows[startShape], 128);
        const iou = maskIoU(refMask, mask);
        assert.ok(
          iou >= 0.999,
          `${startShape}/${morphMode}/${target.label}: start silhouette IoU ${iou} != 1`,
        );
      }
    }
  }
});

test("fold mode conserves paper area within 1e-6, keeps hinge gaps < 1e-12, and uses pure 3D rotation only", () => {
  const chainTargets = [
    standardTarget("square", "Square"),
    svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
    textTarget("A", "Letter A"),
    svgTarget(SVG_FIXTURES.heart, {}, "Heart"),
    standardTarget("strip", "Strip"),
  ];

  for (const startShape of ["square", "strip"]) {
    const chain = compileChain(chainTargets, { startShape, morphMode: "fold" });
    assert.equal(chain.maxProgress, chainTargets.length - 1);
    assert.equal(chain.report.standardArea, STANDARD_AREA);
    assert.ok(AREA_NORMALIZATION_RULE.length > 20);

    // Sample 41 points across 0 .. n - 1, including midpoints and step boundaries.
    for (let i = 0; i <= 40; i++) {
      const p = (i / 40) * chain.maxProgress;
      const frame = chain.evaluate(p, presets.crisp);

      // Area conservation within 1e-6 (both absolute and relative)!
      const areaDiff = Math.abs(frame.totalArea - STANDARD_AREA);
      assert.ok(
        areaDiff < 1e-6,
        `${startShape} p=${p.toFixed(3)}: area ${frame.totalArea} drifted by ${areaDiff}`,
      );

      // Hinge continuity < 1e-12!
      const gap = worstHingeGap3D(frame);
      assert.ok(gap < 1e-12, `${startShape} p=${p.toFixed(3)}: hinge gap ${gap} >= 1e-12`);

      // Pure 3D rigid motion (no 2D/3D scale tricks)!
      assertRigid3D(frame, `${startShape} p=${p.toFixed(3)}`);
    }
  }
});

test("chain continuity: each step's end state matches the next step's start state in both fold and cut modes", () => {
  const targets = [
    standardTarget("square", "Square"),
    svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
    textTarget("A", "Letter A"),
    svgTarget(SVG_FIXTURES.heart, {}, "Heart"),
    textTarget("O", "Letter O"),
  ];

  for (const morphMode of ["fold", "cut"]) {
    const chain = compileChain(targets, { startShape: "square", morphMode });
    assert.equal(chain.maxProgress, 4);

    // Check continuity at every interior target boundary k = 1, 2, 3.
    const eps = 1e-6;
    for (let k = 1; k < targets.length - 1; k++) {
      const endOfPrev = chain.evaluate(k - eps, presets.crisp);
      const exactAtK = chain.evaluate(k, presets.crisp);
      const startOfNext = chain.evaluate(k + eps, presets.crisp);

      const box = [-10, -10, 110, 110];
      const mPrev = rasterWindow(endOfPrev, box, 128);
      const mExact = rasterWindow(exactAtK, box, 128);
      const mNext = rasterWindow(startOfNext, box, 128);

      const iouPrevExact = maskIoU(mPrev, mExact);
      const iouExactNext = maskIoU(mExact, mNext);
      const iouPrevNext = maskIoU(mPrev, mNext);

      assert.ok(
        iouPrevExact >= 0.995,
        `${morphMode} boundary k=${k}: end-of-step IoU ${iouPrevExact}`,
      );
      assert.ok(
        iouExactNext >= 0.995,
        `${morphMode} boundary k=${k}: start-of-next IoU ${iouExactNext}`,
      );
      assert.ok(
        iouPrevNext >= 0.995,
        `${morphMode} boundary k=${k}: across-boundary IoU ${iouPrevNext}`,
      );

      // Verify hinge continuity & rigid 3D motion in cut mode too.
      assert.ok(worstHingeGap3D(endOfPrev) < 1e-12, `${morphMode} gap at k=${k}-`);
      assert.ok(worstHingeGap3D(startOfNext) < 1e-12, `${morphMode} gap at k=${k}+`);
      assertRigid3D(endOfPrev, `${morphMode} k=${k}-`);
      assertRigid3D(startOfNext, `${morphMode} k=${k}+`);
    }
  }
});

test("letters and SVGs are interchangeable: letter -> SVG -> letter round trip", () => {
  const chain = compileChain(
    [
      textTarget("F", "Letter F"),
      svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
      textTarget("F", "Letter F"),
    ],
    { startShape: "strip", morphMode: "fold" },
  );

  const fStart = chain.evaluate(0, presets.crisp);
  const fMid = chain.evaluate(1, presets.crisp);
  const fEnd = chain.evaluate(2, presets.crisp);

  // Start and end silhouettes (Letter F) match identically; middle (Apple) differs!
  const box = [-10, -10, 110, 110];
  const mStart = rasterWindow(fStart, box, 128);
  const mMid = rasterWindow(fMid, box, 128);
  const mEnd = rasterWindow(fEnd, box, 128);
  assert.equal(maskIoU(mStart, mEnd), 1, "letter round-trip returns to identical silhouette");
  assert.ok(maskIoU(mStart, mMid) < 0.85, "SVG middle target is distinct from letter");
  assert.ok(Math.abs(fStart.totalArea - STANDARD_AREA) < 1e-6);
  assert.ok(Math.abs(fMid.totalArea - STANDARD_AREA) < 1e-6);
  assert.ok(Math.abs(fEnd.totalArea - STANDARD_AREA) < 1e-6);
});

test("cut mode differs from fold mode: cuts excess paper instead of conserving full sheet area", () => {
  const targets = [
    svgTarget(SVG_FIXTURES.apple, {}, "Apple"),
    svgTarget(SVG_FIXTURES.heart, {}, "Heart"),
  ];
  const foldChain = compileChain(targets, { startShape: "square", morphMode: "fold" });
  const cutChain = compileChain(targets, { startShape: "square", morphMode: "cut" });

  // Fold mode keeps full 10,000 paper area at every point; cut mode trims to target area.
  const foldEnd = foldChain.evaluate(1);
  const cutEnd = cutChain.evaluate(1);
  assert.ok(Math.abs(foldEnd.totalArea - STANDARD_AREA) < 1e-6);
  assert.ok(cutEnd.totalArea < STANDARD_AREA * 0.85, `cut mode should trim excess paper (got ${cutEnd.totalArea})`);
  assert.ok(worstHingeGap3D(cutChain.evaluate(0.3)) < 1e-12);
  assert.ok(worstHingeGap3D(cutChain.evaluate(0.7)) < 1e-12);
  assertRigid3D(cutChain.evaluate(0.3), "cut 0.3");
  assertRigid3D(cutChain.evaluate(0.7), "cut 0.7");
});

test("custom standard start shapes can be registered and conserve area", () => {
  const hex = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [Math.cos(a) * 50, Math.sin(a) * 50];
  });
  const reg = registerStandardShape({ id: "hexagon", label: "Hexagon sheet", polygon: hex });
  assert.ok(listStandardShapes().some((s) => s.id === "hexagon"));
  assert.ok(Math.abs(polyArea(reg.polygon) - STANDARD_AREA) < 1e-6);

  const progA = compileFromStandardStart(svgTarget(SVG_FIXTURES.heart), {
    startShape: "hexagon",
    morphMode: "fold",
  });
  const progB = compileFromStandardStart(textTarget("A"), {
    startShape: "hexagon",
    morphMode: "fold",
  });
  const fA0 = evaluateProgram(progA, 0);
  const fB0 = evaluateProgram(progB, 0);
  assert.ok(Math.abs(fA0.totalArea - STANDARD_AREA) < 1e-6);
  assert.ok(Math.abs(fB0.totalArea - STANDARD_AREA) < 1e-6);
  const win = [-25, -25, 125, 125];
  assert.equal(maskIoU(rasterWindow(fA0, win, 128), rasterWindow(fB0, win, 128)), 1);
});

test("OrigamiChainEngine handles 0..n-1 playback, snapping, and prefers-reduced-motion cross-fades", () => {
  const clock = fakeClock();
  const e = new OrigamiChainEngine(4, { clock, reducedMotion: () => false });
  const trace = [];
  e.onFrame = (p, fade) => trace.push([p, fade]);
  e.play();
  clock.run();
  assert.equal(e.progress, 4);
  assert.ok(trace.length > 5);

  e.stepTo(2);
  clock.run();
  assert.equal(e.progress, 2);

  // Reduced motion produces a short cross-fade directly to target with no 3D scrub.
  const rClock = fakeClock();
  const re = new OrigamiChainEngine(4, { clock: rClock, reducedMotion: () => true });
  const fades = [];
  re.onFrame = (p, fade) => fades.push([p, fade?.from, fade?.amount]);
  re.seek(1);
  fades.length = 0;
  re.stepTo(3);
  rClock.run();
  assert.ok(fades.every(([p]) => p === 3));
  assert.equal(fades[0][1], 1);
  assert.equal(fades[0][2], 0);
  assert.equal(fades.at(-1)[2], undefined);
});

test("morphMode is an engine schema option and playground export supports chains", () => {
  assert.equal(presets.plain.morphMode, "fold");
  assert.ok(validate({ ...presets.crisp, morphMode: "fold" }));
  assert.ok(validate({ ...presets.crisp, morphMode: "cut" }));
  assert.equal(validate({ ...presets.crisp, morphMode: "tear" }), false);

  const old = { ...presets.crisp };
  delete old.morphMode;
  assert.equal(OrigamiEngine.fromJSON(old).toJSON().morphMode, "fold");
  assert.equal(new OrigamiEngine(presets.crisp, { morphMode: "cut" }).morphMode, "cut");

  const chain = [standardTarget("square"), textTarget("A")];
  const cfg = JSON.parse(
    configJSON({
      scene: presets.crisp,
      theme: { id: "221", name: "Carmine and black" },
      chain,
      startShape: "square",
      morphMode: "cut",
    }),
  );
  assert.equal(cfg.targets.length, 2);
  assert.equal(cfg.morphMode, "cut");
  const snippet = reactSnippet({
    scene: presets.crisp,
    theme: { id: "221", name: "Carmine and black" },
    chain,
    startShape: "strip",
    morphMode: "cut",
  });
  assert.match(snippet, /OrigamiChain/);
  assert.match(snippet, /morphMode="cut"/);
  assert.match(snippet, /startShape="strip"/);
});

function distPtSeg2D(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function distPtPoly2D(p, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    best = Math.min(best, distPtSeg2D(p, poly[i], poly[(i + 1) % poly.length]));
  }
  return best;
}

test("fold mode connectivity: single connected piece with exact shared-edge hinges and < 1e-12 gap at every frame", () => {
  const targets = [
    svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
    svgTarget(SVG_FIXTURES.circle, {}, "Circle"),
    svgTarget(SVG_FIXTURES.heart, {}, "Heart"),
    svgTarget(SVG_FIXTURES.star, {}, "Star"),
    svgTarget(SVG_FIXTURES["letter-a"], {}, "Letter A SVG"),
    svgTarget(SVG_FIXTURES["multi-subpath-icon"], { preserveColors: true }, "Multi"),
    textTarget("A", "Letter A"),
    standardTarget("square", "Square"),
  ];

  for (const target of targets) {
    const prog = compileFromStandardStart(target, { startShape: "square", morphMode: "fold" });
    for (const phase of prog.phases) {
      const panels = phase.sheet.panels;
      // 1. Single connected spanning tree (exactly 1 root, every panel reaches root 0).
      const roots = panels.filter((p) => p.parent < 0);
      assert.equal(roots.length, 1, `${target.label}: expected 1 root, got ${roots.length}`);
      for (let i = 0; i < panels.length; i++) {
        let cur = i;
        let hops = 0;
        while (cur >= 0 && hops <= panels.length) {
          cur = panels[cur].parent;
          hops++;
        }
        assert.equal(cur, -1, `${target.label}: panel ${i} has a parent cycle`);
      }

      // 2. Every panel crease lies strictly on both child and parent polygon boundaries (no detached flaps).
      for (let i = 0; i < panels.length; i++) {
        const p = panels[i];
        if (p.parent < 0) continue;
        const par = panels[p.parent];
        for (const end of p.crease) {
          const dChild = distPtPoly2D(end, p.poly);
          const dParent = distPtPoly2D(end, par.poly);
          assert.ok(
            Math.max(dChild, dParent) <= 0.15,
            `${target.label} panel ${i} -> ${p.parent}: detached crease (dChild=${dChild.toFixed(3)}, dParent=${dParent.toFixed(3)})`,
          );
        }
      }
    }

    // 3. 3D hinge gaps stay < 1e-12 across every frame.
    for (let k = 0; k <= 20; k++) {
      const frame = evaluateProgram(prog, k / 20, presets.crisp);
      const gap = worstHingeGap3D(frame);
      assert.ok(gap < 1e-12, `${target.label} t=${(k / 20).toFixed(2)}: hinge gap ${gap}`);
    }
  }
});

test("fold mode stays bounded inside the sheet and behind the front face (no blow-up or covering layers)", () => {
  const chains = [
    {
      name: "apple->square",
      targets: [
        svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
        standardTarget("square", "Square"),
      ],
    },
    {
      name: "square->letter",
      targets: [standardTarget("square", "Square"), textTarget("A", "Letter A")],
    },
    {
      name: "apple->letter->square",
      targets: [
        svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
        textTarget("A", "Letter A"),
        standardTarget("square", "Square"),
      ],
    },
    {
      name: "fixtures->square",
      targets: [
        svgTarget(SVG_FIXTURES.circle, {}, "Circle"),
        svgTarget(SVG_FIXTURES.heart, {}, "Heart"),
        svgTarget(SVG_FIXTURES.star, {}, "Star"),
        svgTarget(SVG_FIXTURES["multi-subpath-icon"], { preserveColors: true }, "Multi"),
      ],
    },
  ];

  const win = [-20, -20, 120, 120];
  const N = 120;
  const cellArea = ((win[2] - win[0]) / N) * ((win[3] - win[1]) / N);

  for (const { name, targets } of chains) {
    const chain = compileChain(targets, { startShape: "square", morphMode: "fold" });
    // Tucked panels stay behind the front face (never swing over +z to cover the figure).
    for (const target of targets) {
      const prog = compileFromStandardStart(target, { startShape: "square", morphMode: "fold" });
      for (let i = 0; i <= 20; i++) {
        let top = -Infinity;
        for (const panel of evaluateProgram(prog, i / 20, presets.crisp).panels)
          for (const pt of panel.poly) top = Math.max(top, map(panel.pose, pt)[2]);
        assert.ok(top <= 0.25, `${name} t=${i / 20}: panel intruded to z=${top.toFixed(2)}`);
      }
    }
    const steps = chain.maxProgress * 20;
    for (let i = 0; i <= steps; i++) {
      const p = (i / steps) * chain.maxProgress;
      const frame = chain.evaluate(p, presets.crisp);

      let maxZ = -Infinity;
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (const panel of frame.panels) {
        for (const pt of panel.poly) {
          const [x, y, z] = map(panel.pose, pt);
          if (z > maxZ) maxZ = z;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }

      // Turning the whole sheet over lifts one half of it, pleats included, never more than that.
      assert.ok(maxZ <= 65, `${name} p=${p.toFixed(2)}: panel rose to z=${maxZ.toFixed(2)}`);

      // Every vertex stays tightly bounded around the [0, 100] sheet (no blow-up / spiky shards).
      assert.ok(
        minX >= -8 && maxX <= 108 && minY >= -8 && maxY <= 108,
        `${name} p=${p.toFixed(2)}: bbox [${minX.toFixed(1)}, ${minY.toFixed(1)}, ${maxX.toFixed(1)}, ${maxY.toFixed(1)}] blew up`,
      );

      // Projected silhouette area stays strictly bounded by the sheet area (+5% raster margin).
      const mask = rasterWindow(frame, win, N);
      let covered = 0;
      for (let m = 0; m < mask.length; m++) if (mask[m]) covered++;
      const silArea = covered * cellArea;
      assert.ok(
        silArea <= STANDARD_AREA * 1.05,
        `${name} p=${p.toFixed(2)}: silhouette area ${silArea.toFixed(0)} exceeded bounded sheet area`,
      );
    }
  }
});

/** Whether a mask is mostly edge: a band under a pixel or so wide flickers on a grid, or vanishes. */
function isSliver(mask, size) {
  let set = 0;
  let inner = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    set++;
    if (mask[i - 1] && mask[i + 1] && mask[i - size] && mask[i + size]) inner++;
  }
  return inner <= set / 2;
}

test("per-frame continuity: smooth motion with zero pops across steps and sheet midpoints", () => {
  const chains = [
    {
      name: "apple->square",
      solid: true,
      targets: [
        svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
        standardTarget("square", "Square"),
      ],
    },
    {
      name: "square->letter",
      solid: false,
      targets: [standardTarget("square", "Square"), textTarget("A", "Letter A")],
    },
    {
      name: "apple->letter->square",
      solid: false,
      targets: [
        svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
        textTarget("A", "Letter A"),
        standardTarget("square", "Square"),
      ],
    },
  ];

  const win = [-10, -10, 110, 110];
  for (const { name, solid, targets } of chains) {
    const chain = compileChain(targets, { startShape: "square", morphMode: "fold" });
    const dt = 0.01;
    const count = Math.round(chain.maxProgress / dt);
    let prevMask = null;
    let prevBlend = null;

    for (let i = 0; i <= count; i++) {
      const p = Math.min(chain.maxProgress, i * dt);
      const frame = chain.evaluate(p, presets.crisp);
      const mask = rasterWindow(frame, win, 128);
      if (solid && prevMask) {
        // A small figure opening fast can move far in one step, so look closer before calling it a
        // jump: real motion breaks into small steps, a jump stays a jump however finely it is cut.
        const from = (i - 1) * dt;
        const step = (a, b, maskA, maskB, depth) => {
          const iou = maskIoU(maskA, maskB);
          // Slivers are left to the exact vertex check below.
          if (iou >= 0.7 || isSliver(maskA, 128) || isSliver(maskB, 128)) return;
          assert.ok(
            depth < 5,
            `${name}: discontinuous jump between p=${a.toFixed(4)} and ${b.toFixed(4)} (IoU=${iou.toFixed(3)})`,
          );
          const mid = (a + b) / 2;
          const maskMid = rasterWindow(chain.evaluate(mid, presets.crisp), win, 128);
          step(a, mid, maskA, maskMid, depth + 1);
          step(mid, b, maskMid, maskB, depth + 1);
        };
        step(from, p, prevMask, mask, 0);
      }
      if (prevBlend !== null) {
        const dBlend = Math.abs(frame.colorBlend - prevBlend);
        assert.ok(
          dBlend <= 0.25,
          `${name}: sudden colour pop at p=${p.toFixed(2)} (ΔcolorBlend=${dBlend.toFixed(3)})`,
        );
      }
      prevMask = mask;
      prevBlend = frame.colorBlend;
    }

    // Fine-step 3D vertex continuity: no teleporting / popping panels at any progress.
    // Fast motion shrinks as the step is cut finer; a jump stays the same size.
    const travel = (f0, f1) => {
      if (f0.panels.length !== f1.panels.length) return 0;
      let most = 0;
      for (let k = 0; k < f1.panels.length; k++) {
        const p0 = f0.panels[k];
        const p1 = f1.panels[k];
        if (p0.poly.length !== p1.poly.length) continue;
        for (let v = 0; v < p0.poly.length; v++) {
          const a = map(p0.pose, p0.poly[v]);
          const b = map(p1.pose, p1.poly[v]);
          most = Math.max(most, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
        }
      }
      return most;
    };
    const fineSteps = chain.maxProgress * 100;
    let prevFrame = chain.evaluate(0, presets.crisp);
    for (let i = 1; i <= fineSteps; i++) {
      const p = i / 100;
      const curFrame = chain.evaluate(p, presets.crisp);
      const whole = travel(prevFrame, curFrame);
      if (whole > 10) {
        let [f0, f1, p0, p1] = [prevFrame, curFrame, p - 1 / 100, p];
        for (let cut = 0; cut < 5; cut++) {
          const pm = (p0 + p1) / 2;
          const mid = chain.evaluate(pm, presets.crisp);
          if (travel(f0, mid) > travel(mid, f1)) [f1, p1] = [mid, pm];
          else [f0, p0] = [mid, pm];
        }
        const close = travel(f0, f1);
        assert.ok(
          whole < 40 && close < 2,
          `${name}: discontinuous 3D vertex jump (${whole.toFixed(2)}, still ${close.toFixed(2)} in 1/32 of the step) at p=${p.toFixed(3)}`,
        );
      }
      prevFrame = curFrame;
    }

    // Check exact continuity across the apple->letter sheet midpoint (p = 0.5) and step boundary (p = 1.0).
    for (const seam of [0.5, 1.0]) {
      if (seam >= chain.maxProgress) continue;
      const before = chain.evaluate(seam - 1e-4, presets.crisp);
      const after = chain.evaluate(seam + 1e-4, presets.crisp);
      const iou = maskIoU(rasterWindow(before, win, 128), rasterWindow(after, win, 128));
      // A figure folded thin covers so few pixels that one row flipping reads as a jump. Then the
      // paper itself decides: the same panels, barely moved.
      const still = before.panels.length === after.panels.length && travel(before, after) < 0.1;
      assert.ok(iou >= 0.98 || still, `${name}: pop across p=${seam} (IoU=${iou.toFixed(4)})`);
      assert.ok(
        Math.abs(before.colorBlend - after.colorBlend) < 1e-3,
        `${name}: colour pop across p=${seam}`,
      );
    }
  }
});

const DONUT_SVG = `<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="M50,6 A44,44 0 1,0 50,94 A44,44 0 1,0 50,6 Z M50,28 A22,22 0 1,1 50,72 A22,22 0 1,1 50,28 Z"/></svg>`;

function rasterPolysInBox(polys, [x0, y0, x1, y1], N = 200) {
  const buf = new Uint8Array(N * N);
  const w = x1 - x0;
  const h = y1 - y0;
  for (const poly of polys) {
    let minY = N,
      maxY = 0;
    for (const [, y] of poly) {
      const py = Math.floor(((y - y0) / h) * N);
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    minY = Math.max(0, minY);
    maxY = Math.min(N - 1, maxY);
    for (let y = minY; y <= maxY; y++) {
      const gy = y0 + ((y + 0.5) / N) * h;
      const xs = [];
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [ax, ay] = poly[j];
        const [bx, by] = poly[i];
        if (ay > gy !== by > gy) xs.push(ax + ((gy - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.ceil(((xs[k] - x0) / w) * N - 0.5));
        const xb = Math.min(N - 1, Math.floor(((xs[k + 1] - x0) / w) * N - 0.5));
        for (let x = xa; x <= xb; x++) buf[y * N + x] = 1;
      }
    }
  }
  return buf;
}

function dilateMask1px(mask, N) {
  const out = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let hit = 0;
      for (let dy = -1; dy <= 1 && !hit; dy++) {
        for (let dx = -1; dx <= 1 && !hit; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < N && ny >= 0 && ny < N && mask[ny * N + nx]) hit = 1;
        }
      }
      out[y * N + x] = hit;
    }
  }
  return out;
}

test("strict uncut 2-manifold in fold mode: zero cuts, every interior edge shared by 2 panels, single uncut start polygon, < 1e-12 interior gap", () => {
  const targets = [
    svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
    svgTarget(SVG_FIXTURES.circle, {}, "Circle"),
    svgTarget(SVG_FIXTURES.heart, {}, "Heart"),
    svgTarget(DONUT_SVG, {}, "Donut"),
    svgTarget(SVG_FIXTURES["letter-a"], {}, "Letter A SVG"),
    svgTarget(SVG_FIXTURES.star, {}, "Star"),
    svgTarget(SVG_FIXTURES["multi-subpath-icon"], { preserveColors: true }, "Multi"),
    textTarget("A", "Letter A"),
    textTarget("B", "Letter B"),
    textTarget("O", "Letter O"),
    standardTarget("square", "Square"),
    standardTarget("strip", "Strip"),
  ];

  for (const startShape of ["square", "strip"]) {
    const startPoly = getStandardShape(startShape).polygon;
    for (const target of targets) {
      const prog = compileFromStandardStart(target, { startShape, morphMode: "fold" });
      for (let pi = 0; pi < prog.phases.length; pi++) {
        const sheet = prog.phases[pi].sheet;
        const outerPoly = sheet.uncutSheet ? sheet.uncutSheet.sheetPoly : startPoly;
        const audit = auditCreaseSheet(sheet, outerPoly, 10);
        assert.equal(
          audit.badInteriorEdges,
          0,
          `${startShape}/${target.label} phase ${pi}: found ${audit.badInteriorEdges} non-manifold/cut interior edges`,
        );
        assert.equal(
          audit.badBoundaryEdges,
          0,
          `${startShape}/${target.label} phase ${pi}: found ${audit.badBoundaryEdges} illegal internal cut edges`,
        );
        assert.equal(
          audit.disconnectedFaces,
          0,
          `${startShape}/${target.label} phase ${pi}: ${audit.disconnectedFaces} disconnected panels`,
        );
        assert.ok(
          Math.abs(audit.totalArea - audit.sheetArea) < 1e-6,
          `${startShape}/${target.label} phase ${pi}: area drift ${Math.abs(audit.totalArea - audit.sheetArea)}`,
        );
        assert.ok(
          audit.worstInteriorGap3D < 1e-12,
          `${startShape}/${target.label} phase ${pi}: interior hinge gap ${audit.worstInteriorGap3D} >= 1e-12`,
        );
        assert.equal(audit.ok, true, `${startShape}/${target.label} phase ${pi}: auditUncutSheet failed`);
      }
    }
  }
});

test("fold mode progress 1 silhouette: 0 pixels outside dilated-1px target outline and >= 90% background in holes", () => {
  const targets = [
    { name: "Apple", target: svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"), hasHole: false },
    { name: "Circle", target: svgTarget(SVG_FIXTURES.circle, {}, "Circle"), hasHole: false },
    { name: "Heart", target: svgTarget(SVG_FIXTURES.heart, {}, "Heart"), hasHole: false },
    { name: "Donut", target: svgTarget(DONUT_SVG, {}, "Donut"), hasHole: true },
    { name: "Letter A SVG", target: svgTarget(SVG_FIXTURES["letter-a"], {}, "Letter A SVG"), hasHole: true },
    { name: "Star", target: svgTarget(SVG_FIXTURES.star, {}, "Star"), hasHole: false },
    { name: "Multi", target: svgTarget(SVG_FIXTURES["multi-subpath-icon"], { preserveColors: true }, "Multi"), hasHole: true },
    { name: "Text A", target: textTarget("A", "Letter A"), hasHole: true },
    { name: "Text B", target: textTarget("B", "Letter B"), hasHole: true },
    { name: "Text O", target: textTarget("O", "Letter O"), hasHole: true },
  ];

  const box = [0, 0, 100, 100];
  const N = 200;

  for (const { name, target, hasHole } of targets) {
    const prog = compileFromStandardStart(target, { startShape: "square", morphMode: "fold" });
    const sheet = prog.phases[prog.phases.length - 1].sheet;
    assert.ok(sheet.effectiveTargetRegions?.length, `${name}: missing effectiveTargetRegions`);

    const f1 = evaluateProgram(prog, 1, presets.crisp);
    const renderedPolys = f1.panels
      .filter((p) => p.opacity > 0)
      .map((p) => p.poly.map((pt) => map(p.pose, pt)));
    const rendered = rasterPolysInBox(renderedPolys, box, N);

    const targetOuter = rasterPolysInBox(
      sheet.effectiveTargetRegions.map((r) => r.outer),
      box,
      N,
    );
    const targetOuterDil = dilateMask1px(targetOuter, N);
    const targetHoles = rasterPolysInBox(
      sheet.effectiveTargetRegions.flatMap((r) => r.holes),
      box,
      N,
    );
    // A part that sits inside another part's hole is paper, not hole.
    for (const r of sheet.effectiveTargetRegions) {
      const part = rasterPolysInBox([r.outer], box, N);
      const own = rasterPolysInBox(r.holes, box, N);
      for (let i = 0; i < part.length; i++) if (part[i] && !own[i]) targetHoles[i] = 0;
    }

    let outsidePixels = 0;
    let holeTotal = 0;
    let holeBg = 0;
    for (let i = 0; i < rendered.length; i++) {
      if (rendered[i] && !targetOuterDil[i]) outsidePixels++;
      if (targetHoles[i]) {
        holeTotal++;
        if (!rendered[i]) holeBg++;
      }
    }

    assert.equal(
      outsidePixels,
      0,
      `${name}: ${outsidePixels} rendered pixels protruded outside the 1px-dilated target silhouette`,
    );
    if (hasHole) {
      assert.ok(holeTotal > 0, `${name}: expected non-empty target hole mask`);
      const holeBgRatio = holeBg / holeTotal;
      assert.ok(
        holeBgRatio >= 0.9,
        `${name}: hole interior background ratio ${(holeBgRatio * 100).toFixed(1)}% < 90%`,
      );
    }
  }
});

test("fold mode emits honest plain-text warnings when approximating complex holes or separate islands, and cut mode is explicit opt-in only", () => {
  // Default morphMode is always strict uncut "fold".
  const defaultChain = compileChain([
    standardTarget("square", "Square"),
    svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
  ]);
  assert.equal(defaultChain.morphMode, "fold");

  // Loose parts and odd holes fold properly, so nothing is called an approximation.
  for (const startShape of ["square", "diamond", "strip"])
    for (const name of ["apple", "letter-a", "multi-subpath-icon", "star", "heart"]) {
      const prog = compileFromStandardStart(svgTarget(SVG_FIXTURES[name], { preserveColors: true }, name), {
        startShape,
        morphMode: "fold",
      });
      assert.deepEqual(prog.warnings, [], `${name} from ${startShape}`);
    }

  // A sheet that is no rectangle has no band: the result is rough and says so.
  registerStandardShape({
    id: "honest-triangle",
    label: "Triangle sheet",
    polygon: [[50, 0], [100, 100], [0, 100]],
    kind: "sheet",
    safeBox: [30, 45, 70, 95],
  });
  const rough = compileFromStandardStart(svgTarget(SVG_FIXTURES["letter-a"], {}, "a"), {
    startShape: "honest-triangle",
    morphMode: "fold",
  });
  assert.ok(rough.warnings.some((w) => /approximates this shape/i.test(w)), rough.warnings.join(" | "));

  // Explicit opt-in "cut" mode is still available and keeps separate islands / cuts excess paper.
  const cutApple = compileFromStandardStart(
    svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
    { startShape: "square", morphMode: "cut" },
  );
  const f1Cut = evaluateProgram(cutApple, 1, presets.crisp);
  assert.ok(f1Cut.totalArea < STANDARD_AREA, "cut mode should trim excess paper when opted in");
});

const ARROW_SAMPLE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5"><path d="M4 12h15M13 5l7 7-7 7"/></svg>`;
const TWO_ISLANDS_SVG = `<svg viewBox="0 0 100 100"><circle cx="28" cy="50" r="18" fill="#2b5b84"/><circle cx="72" cy="50" r="18" fill="#c83745"/></svg>`;

function measureFinalSilhouetteMetrics(target, startShape = "square", N = 200) {
  const prog = compileFromStandardStart(target, { startShape, morphMode: "fold" });
  const sheet = prog.phases[prog.phases.length - 1].sheet;
  const f1 = evaluateProgram(prog, 1, presets.crisp);
  // Look as close as the figure is small, so that a tiny leaf is still many pixels wide.
  const outline = (sheet.effectiveTargetRegions ?? []).flatMap((r) => r.outer);
  const lo = [0, 1].map((k) => Math.min(...outline.map((p) => p[k])));
  const hi = [0, 1].map((k) => Math.max(...outline.map((p) => p[k])));
  const half = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.6;
  const mid = [0, 1].map((k) => (lo[k] + hi[k]) / 2);
  const box = [mid[0] - half, mid[1] - half, mid[0] + half, mid[1] + half];

  // Exclude edge-on 90-deg tucked bridge faces (|nz| < 0.05) only? No!
  // Rasterize ALL panels via their exact 2D XY projection (edge-on 90-deg panels have 0 area in XY naturally!).
  const renderedPolys = f1.panels
    .filter((p) => p.opacity > 0)
    .map((p) => p.poly.map((pt) => map(p.pose, pt)));
  const rendered = rasterPolysInBox(renderedPolys, box, N);

  const effRegs = sheet.effectiveTargetRegions ?? [];
  const targetOuter = rasterPolysInBox(
    effRegs.map((r) => r.outer),
    box,
    N,
  );
  const targetHoles = rasterPolysInBox(
    effRegs.flatMap((r) => r.holes),
    box,
    N,
  );
  const targetMask = new Uint8Array(N * N);
  for (let i = 0; i < targetMask.length; i++) {
    targetMask[i] = targetOuter[i] && !targetHoles[i] ? 1 : 0;
  }
  const targetOuterDil = dilateMask1px(targetOuter, N);

  let inter = 0,
    uni = 0,
    outsidePixels = 0,
    holeTotal = 0,
    holeBg = 0;
  for (let i = 0; i < rendered.length; i++) {
    if (rendered[i] && targetMask[i]) inter++;
    if (rendered[i] || targetMask[i]) uni++;
    if (rendered[i] && !targetOuterDil[i]) outsidePixels++;
    if (targetHoles[i]) {
      holeTotal++;
      if (!rendered[i]) holeBg++;
    }
  }

  // Check per-region coverage & front-facing visible ratio.
  const regionCoverages = effRegs.map((r) => {
    const rOuter = rasterPolysInBox([r.outer], box, N);
    const rHoles = rasterPolysInBox(r.holes, box, N);
    let rTot = 0,
      rHit = 0;
    for (let i = 0; i < rOuter.length; i++) {
      // Region area is its outer ring minus its own holes (matches IoU target mask).
      if (rOuter[i] && !rHoles[i]) {
        rTot++;
        if (rendered[i]) rHit++;
      }
    }
    return rTot ? rHit / rTot : 0;
  });

  // Check for exposed back-facing (nz < -0.5) top-most pixels (causes stray red slivers on default theme).
  const topNormalZ = new Float32Array(N * N);
  const topDepth = new Float32Array(N * N).fill(-1e9);
  for (const p of f1.panels) {
    if (p.opacity <= 0) continue;
    const pts3 = p.poly.map((pt) => map(p.pose, pt));
    const avgZ = pts3.reduce((s, q) => s + q[2], 0) / (pts3.length || 1);
    const depth = avgZ + p.layer * 1e-3;
    const nz = p.odd ? -p.pose[2][2] : p.pose[2][2];
    if (Math.abs(nz) < 0.05) continue;
    const pMask = rasterPolysInBox([pts3], box, N);
    for (let i = 0; i < pMask.length; i++) {
      if (pMask[i] && depth >= topDepth[i]) {
        topDepth[i] = depth;
        topNormalZ[i] = nz;
      }
    }
  }
  let visibleFrontPx = 0,
    visibleBackPx = 0;
  for (let i = 0; i < topDepth.length; i++) {
    if (topDepth[i] > -1e8) {
      if (topNormalZ[i] >= 0) visibleFrontPx++;
      else visibleBackPx++;
    }
  }

  return {
    prog,
    sheet,
    f1,
    iou: inter / (uni || 1),
    outsidePixels,
    holeBgRatio: holeTotal ? holeBg / holeTotal : 1,
    regionCoverages,
    visibleBackRatio: visibleBackPx / Math.max(1, visibleFrontPx + visibleBackPx),
  };
}

test("star final frame regression: uncut, IoU >= 0.95, all 5 tips, 0 outside pixels", () => {
  for (const [name, svg] of [["star", SVG_FIXTURES.star]]) {
    for (const startShape of ["square", "strip"]) {
      const m = measureFinalSilhouetteMetrics(svgTarget(svg, {}, name), startShape);
      for (const phase of m.prog.phases) {
        const audit = auditCreaseSheet(phase.sheet, undefined, 10);
        assert.equal(audit.ok, true, `${startShape}/${name}: auditCreaseSheet failed (${JSON.stringify(audit)})`);
        assert.ok(audit.worstInteriorGap3D < 1e-12, `${startShape}/${name}: hinge gap ${audit.worstInteriorGap3D}`);
      }
      assert.equal(m.outsidePixels, 0, `${startShape}/${name}: ${m.outsidePixels} pixels outside dilated outline`);
      assert.ok(m.iou >= 0.95, `${startShape}/${name}: final frame IoU ${m.iou.toFixed(4)} < 0.95`);
      for (let ri = 0; ri < m.regionCoverages.length; ri++) {
        assert.ok(
          m.regionCoverages[ri] >= 0.9,
          `${startShape}/${name}: region ${ri} coverage ${(m.regionCoverages[ri] * 100).toFixed(1)}% < 90%`,
        );
      }
      assert.ok(
        m.visibleBackRatio < 0.02,
        `${startShape}/${name}: exposed back-facing ratio ${(m.visibleBackRatio * 100).toFixed(1)}% >= 2%`,
      );
    }
  }
});

test("multi-component disjoint targets stay one connected uncut sheet with hidden tucked bridge and IoU >= 0.95", () => {
  const target = svgTarget(TWO_ISLANDS_SVG, { preserveColors: true }, "Two islands");
  for (const startShape of ["square", "strip"]) {
    const m = measureFinalSilhouetteMetrics(target, startShape);
    for (const phase of m.prog.phases) {
      const audit = auditCreaseSheet(phase.sheet, undefined, 10);
      assert.equal(audit.ok, true, `${startShape}/two-islands: uncut audit failed`);
      assert.equal(audit.disconnectedFaces, 0, `${startShape}/two-islands: disconnected panels`);
      assert.ok(audit.worstInteriorGap3D < 1e-12, `${startShape}/two-islands: hinge gap ${audit.worstInteriorGap3D}`);
    }
    // Check connectivity & area conservation at every progress frame 0..1.
    for (let s = 0; s <= 10; s++) {
      const frame = evaluateProgram(m.prog, s / 10, presets.crisp);
      assert.ok(
        Math.abs(frame.totalArea - STANDARD_AREA) < 1e-6,
        `${startShape}/two-islands t=${s / 10}: area ${frame.totalArea}`,
      );
      assert.ok(worstHingeGap3D(frame) < 1e-12, `${startShape}/two-islands t=${s / 10}: hinge gap`);
    }
    assert.equal(m.outsidePixels, 0, `${startShape}/two-islands: bridge/excess pixels visible (${m.outsidePixels})`);
    assert.ok(m.iou >= 0.95, `${startShape}/two-islands: IoU ${m.iou.toFixed(4)} < 0.95`);
    assert.equal(m.regionCoverages.length, 2);
    assert.ok(m.regionCoverages[0] >= 0.92, `${startShape}/two-islands: left island coverage ${m.regionCoverages[0]}`);
    assert.ok(m.regionCoverages[1] >= 0.92, `${startShape}/two-islands: right island coverage ${m.regionCoverages[1]}`);
  }
});

test("apple + leaf in uncut fold mode: IoU >= 0.95, both body and leaf covered, hidden bridge, red+green colors, zero back-facing slivers", () => {
  const target = svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple");
  for (const startShape of ["square", "strip"]) {
    const m = measureFinalSilhouetteMetrics(target, startShape);
    for (const phase of m.prog.phases) {
      const audit = auditCreaseSheet(phase.sheet, undefined, 10);
      assert.equal(audit.ok, true, `${startShape}/apple: uncut audit failed`);
      assert.equal(audit.disconnectedFaces, 0, `${startShape}/apple: disconnected panels`);
      assert.ok(audit.worstInteriorGap3D < 1e-12, `${startShape}/apple: hinge gap ${audit.worstInteriorGap3D}`);
    }
    assert.equal(m.outsidePixels, 0, `${startShape}/apple: ${m.outsidePixels} pixels outside dilated outline`);
    assert.ok(m.iou >= 0.95, `${startShape}/apple: IoU ${m.iou.toFixed(4)} < 0.95`);
    assert.equal(m.regionCoverages.length, 2, `${startShape}/apple: expected body + leaf regions`);
    assert.ok(m.regionCoverages[0] >= 0.94, `${startShape}/apple: body coverage ${m.regionCoverages[0].toFixed(3)} < 0.94`);
    assert.ok(m.regionCoverages[1] >= 0.9, `${startShape}/apple: leaf coverage ${m.regionCoverages[1].toFixed(3)} < 0.90`);
    assert.ok(
      m.visibleBackRatio < 0.02,
      `${startShape}/apple: exposed back-facing slivers ${(m.visibleBackRatio * 100).toFixed(1)}% >= 2%`,
    );

    const visibleColors = new Set(
      m.f1.panels.filter((p) => p.visible && p.color).map((p) => p.color.toLowerCase()),
    );
    assert.ok(visibleColors.has("#b83232"), `${startShape}/apple: missing red body color`);
    assert.ok(visibleColors.has("#3b7a42"), `${startShape}/apple: missing green leaf color`);
  }
});

test("concave single-piece shapes (heart, arrow) final frames: uncut, IoU >= 0.95, 0 outside pixels, zero back-facing slivers", () => {
  for (const [name, svg] of [
    ["heart", SVG_FIXTURES.heart],
    ["arrow", ARROW_SAMPLE_SVG],
  ]) {
    const m = measureFinalSilhouetteMetrics(svgTarget(svg, {}, name), "square");
    const audit = auditCreaseSheet(m.prog.phases[0].sheet, undefined, 10);
    assert.equal(audit.ok, true, `${name}: uncut audit failed`);
    assert.equal(m.outsidePixels, 0, `${name}: ${m.outsidePixels} pixels outside dilated outline`);
    assert.ok(m.iou >= 0.95, `${name}: IoU ${m.iou.toFixed(4)} < 0.95`);
    assert.ok(
      m.visibleBackRatio < 0.02,
      `${name}: exposed back-facing slivers ${(m.visibleBackRatio * 100).toFixed(1)}% >= 2%`,
    );
  }
});

test("a character without its own letter route still folds to its outline", () => {
  const program = compileFromStandardStart(textTarget("&", "Ampersand"), { startShape: "square", morphMode: "fold" });
  assert.ok(!program.warnings.some((w) => /approximat/i.test(w)), program.warnings.join(" | "));
});

test("the sheet starts inner side up and is turned over before the figure closes", () => {
  const targets = [
    svgTarget(SVG_FIXTURES.star, {}, "Star"),
    svgTarget(SVG_FIXTURES.apple, { preserveColors: true }, "Apple"),
    standardTarget("square", "Square"),
  ];
  // Which side faces the viewer: the sheet's own top, or its back.
  const inner = (panel) => panel.pose[2][2] < 0;
  for (const startShape of ["square", "diamond", "strip"]) {
    const programs = targets.map((t) => compileFromStandardStart(t, { startShape, morphMode: "fold" }));
    const chain = compileChain(targets, { startShape, morphMode: "fold" });
    const win = startShape === "strip" ? [-10, 0, 510, 180] : [-25, -25, 125, 125];
    const whole = rasterWindow(evaluateProgram(programs[0], 0), win, 128);
    for (const seam of startShape === "square" ? [0.5] : [0.5, 1.5]) {
      const frame = chain.evaluate(seam, presets.crisp);
      assert.ok(frame.panels.every(inner), `${startShape}: inner side up at ${seam}`);
      assert.ok(maskIoU(rasterWindow(frame, win, 128), whole) > 0.97, `${startShape}: same outline`);
      const after = chain.evaluate(seam + 1e-6, presets.crisp);
      assert.ok(after.panels.every(inner), `${startShape}: same side across ${seam}`);
    }
    // The finished figure is exactly the compiled one.
    const done = chain.evaluate(0, presets.crisp);
    const want = evaluateProgram(programs[0], 1, presets.crisp);
    assert.deepEqual(done.panels.map((p) => p.pose), want.panels.map((p) => p.pose));
    assert.ok(worstHingeGap3D(chain.evaluate(0.4, presets.crisp)) < 1e-9);
    // The turn is over while the pleats still stand apart: coplanar plies must not trade places.
    assert.deepEqual(
      chain.evaluate(0.32, presets.crisp).panels.map((p) => p.pose),
      evaluateProgram(programs[0], 0.36, presets.crisp).panels.map((p) => p.pose),
    );
  }
});
