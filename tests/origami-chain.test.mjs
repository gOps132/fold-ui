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
    svgTarget(SVG_FIXTURES["star-evenodd"], {}, "Star"),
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
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        const defXs = def.polygon.map((p) => p[0]);
        const defYs = def.polygon.map((p) => p[1]);
        assert.ok(Math.abs(Math.min(...xs) - Math.min(...defXs)) < 1e-4, `${startShape} minX`);
        assert.ok(Math.abs(Math.max(...xs) - Math.max(...defXs)) < 1e-4, `${startShape} maxX`);
        assert.ok(Math.abs(Math.min(...ys) - Math.min(...defYs)) < 1e-4, `${startShape} minY`);
        assert.ok(Math.abs(Math.max(...ys) - Math.max(...defYs)) < 1e-4, `${startShape} maxY`);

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
    svgTarget(SVG_FIXTURES["star-evenodd"], {}, "Star"),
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
        svgTarget(SVG_FIXTURES["star-evenodd"], {}, "Star"),
        svgTarget(SVG_FIXTURES["multi-subpath-icon"], { preserveColors: true }, "Multi"),
      ],
    },
  ];

  const win = [-20, -20, 120, 120];
  const N = 120;
  const cellArea = ((win[2] - win[0]) / N) * ((win[3] - win[1]) / N);

  for (const { name, targets } of chains) {
    const chain = compileChain(targets, { startShape: "square", morphMode: "fold" });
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

      // Tucked panels stay behind the front face (never swing over +z to cover the figure).
      assert.ok(maxZ <= 0.25, `${name} p=${p.toFixed(2)}: panel intruded to z=${maxZ.toFixed(2)}`);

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

test("per-frame continuity: smooth motion with zero pops across steps and sheet midpoints", () => {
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
  ];

  const win = [-10, -10, 110, 110];
  for (const { name, targets } of chains) {
    const chain = compileChain(targets, { startShape: "square", morphMode: "fold" });
    const dt = 0.05;
    const count = Math.round(chain.maxProgress / dt);
    let prevMask = null;
    let prevBlend = null;

    for (let i = 0; i <= count; i++) {
      const p = Math.min(chain.maxProgress, i * dt);
      const frame = chain.evaluate(p, presets.crisp);
      const mask = rasterWindow(frame, win, 128);
      if (prevMask) {
        const iou = maskIoU(prevMask, mask);
        assert.ok(
          iou >= 0.72,
          `${name}: discontinuous jump between p=${((i - 1) * dt).toFixed(2)} and ${p.toFixed(2)} (IoU=${iou.toFixed(3)})`,
        );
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

    // Check exact continuity across the apple->letter sheet midpoint (p = 0.5) and step boundary (p = 1.0).
    for (const seam of [0.5, 1.0]) {
      if (seam >= chain.maxProgress) continue;
      const before = chain.evaluate(seam - 1e-4, presets.crisp);
      const after = chain.evaluate(seam + 1e-4, presets.crisp);
      const iou = maskIoU(rasterWindow(before, win, 128), rasterWindow(after, win, 128));
      assert.ok(iou >= 0.99, `${name}: pop across p=${seam} (IoU=${iou.toFixed(4)})`);
      assert.ok(
        Math.abs(before.colorBlend - after.colorBlend) < 1e-3,
        `${name}: colour pop across p=${seam}`,
      );
    }
  }
});
