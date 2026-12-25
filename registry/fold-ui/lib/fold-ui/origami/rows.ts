/**
 * Rows: turns a filled picture, such as an emoji, into folded paper strips.
 *
 * 1. Slice the silhouette into rows as tall as the strip is wide. Every stretch of a row becomes one
 *    panel, whose two ends are creased along the outline.
 * 2. Stretches that follow each other become one strip that runs back and forth. Where a shape forks,
 *    such as at a pair of ears, the branch is a strip of its own.
 * 3. From one row to the next the strip turns behind the figure. The first crease lies on the outline
 *    of one row and the last on the outline of the next, so no turn is seen from the front.
 * 4. The picture is printed on the paper panel by panel, so it comes apart with the folds and is
 *    whole again once they close.
 *
 * Several directions and widths are tried; the widest strip that matches the outline well wins.
 */
import type { Joint, Point } from "./geometry";
import type { PolygonRegion } from "./mesh";
import { insideRings, silhouette } from "./fill";
import { stripFromRoute, type Print, type Strip } from "./strip";

type Span = {
  row: number;
  /** Outline at the top and the bottom of the row. */
  left: [number, number];
  right: [number, number];
  size: number;
  next?: Span;
  taken?: boolean;
};
type Turn = { points: Point[]; cost: number };

const LINES = 8;
/** Widths tried, in rows across the figure. */
const ROWS = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18];
const ANGLES = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4];
/** A match this good is worth no slimmer strip. */
const PLENTY = 0.965;
/** Below this the picture is not worth folding this way. */
const ENOUGH = 0.9;
/** More separate strips than this stop reading as folded paper. */
const MAX_STRIPS = 9;
const GRID = 110;

const spin = ([x, y]: Point, a: number): Point => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function boxOf(polys: Point[][]) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of polys)
    for (const [x, y] of poly) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return { x0, y0, x1, y1 };
}

/** Where a horizontal line runs inside the shape. */
function runs(rings: Point[][], y: number): [number, number][] {
  const hits: number[] = [];
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j];
      const [bx, by] = ring[i];
      if (ay <= y !== by <= y)
        hits.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
    }
  hits.sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < hits.length; i += 2) out.push([hits[i], hits[i + 1]]);
  return out;
}

/** Straight line through one side of a stretch: its x at the top and at the bottom of the row. */
function fitted(at: number[], xs: number[]): [number, number] {
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const mt = at.reduce((s, t) => s + t, 0) / n;
  let [up, down] = [0, 0];
  for (let i = 0; i < n; i++) {
    up += (at[i] - mt) * (xs[i] - mx);
    down += (at[i] - mt) ** 2;
  }
  const slope = down > 1e-9 ? up / down : 0;
  return [mx - slope * mt, mx + slope * (1 - mt)];
}

function spansOf(
  rings: Point[][],
  y0: number,
  w: number,
  count: number,
): Span[][] {
  return Array.from({ length: count }, (_, row) => {
    // Stretches of neighbouring lines that overlap belong together.
    const groups: { line: number; run: [number, number] }[][] = [];
    for (let line = 0; line < LINES; line++)
      for (const run of runs(rings, y0 + (row + (line + 0.5) / LINES) * w)) {
        const touching = groups.filter((g) =>
          g.some(
            (o) =>
              o.line === line - 1 && o.run[0] < run[1] && run[0] < o.run[1],
          ),
        );
        const home = touching[0] ?? [];
        if (!touching.length) groups.push(home);
        for (const other of touching.slice(1)) {
          home.push(...other);
          groups.splice(groups.indexOf(other), 1);
        }
        home.push({ line, run });
      }
    return groups
      .map((group): Span => {
        const lines = [...new Set(group.map((g) => g.line))];
        const at = lines.map((line) => (line + 0.5) / LINES);
        const side = (pick: (...xs: number[]) => number, k: 0 | 1) =>
          fitted(
            at,
            lines.map((line) =>
              pick(
                ...group.filter((g) => g.line === line).map((g) => g.run[k]),
              ),
            ),
          );
        const left = side(Math.min, 0);
        const right = side(Math.max, 1);
        for (const k of [0, 1])
          if (left[k] > right[k]) left[k] = right[k] = (left[k] + right[k]) / 2;
        const size =
          group.reduce((s, { run }) => s + run[1] - run[0], 0) / LINES;
        return { row, left, right, size };
      })
      .filter((span) => span.size > w * 0.12);
  });
}

/** Follow the largest stretch down from row to row; what is left over starts a strip of its own. */
function chainsOf(rows: Span[][]): Span[][] {
  const reach = (a: Span, b: Span) =>
    Math.min(a.right[1], b.right[0]) - Math.max(a.left[1], b.left[0]);
  for (let r = 0; r + 1 < rows.length; r++) {
    const pairs = rows[r]
      .flatMap((a) => rows[r + 1].map((b) => ({ a, b, by: reach(a, b) })))
      .filter(({ by }) => by > 0)
      .sort((p, q) => q.by - p.by);
    for (const { a, b } of pairs) {
      if (a.next || b.taken) continue;
      a.next = b;
      b.taken = true;
    }
  }
  return rows
    .flat()
    .filter((s) => !s.taken)
    .map((first) => {
      const chain = [first];
      while (chain[chain.length - 1].next)
        chain.push(chain[chain.length - 1].next!);
      return chain;
    });
}

/** Outline end of a stretch: middle of the crease and the direction the strip leaves in. */
function endOf(
  span: Span,
  right: boolean,
  y0: number,
  w: number,
): { at: Point; out: Point } {
  const [top, bottom] = right ? span.right : span.left;
  const d = right ? 1 : -1;
  const crease: Point = [bottom - top, w];
  const l2 = crease[0] ** 2 + w * w;
  const k = (2 * d * crease[0]) / l2;
  return {
    at: [(top + bottom) / 2, y0 + (span.row + 0.5) * w],
    out: [k * crease[0] - d, k * crease[1]],
  };
}

/** Whether the creases of consecutive panels keep their order along both edges of the strip. */
function sound({ panels }: Strip): boolean {
  return panels.every(([a, b, c, d]) => {
    const along = (p: Point, q: Point, r: Point, s: Point) =>
      (q[0] - p[0]) * (s[0] - r[0]) + (q[1] - p[1]) * (s[1] - r[1]);
    // Both long edges must run the way the panel runs.
    const way: [Point, Point] = [
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2],
    ];
    return along(a, d, ...way) > -1e-6 && along(b, c, ...way) > -1e-6;
  });
}

/** The turn behind the figure from the end of one row to the start of the next. */
function turnFor(
  from: Span,
  to: Span,
  right: boolean,
  y0: number,
  w: number,
  rings: Point[][],
): Point[] | null {
  const a = endOf(from, right, y0, w);
  const b = endOf(to, right, y0, w);
  const before: Point = [a.at[0] - (right ? 1 : -1) * w * 3, a.at[1]];
  const after: Point = [b.at[0] - (right ? 1 : -1) * w * 3, b.at[1]];
  let best: Turn | null = null;
  const steps = [0.7, 0.95, 1.25, 1.6, 2, 2.6];
  for (const s of steps)
    for (const t of steps) {
      const p: Point = [a.at[0] + a.out[0] * s * w, a.at[1] + a.out[1] * s * w];
      const q: Point = [b.at[0] + b.out[0] * t * w, b.at[1] + b.out[1] * t * w];
      if (dist(p, q) < w * 0.05) continue;
      const strip = stripFromRoute([before, a.at, p, q, b.at, after], w);
      if (strip.panels.length !== 5) continue;
      const hidden = strip.panels.slice(1, 4);
      if (!sound({ panels: hidden, creases: [] })) continue;
      let shown = 0;
      for (const [k, l, m, n] of hidden)
        for (let i = 0; i <= 4; i++)
          for (let j = 0; j <= 4; j++) {
            const mix = (u: number, v: number, x: number, y: number) =>
              ((u * (4 - j) + v * j) * (4 - i)) / 16 +
              ((x * (4 - j) + y * j) * i) / 16;
            // A hair inside, or creases on the outline itself would count.
            const x = mix(k[0], l[0], n[0], m[0]);
            const y = mix(k[1], l[1], n[1], m[1]);
            if (
              !insideRings(
                [x + (to.left[0] + to.right[0] - 2 * x) * 0.03, y],
                rings,
              )
            )
              shown++;
          }
      const cost = shown * 0.5 + s + t + dist(p, q) / w;
      if (!best || cost < best.cost)
        best = { points: [a.at, p, q, b.at], cost };
    }
  return best && best.points;
}

/** One strip along a chain of stretches. */
function weave(
  chain: Span[],
  y0: number,
  w: number,
  rings: Point[][],
): Strip[] {
  const strips: Strip[] = [];
  let right = true;
  let points: Point[] = [];
  let first = chain[0];
  const finish = (last: Span) => {
    // The loose ends are folded along the outline too, with the tab tucked behind.
    const head = endOf(first, !startsRight, y0, w);
    const tail = endOf(last, right, y0, w);
    const tab = (end: { at: Point; out: Point }): Point => [
      end.at[0] + end.out[0] * w * 0.9,
      end.at[1] + end.out[1] * w * 0.9,
    ];
    strips.push(
      stripFromRoute([tab(head), head.at, ...points, tail.at, tab(tail)], w),
    );
  };
  let startsRight = right;
  for (let i = 0; i + 1 < chain.length; i++) {
    const turn = turnFor(chain[i], chain[i + 1], right, y0, w, rings);
    if (turn) points.push(...turn);
    else {
      finish(chain[i]);
      points = [];
      first = chain[i + 1];
      startsRight = !right;
    }
    right = !right;
  }
  finish(chain[chain.length - 1]);
  return strips;
}

/** Share of the shape and the paper together that both cover. */
function match(strips: Strip[], rings: Point[][]): number {
  const box = boxOf([...rings, ...strips.flatMap((s) => s.panels)]);
  const cell = Math.max(box.x1 - box.x0, box.y1 - box.y0) / GRID;
  const cells = new Uint8Array((GRID + 1) * (GRID + 1));
  const fill = (
    rows: (y: number) => [number, number][],
    from: number,
    to: number,
    bit: number,
  ) => {
    const r1 = Math.min(GRID, Math.ceil((to - box.y0) / cell));
    for (let r = Math.max(0, Math.floor((from - box.y0) / cell)); r <= r1; r++)
      for (const [a, b] of rows(box.y0 + (r + 0.5) * cell)) {
        const end = Math.min(GRID, Math.floor((b - box.x0) / cell - 0.5));
        for (
          let c = Math.max(0, Math.ceil((a - box.x0) / cell - 0.5));
          c <= end;
          c++
        )
          cells[r * (GRID + 1) + c] |= bit;
      }
  };
  fill((y) => runs(rings, y), box.y0, box.y1, 1);
  for (const { panels } of strips)
    for (const poly of panels) {
      const { y0, y1 } = boxOf([poly]);
      fill((y) => runs([poly], y), y0, y1, 2);
    }
  let [both, any] = [0, 0];
  for (const c of cells) {
    if (c) any++;
    if (c === 3) both++;
  }
  return any ? both / any : 0;
}

/** Part of a ring inside a convex panel. */
function clipped(ring: Point[], panel: Point[]): Point[] {
  const turn = panel.reduce((s, [x, y], i) => {
    const [u, v] = panel[(i + 1) % panel.length];
    return s + x * v - u * y;
  }, 0);
  let out = ring;
  for (let i = 0; i < panel.length && out.length; i++) {
    const [ax, ay] = panel[i];
    const [bx, by] = panel[(i + 1) % panel.length];
    const side = ([x, y]: Point) =>
      ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) * Math.sign(turn);
    const next: Point[] = [];
    for (let k = 0; k < out.length; k++) {
      const p = out[k];
      const q = out[(k + 1) % out.length];
      const [sp, sq] = [side(p), side(q)];
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    out = next;
  }
  return out;
}

/** What the picture leaves on each panel. */
function printed(strip: Strip, regions: PolygonRegion[], paper: string): Strip {
  const boxes = regions.map((r) => boxOf([r.outer]));
  const print = strip.panels.map((panel): Print[] => {
    const b = boxOf([panel]);
    return regions.flatMap((region, i) => {
      const o = boxes[i];
      if (
        !region.color ||
        o.x0 > b.x1 ||
        o.x1 < b.x0 ||
        o.y0 > b.y1 ||
        o.y1 < b.y0
      )
        return [];
      const rings = [region.outer, ...region.holes]
        .map((r) => clipped(r, panel))
        .filter((r) => r.length > 2);
      return rings.length ? [{ color: region.color, rings }] : [];
    });
  });
  // Paper that shows past the outline takes the colour most of its panel has.
  const colors = print.map((on) => {
    const most = on
      .map(({ color, rings }) => ({ color, size: areaOf(rings[0]) }))
      .sort((a, b) => b.size - a.size)[0];
    return most?.color ?? paper;
  });
  return { ...strip, colors, print };
}

const areaOf = (ring: Point[]) =>
  Math.abs(
    ring.reduce((s, [x, y], i) => {
      const [u, v] = ring[(i + 1) % ring.length];
      return s + x * v - u * y;
    }, 0),
  ) / 2;

function paperOf(regions: PolygonRegion[]): string | undefined {
  const total = new Map<string, number>();
  for (const { color, outer, holes } of regions)
    if (color)
      total.set(
        color,
        (total.get(color) ?? 0) +
          areaOf(outer) -
          holes.reduce((s, h) => s + areaOf(h), 0),
      );
  return [...total].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Fold paper strips into a filled picture; undefined when rows do not suit the shape. */
export function rowStrips(
  regions: PolygonRegion[],
): { strips: Strip[]; match: number } | undefined {
  const outline = silhouette(regions);
  if (!outline.length) return undefined;
  let best:
    { strips: Strip[]; match: number; rows: number; angle: number } | undefined;
  for (const rows of ROWS) {
    for (const angle of ANGLES) {
      const rings = outline.map((r) => r.map((p) => spin(p, -angle)));
      const box = boxOf(rings);
      const w = Math.max(box.x1 - box.x0, box.y1 - box.y0) / rows;
      const count = Math.max(1, Math.round((box.y1 - box.y0) / w));
      const width = (box.y1 - box.y0) / count;
      const chains = chainsOf(spansOf(rings, box.y0, width, count));
      if (!chains.length || chains.length > MAX_STRIPS) continue;
      // Fewer panels than planned means two creases fell together.
      const strips = chains.flatMap((chain) =>
        weave(chain, box.y0, width, rings),
      );
      if (
        strips.length > MAX_STRIPS ||
        !strips.every((s) => s.panels.length % 4 === 3 && sound(s))
      )
        continue;
      // Fewer strips are better paper, as long as the figure does not suffer.
      const score = match(strips, rings);
      const worth = score - strips.length * 0.004;
      if (!best || worth > best.match - best.strips.length * 0.004)
        best = { strips, match: score, rows, angle };
    }
    if (best && best.match >= PLENTY) break;
  }
  if (!best || best.match < ENOUGH) return undefined;
  const { angle } = best;
  const back = (p: Point) => spin(p, angle);
  const paper = paperOf(regions);
  return {
    match: best.match,
    strips: best.strips.map(({ panels, creases }) => {
      const strip: Strip = {
        panels: panels.map((p) => p.map(back)),
        creases: creases.map(([a, b]): Joint => [back(a), back(b)]),
        // A tab, a row, then three panels to turn around on before every next row.
        front: panels.map((_, i) => i % 4 === 1),
      };
      return paper ? printed(strip, regions, paper) : strip;
    }),
  };
}
