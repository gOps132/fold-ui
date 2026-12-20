import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { angleForLength, projectedLength } from "../registry/fold-ui/lib/fold-ui/paper.ts";

// A fold turns a face in 3D. The layout box may shrink by what the turn hides,
// but the face must never be scaled, so the turn itself has to account for the
// whole shrink.
test("the turned face projects to exactly the layout box it leaves", () => {
  for (const perspective of [600, 900, 1600])
    for (const full of [40, 160, 420])
      for (let step = 1; step < 20; step++) {
        const shown = (full * step) / 20;
        const angle = angleForLength(full, shown, perspective);
        assert.ok(angle > 0 && angle < 90);
        assert.ok(Math.abs(projectedLength(full, angle, perspective) - shown) < 0.01);
      }
});

test("the turn grows monotonically as the box shrinks", () => {
  let last = 0;
  for (let shown = 200; shown >= 0; shown -= 10) {
    const angle = angleForLength(200, shown, 900);
    assert.ok(angle >= last);
    last = angle;
  }
  assert.equal(angleForLength(200, 0, 900), 90);
  assert.equal(angleForLength(200, 200, 900), 0);
});

const FOLDS = [
  "registry/fold-ui/fold-drawer/fold-drawer.tsx",
  "registry/fold-ui/scroll-fold-stack/scroll-fold-stack.tsx",
  "registry/fold-ui/viewport-unfold/viewport-unfold.tsx",
];

test("fold components only rotate their face: no scale anywhere in a transform", () => {
  for (const file of FOLDS) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    const transforms = source.match(/style\.transform\s*=[^;]+;|transform:\s*[^,}\n]+/g) ?? [];
    assert.ok(transforms.length > 0, `${file} sets a transform`);
    for (const t of transforms) assert.doesNotMatch(t, /scale|matrix|translate/i, `${file}: ${t}`);
    assert.match(source, /rotate[XY]\(/, `${file} rotates`);
    assert.doesNotMatch(source, /(^|[\s"'])scale-/, `${file} has no scale class`);
  }
});

test("the drawer's panel is never clipped to the shrinking box while it turns", () => {
  const source = readFileSync(new URL("../registry/fold-ui/fold-drawer/fold-drawer.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /"relative overflow-hidden"/);
});
