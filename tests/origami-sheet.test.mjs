import assert from "node:assert/strict";
import { test } from "node:test";
import { presets } from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import { map } from "../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import { creaseSheet, poseSheet } from "../registry/fold-ui/lib/fold-ui/origami/sheet.ts";
import { designed } from "../registry/fold-ui/lib/fold-ui/origami/strip.ts";

const letter = (char) =>
  designed(char, 100).strips.flatMap(({ panels }) => panels.map((outer) => ({ outer, holes: [] })));
const area = (rings) =>
  Math.abs(rings.reduce((sum, r) => sum + r.reduce((s, [x, y], i) => {
    const [u, v] = r[(i + 1) % r.length];
    return s + (x * v - u * y) / 2;
  }, 0), 0));
const steps = Array.from({ length: 41 }, (_, i) => i / 40);

test("the cells of a sheet are exactly the letter, holes left open", () => {
  const ring = { outer: [[0, 0], [90, 0], [90, 100], [0, 100]], holes: [[[30, 30], [60, 30], [60, 70], [30, 70]]] };
  const { cells, rows } = creaseSheet([ring], 20);
  assert.equal(rows, 5);
  assert.ok(Math.abs(cells.reduce((sum, { rings }) => sum + area(rings), 0) - 7800) < 0.1);
});

test("the paper stays in one piece while it opens", () => {
  for (const char of "FORg") {
    const sheet = creaseSheet(letter(char), 22);
    for (const t of steps) {
      const placed = poseSheet(sheet, t, presets.crisp);
      sheet.cells.forEach((cell, i) =>
        sheet.cells.forEach((other, j) => {
          if (j <= i) return;
          const beside = cell.row === other.row && other.side - cell.side === 1;
          const below = !cell.side && !other.side && other.row - cell.row === 1;
          if (!beside && !below) return;
          for (const [a, b] of beside ? [[1, 0], [2, 3]] : [[3, 0], [2, 1]]) {
            const p = map(placed[i].pose, cell.frame[a]);
            const q = map(placed[j].pose, other.frame[b]);
            assert.ok(Math.hypot(...p.map((v, k) => v - q[k])) < 1e-6, `${char} tears at ${t}`);
          }
        }),
      );
    }
  }
});

test("a sheet starts as a packet of one cell and ends open, its creases still showing", () => {
  const sheet = creaseSheet(letter("O"), 22);
  const extent = (t) => {
    const placed = poseSheet(sheet, t, { ...presets.crisp, angle: 180 });
    const points = sheet.cells.flatMap(({ frame }, i) => frame.map((p) => map(placed[i].pose, p)));
    return [0, 1].map((k) => Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k])));
  };
  const { x0, x1, y0, y1 } = sheet.box;
  const [w, h] = extent(0);
  assert.ok(Math.abs(w - (x1 - x0) / 3) < 1e-6 && Math.abs(h - (y1 - y0) / sheet.rows) < 1e-6);
  const [W, H] = extent(1);
  assert.ok(W > (x1 - x0) * 0.97 && W < x1 - x0 && H > (y1 - y0) * 0.97 && H < y1 - y0);
});

test("pressed cells have a place each in the pile", () => {
  for (const char of "OBg") {
    const sheet = creaseSheet(letter(char), 22);
    const layers = poseSheet(sheet, 0, { ...presets.crisp, angle: 180 }).map(({ layer }) => layer);
    assert.equal(new Set(layers).size, layers.length);
    // Nearly pressed, the paper stacks the way the pile says.
    const loose = poseSheet(sheet, 0, { ...presets.crisp, angle: 179 });
    const height = (i) =>
      sheet.cells[i].frame.reduce((sum, p) => sum + map(loose[i].pose, p)[2], 0) / 4;
    sheet.cells.forEach((a, i) =>
      sheet.cells.forEach((b, j) => {
        const next = !a.side && !b.side && b.row - a.row === 1;
        const flap = !a.side && b.side && a.row === b.row;
        if (next || flap) assert.equal(Math.sign(height(j) - height(i)), Math.sign(layers[j] - layers[i]), `${char} ${i} ${j}`);
      }),
    );
  }
});

test("hems lie inside the letter, and printed paper has none", () => {
  const sheet = creaseSheet(letter("L"), 22);
  assert.ok(sheet.cells.some(({ hems }) => hems.length));
  for (const { hems, rings } of sheet.cells) assert.ok(area(hems) <= area(rings) + 1e-3);
  const fox = creaseSheet([{ outer: [[0, 0], [90, 0], [90, 90], [0, 90]], holes: [], color: "#d12a2a" }], 22, true);
  assert.ok(fox.cells.every(({ hems, print }) => !hems.length && print[0].color === "#d12a2a"));
});

test("the right side only lifts once the left one is out of its way", () => {
  const sheet = creaseSheet(letter("L"), 22);
  const last = sheet.rows - 1;
  const find = (side) => sheet.cells.findIndex((cell) => cell.row === last && cell.side === side);
  const [left, middle, right] = [-1, 0, 1].map(find);
  const facing = (a, b) => a[2][0] * b[2][0] + a[2][1] * b[2][1] + a[2][2] * b[2][2];
  for (const t of steps) {
    const placed = poseSheet(sheet, t, { ...presets.crisp, angle: 180 }).map(({ pose }) => pose);
    if (facing(placed[right], placed[middle]) > -0.999) assert.ok(facing(placed[left], placed[middle]) > 0, `at ${t}`);
  }
});
