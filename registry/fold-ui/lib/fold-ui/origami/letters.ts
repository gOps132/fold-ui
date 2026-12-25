/**
 * Text folded letter by letter: every letter or emoji has a sheet of its own.
 *
 * Each letter is compiled as a chain by itself, a lane. The lanes are then laid side by side: equal
 * sheets in a row while flat, and the letters of the word where the font puts them once folded.
 */
import { magnify, type ChainFrame, type ChainOptions, type CompiledChain } from "./chain";
import { delays, type Scene } from "./engine";
import type { Point, Pose } from "./geometry";
import { map } from "./geometry";
import { drawText } from "./glyph";
import { EM, GAP } from "./layout";
import { getStandardShape, standardTarget, type OrigamiTarget, type SheetLook, type StandardShapeId } from "./morph";
import { designed } from "./strip";

type Box = [number, number, number, number];
type Text = Extract<OrigamiTarget, { type: "text" }>;
/** Takes a point of a lane to the page: `to + k * (point - from)`. */
type Place = { k: number; from: Point; to: Point };

const SPACE = EM * 0.35;
/** Room between flat sheets, as a share of their size. */
const APART = 0.12;

const isLetters = (t: OrigamiTarget): t is Text => t.type === "text" && !!t.perLetter;
const lettersOf = (text: string) =>
  Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);
const smooth = (v: number) => {
  const x = Math.min(1, Math.max(0, v));
  return x * x * (3 - 2 * x);
};

function boxOf(points: Iterable<readonly number[]>): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return box;
}
const corners = ([x0, y0, x1, y1]: Box): Point[] => [[x0, y0], [x1, y1]];
const middle = ([x0, y0, x1, y1]: Box): Point => [(x0 + x1) / 2, (y0 + y1) / 2];
const span = ([x0, y0, x1, y1]: Box) => Math.max(x1 - x0, y1 - y0, 1e-6);
const between = (a: Box, b: Box, s: number) => a.map((v, i) => v + (b[i] - v) * s) as Box;

/**
 * The targets of every letter's own chain. Undefined when the text folds from one sheet, as it does
 * when the chain has a figure or another sheet than the one it starts from: letters are only kept
 * apart on their way between that sheet and a word, or between words.
 */
export function lanesOf(
  targets: readonly OrigamiTarget[],
  startShape: StandardShapeId = "square",
): OrigamiTarget[][] | undefined {
  const start = getStandardShape(startShape).id;
  const isStart = (t: OrigamiTarget) => t.type === "standard" && getStandardShape(t.shape).id === start;
  const words = targets.map((t) => (isLetters(t) ? lettersOf(t.text).filter((c) => c.trim()) : undefined));
  const count = words.find((w) => w)?.length ?? 0;
  if (count < 1) return undefined;
  if (words.some((w, i) => (w ? w.length !== count : !isStart(targets[i])))) return undefined;
  return Array.from({ length: count }, (_, i) =>
    targets.map((t, k) =>
      isLetters(t) ? { ...t, text: words[k]![i], label: words[k]![i], perLetter: undefined } : t,
    ),
  );
}

/** Where the font puts each letter of the word, around the word's own middle. */
export function wordBoxes(target: Text, draw = drawText): Box[] {
  const boxes: Box[] = [];
  let x = 0;
  for (const c of lettersOf(target.text)) {
    const built = target.font ? undefined : designed(c, EM);
    if (!c.trim()) {
      x += built?.width || SPACE;
      continue;
    }
    const drawing = built?.strips.length ? undefined : draw(c, target.font);
    const points = built?.strips.length
      ? built.strips.flatMap((s) => s.panels.flat())
      : (drawing?.layers.flatMap((l) => l.rings.flat()) ?? []);
    const [x0, y0, x1, y1] = points.length ? boxOf(points) : [0, 0, EM * 0.6, EM];
    boxes.push([x0 + x, y0, x1 + x, y1]);
    x += (built?.strips.length ? built.width : (drawing?.width ?? EM * 0.6)) + GAP;
  }
  const [cx, cy] = middle(boxOf(boxes.flatMap(corners)));
  return boxes.map(([x0, y0, x1, y1]) => [x0 - cx, y0 - cy, x1 - cx, y1 - cy]);
}

/** Long strips lie below each other, other sheets side by side. */
const stacks = (width: number, height: number) => width > height * 2.5;

/** The middle of each of `n` sheets of this size. */
function rowOf(n: number, width: number, height: number): Point[] {
  const stacked = stacks(width, height);
  const step = stacked ? height * 2 : width * (1 + APART);
  return Array.from({ length: n }, (_, i) => {
    const at = (i - (n - 1) / 2) * step;
    return stacked ? [0, at] : [at, 0];
  });
}

const put = ({ k, from, to }: Place, [x0, y0, x1, y1]: Box): Box => [
  to[0] + k * (x0 - from[0]),
  to[1] + k * (y0 - from[1]),
  to[0] + k * (x1 - from[0]),
  to[1] + k * (y1 - from[1]),
];

/** What the paper covers just now, seen from right above `eye`. Without one, seen from far away. */
function seenBox(frame: ChainFrame, eye?: Point): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { opacity, poly, pose } of frame.panels) {
    if (opacity <= 0) continue;
    for (const q of poly) {
      const [px, py, z] = map(pose, q);
      let [x, y] = [px, py];
      if (eye) {
        const larger = magnify(z, frame.perspective);
        x = eye[0] + (x - eye[0]) * larger;
        y = eye[1] + (y - eye[1]) * larger;
      }
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
    }
  }
  return box;
}

/** How far letter `delay` is when the step is at `u`, as in `OrigamiEngine`. */
const lag = (u: number, delay: number, stagger: number) =>
  u >= 1 || stagger >= 1 ? u : Math.min(1, Math.max(0, (u - delay * stagger) / (1 - stagger)));

/** Compile text that folds letter by letter. Undefined when it has to fold from one sheet. */
export function compileLetters(
  targets: readonly OrigamiTarget[],
  options: ChainOptions,
  compile: (targets: readonly OrigamiTarget[], options: ChainOptions) => CompiledChain,
): CompiledChain | undefined {
  const lanes = lanesOf(targets, options.startShape);
  if (!lanes) return undefined;
  // A letter that comes twice is worked out once.
  const known = new Map<string, CompiledChain>();
  const chains = lanes.map((lane) => {
    const key = JSON.stringify(lane);
    const chain = known.get(key) ?? compile(lane, options);
    known.set(key, chain);
    return chain;
  });
  const [first] = chains;
  const { maxProgress, morphMode } = first;
  const def = getStandardShape(first.startShape);
  const sheet = boxOf(def.polygon);
  const row = rowOf(lanes.length, sheet[2] - sheet[0], sheet[3] - sheet[1]);

  /** The figure of each lane at rest at each of its stops. */
  const figures = chains.map((chain) => targets.map((_, stop) => seenBox(chain.evaluate(stop, undefined, true))));
  const words = targets.map((t) => (isLetters(t) ? wordBoxes(t, options.drawText) : undefined));
  // All flat sheets have one size, about that of a letter.
  const sizes = words.flatMap((word) => word?.map(span) ?? []);
  const even = sizes.reduce((sum, size) => sum + size, 0) / sizes.length / span(sheet);
  const flatPlaces = row.map(([x, y]): Place => ({ k: even, from: middle(sheet), to: [x * even, y * even] }));
  const places = figures.map((boxes, i) =>
    boxes.map((box, stop): Place => {
      const cell = words[stop]?.[i];
      return cell
        ? { k: span(cell) / span(box), from: middle(box), to: middle(cell) }
        : { ...flatPlaces[i], from: middle(box) };
    }),
  );
  const cells = places.map((stops, i) => stops.map((place, stop) => put(place, figures[i][stop])));
  const isStart = targets.map((t) => t.type === "standard" && getStandardShape(t.shape).id === def.id);

  const stacked = stacks(sheet[2] - sheet[0], sheet[3] - sheet[1]);
  /**
   * From the space of a flat sheet to that of a letter. Strips lie below each other and letters
   * side by side, so strips first move apart sideways and only then up or down.
   */
  const spread = (flat: Box, letter: Box, s: number): Box => {
    if (!stacked) return between(flat, letter, smooth(s));
    const [x0, , x1] = between(flat, letter, smooth(s * 2));
    const [, y0, , y1] = between(flat, letter, smooth(s * 2 - 1));
    return [x0, y0, x1, y1];
  };
  /**
   * The letter's own space on the page when the step is at `u`. All spaces move together, however
   * late a letter folds, so they never cross. A fold goes back to the flat sheet on its way from
   * one figure to the next; a cut goes straight there.
   */
  const spaceAt = (lane: number, step: number, u: number): Box => {
    const [from, to] = [cells[lane][step], cells[lane][step + 1] ?? cells[lane][step]];
    if (morphMode === "cut")
      return isStart[step + 1] ? spread(to, from, 1 - u) : isStart[step] ? spread(from, to, u) : between(from, to, smooth(u));
    const [end, t] =
      isStart[step] || (!isStart[step + 1] && u > 0.5)
        ? [to, isStart[step] ? u : u * 2 - 1]
        : [from, isStart[step + 1] ? 1 - u : 1 - u * 2];
    return spread(put(flatPlaces[lane], sheet), end, (t - 0.6) / 0.4);
  };
  /** Paper that covers `now` fills its space, whatever shape it has just then. */
  const fitted = (now: Box, space: Box): Place => ({
    k: Math.min(
      (space[2] - space[0]) / Math.max(now[2] - now[0], 1e-6),
      (space[3] - space[1]) / Math.max(now[3] - now[1], 1e-6),
    ),
    from: middle(now),
    to: middle(space),
  });

  const evaluate = (
    progress: number,
    scene?: Pick<Scene, "angle" | "panelStagger"> & Partial<Scene>,
    shownOnly = false,
  ): ChainFrame => {
    const p = Math.min(maxProgress, Math.max(0, Number.isFinite(progress) ? progress : 0));
    const step = Math.min(Math.max(0, maxProgress - 1), Math.floor(p));
    const u = maxProgress ? p - step : 1;
    const late = delays(
      { order: scene?.order ?? "left-to-right", seed: scene?.seed ?? 0, custom: scene?.custom ?? [] },
      lanes.length,
    );
    const spaces: Box[] = [];
    const merged: ChainFrame = {
      panels: [],
      totalArea: 0,
      visibleArea: 0,
      bounds: sheet,
      preserveColors: false,
      colorBlend: 0,
      perspective: 0,
      step,
      stepProgress: u,
      progress: p,
    };
    chains.forEach((chain, i) => {
      const own = maxProgress ? lag(u, late[i], scene?.stagger ?? 0) : 1;
      const frame = chain.evaluate(maxProgress ? step + own : 0, scene, shownOnly);
      // Every sheet is seen from right above, so that paper standing up never leans over the next.
      const look = middle(seenBox(frame));
      const space = spaceAt(i, step, u);
      const { k, from, to } = fitted(seenBox(frame, look), space);
      const at = ([x, y]: Point): Point => [to[0] + k * (x - from[0]), to[1] + k * (y - from[1])];
      const eye = at(look);
      const looks = new Map<SheetLook, SheetLook>();
      const lookOf = (own: SheetLook) => {
        let mine = looks.get(own);
        if (!mine) {
          const { prints, preserveColors, colorBlend } = own;
          mine = {
            prints: prints && { ...prints, scale: prints.scale * k },
            preserveColors,
            colorBlend,
            perspective: (own.perspective ?? frame.perspective ?? 1) / k,
            eye,
          };
          looks.set(own, mine);
        }
        return mine;
      };
      const before = merged.panels.length;
      for (const panel of frame.panels) {
        const [r, d, n, o] = panel.pose;
        const pose: Pose = [r, d, n, [...at([o[0], o[1]]), k * o[2]]];
        merged.panels.push({
          ...panel,
          poly: panel.poly.map(([x, y]): Point => [x * k, y * k]),
          crease: [
            [panel.crease[0][0] * k, panel.crease[0][1] * k],
            [panel.crease[1][0] * k, panel.crease[1][1] * k],
          ],
          pose,
          parent: panel.parent < 0 ? panel.parent : panel.parent + before,
          area3d: panel.area3d * k * k,
          sheet: lookOf(panel.sheet ?? frame),
        });
      }
      merged.totalArea += frame.totalArea * k * k;
      merged.visibleArea += frame.visibleArea * k * k;
      merged.preserveColors ||= frame.preserveColors;
      merged.colorBlend = Math.max(merged.colorBlend, frame.colorBlend);
      merged.perspective = Math.max(merged.perspective!, frame.perspective ?? 1);
      spaces.push(space);
    });
    merged.bounds = boxOf(spaces.flatMap(corners));
    merged.camera = merged.bounds;
    return merged;
  };

  const stops = targets.map((_, stop) => boxOf(places.flatMap((p, i) => corners(put(p[stop], figures[i][stop])))));
  const flat = boxOf(flatPlaces.flatMap((p) => corners(put(p, sheet))));
  const warnings = [...new Set(chains.flatMap((c) => c.report.warnings))];
  return {
    ...first,
    targets: [...targets],
    bounds: boxOf([flat, ...stops].flatMap(corners)),
    report: {
      ...first.report,
      targets: targets.length,
      warnings,
      steps: first.report.steps.map((_, s) => {
        const each = chains.map((c) => c.report.steps[s]);
        const sum = (of: (step: (typeof each)[number]) => number) => each.reduce((v, e) => v + of(e), 0);
        const label = (k: number) => {
          const t = targets[k];
          return t.label ?? (t.type === "text" ? t.text : t.type === "standard" ? getStandardShape(t.shape).label : "");
        };
        return {
          fromLabel: label(s),
          toLabel: label(s + 1),
          panels: sum((e) => e.panels),
          visibleAreaFrom: sum((e) => e.visibleAreaFrom),
          visibleAreaTo: sum((e) => e.visibleAreaTo),
          warnings: [...new Set(each.flatMap((e) => e.warnings))],
        };
      }),
    },
    evaluate,
  };
}

/** A flat sheet for every letter, or one for the whole target. */
export function flatSheets(
  targets: readonly OrigamiTarget[],
  options: ChainOptions,
  compile: (targets: readonly OrigamiTarget[], options: ChainOptions) => CompiledChain,
): CompiledChain {
  const lanes = lanesOf(targets, options.startShape);
  const sheets = targets.map(() => standardTarget(options.startShape ?? "square"));
  const one = compile(sheets, { startShape: options.startShape });
  if (!lanes || lanes.length < 2) return one;
  const { polygon } = getStandardShape(one.startShape);
  const box = boxOf(polygon);
  const row = rowOf(lanes.length, box[2] - box[0], box[3] - box[1]);
  const camera = boxOf(row.flatMap(([x, y]) => corners([box[0] + x, box[1] + y, box[2] + x, box[3] + y])));
  return {
    ...one,
    bounds: camera,
    evaluate: (progress, scene, shownOnly) => {
      const frame = one.evaluate(progress, scene, shownOnly);
      const n = frame.panels.length;
      return {
        ...frame,
        camera,
        bounds: camera,
        totalArea: frame.totalArea * row.length,
        visibleArea: frame.visibleArea * row.length,
        panels: row.flatMap(([x, y], i) =>
          frame.panels.map((panel) => {
            const [r, d, u, o] = panel.pose;
            return {
              ...panel,
              parent: panel.parent < 0 ? panel.parent : panel.parent + i * n,
              pose: [r, d, u, [o[0] + x, o[1] + y, o[2]]] as Pose,
            };
          }),
        ),
      };
    },
  };
}
