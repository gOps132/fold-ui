/**
 * `<fold-origami>`: folded paper as an HTML element, for any page or framework. Call
 * `defineFoldOrigami()` once in the browser; importing this file on a server does nothing.
 *
 *   <fold-origami label="Star" autoplay><svg …>…</svg></fold-origami>
 *
 * Drawings inside it are the shapes: one folds from the start sheet, several fold one into the next.
 * Until the script has run the page shows the drawings themselves. Paper is styled from CSS with the
 * `--fold-*` properties, and at single moments of the fold with `<fold-step>` children.
 */
import { checkOrigami, closest } from "./check";
import { cssProperty, readSetting } from "./css-style";
import type { FoldTiming } from "./fold-timing";
import { textTarget } from "./morph";
import { enclosing } from "./scroll";
import { createOrigami, type OrigamiController, type OrigamiOptions } from "./sdk";
import { STYLE, type FoldStep } from "./steps";

export type FoldOrigamiElement = HTMLElement &
  Omit<OrigamiController, "progress" | "update" | "destroy"> & {
    /** Live progress. Setting it is setting the `progress` attribute; null hands folding back. */
    get progress(): number;
    set progress(value: number | null);
    /** What attributes cannot say, such as `scene` or callbacks. These win over attributes. */
    options: Partial<OrigamiOptions>;
    /** Everything wrong with the attributes, steps and options, one plain sentence each. */
    readonly problems: string[];
  };

declare global {
  interface HTMLElementTagNameMap {
    "fold-origami": FoldOrigamiElement;
  }
}

/** The attributes of `<fold-origami>`; the rest of its behaviour is set through `options`. */
export const ATTRIBUTES = [
  "label", "text", "font", "font-weight", "targets", "start-shape", "mode", "surface", "preset",
  "tilt", "turn", "orbit", "colors", "tolerance", "max-panels", "autoplay", "scroll", "progress",
] as const;

/** The attribute of `<fold-step>` for each style setting: `paper`, `line-width`. */
const styleAttributes = STYLE.map((key) => ({
  key,
  name: key === "paper" ? key : cssProperty(key).slice("--fold-".length),
}));
export const STEP_ATTRIBUTES = ["at", "target", ...styleAttributes.map(({ name }) => name), "tilt", "turn"];

const SHEET = `
:host { display: block; height: 14rem; }
:host([hidden]) { display: none; }
canvas { display: block; width: 100%; height: 100%; cursor: grab; user-select: none; -webkit-user-select: none; }
canvas:active { cursor: grabbing; }
canvas[role="img"] { cursor: inherit; }
canvas:focus { outline: none; }
canvas:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
`;

const isOn = (value: string | null) => value !== null && value.trim().toLowerCase() !== "false";
/** A switch that can also name something: `scroll`, `scroll="section"`. */
const isOnFor = (value: string | null) =>
  !isOn(value) || !value?.trim() || value.trim().toLowerCase() === "true" ? isOn(value) : value.trim();
const own = (el: Element, name: string) => [...el.children].filter((c) => c.localName === name);

/** Reads one element's attributes, noting what cannot be used. */
function reader(el: Element, problems: string[], where = "") {
  const say = (name: string, wanted: string) =>
    problems.push(`${where}${name} is ${JSON.stringify(el.getAttribute(name))}; use ${wanted}.`);
  return {
    say,
    text: (name: string) => el.getAttribute(name)?.trim() || undefined,
    number(name: string) {
      const value = el.getAttribute(name);
      if (value === null) return undefined;
      const digits = value.trim().replace(/deg$/i, "");
      if (digits && Number.isFinite(Number(digits))) return Number(digits);
      say(name, "a number");
      return undefined;
    },
  };
}

function readStep(el: Element, problems: string[], where: string): FoldStep | undefined {
  const { say, text, number } = reader(el, problems, where);
  for (const { name } of el.attributes) {
    if (STEP_ATTRIBUTES.includes(name) || /^(class|id|slot|style|data-.*)$/.test(name)) continue;
    const near = closest(name, STEP_ATTRIBUTES);
    problems.push(`${where}${name} is not an attribute of fold-step.${near ? ` Did you mean ${near}?` : ""}`);
  }
  const moment = text("at");
  if (moment === undefined) {
    problems.push(`${where}at is missing.`);
    return undefined;
  }
  const scene = Object.fromEntries(
    styleAttributes.flatMap(({ key, name }) => {
      const raw = el.getAttribute(name);
      if (raw === null) return [];
      // Written without a value, a switch is on, as in HTML.
      const value = readSetting(key, raw === "" && (key === "lines" || key === "overlay") ? "on" : raw);
      if (value !== undefined) return [[key, value]];
      say(name, key === "paper" || key === "back" ? "an opaque CSS colour" : key === "lines" || key === "overlay" ? "on or off" : "a number");
      return [];
    }),
  );
  const [tilt, turn, target] = [number("tilt"), number("turn"), number("target")];
  const view = { ...(tilt === undefined ? {} : { tilt }), ...(turn === undefined ? {} : { turn }) };
  return {
    at: Number.isFinite(Number(moment)) ? Number(moment) : moment,
    ...(target === undefined ? {} : { target }),
    ...(Object.keys(scene).length ? { scene } : {}),
    ...(Object.keys(view).length ? { view } : {}),
  } as FoldStep;
}

/** The options an element's attributes and children describe. `targets` is missing without a shape. */
function readElement(el: Element, problems: string[]): Partial<OrigamiOptions> {
  const { say, text, number } = reader(el, problems);
  for (const { name } of el.attributes) {
    if ((ATTRIBUTES as readonly string[]).includes(name)) continue;
    const style = styleAttributes.find((s) => s.name === name);
    if (style) problems.push(`${name} is not an attribute of fold-origami; set ${cssProperty(style.key)} in CSS.`);
    else if (!/^(class|id|slot|style|title|lang|dir|hidden|role|part|key|data-.*|aria-.*|on.*)$/.test(name)) {
      const near = closest(name, ATTRIBUTES);
      if (near) problems.push(`${name} is not an attribute of fold-origami. Did you mean ${near}?`);
    }
  }

  let targets: OrigamiOptions["targets"] | undefined;
  const drawings = own(el, "svg").map((svg) => svg.outerHTML);
  const words = text("text");
  const listed = text("targets");
  if (listed) {
    try {
      targets = JSON.parse(listed);
    } catch {
      say("targets", "a JSON list");
    }
  }
  if (targets === undefined && drawings.length) {
    const sheet = { type: "standard", shape: text("start-shape") ?? "square" } as const;
    targets = drawings.length === 1 ? drawings[0] : [sheet, ...drawings];
  }
  if (targets === undefined && words) {
    const family = text("font");
    const weight = text("font-weight");
    // Without a font the built-in letters are folded.
    const font = family || weight ? { family: family ?? "sans-serif", ...(weight ? { weight } : {}) } : undefined;
    targets = textTarget(words, undefined, { font });
  }

  const steps = own(el, "fold-step").flatMap((child, i) => readStep(child, problems, `fold-step ${i + 1}: `) ?? []);
  const [tilt, turn] = [number("tilt"), number("turn")];
  const [tolerance, maxPanels] = [number("tolerance"), number("max-panels")];
  const title = el.querySelector("svg > title")?.textContent?.trim();
  return {
    ...(targets === undefined ? {} : { targets }),
    label: text("label") ?? text("aria-label") ?? words ?? (title || "Folded paper"),
    startShape: text("start-shape"),
    morphMode: text("mode") as OrigamiOptions["morphMode"],
    surface: text("surface") as OrigamiOptions["surface"],
    preset: text("preset") as OrigamiOptions["preset"],
    view: tilt === undefined && turn === undefined ? undefined : { tilt: tilt ?? 0, turn: turn ?? 0 },
    fidelity: tolerance === undefined && maxPanels === undefined ? undefined : { tolerance, maxPanels },
    steps: steps.length ? steps : undefined,
    orbit: isOn(el.getAttribute("orbit")),
    preserveColors: isOn(el.getAttribute("colors")),
    autoplay: isOn(el.getAttribute("autoplay")),
    scroll: isOnFor(el.getAttribute("scroll")),
    progress: number("progress"),
  };
}

/** Registers the element. Safe to call twice, and does nothing where there is no page. */
export function defineFoldOrigami(name = "fold-origami") {
  if (typeof customElements === "undefined" || customElements.get(name)) return;

  class FoldOrigami extends HTMLElement {
    #canvas: HTMLCanvasElement;
    #fold: OrigamiController | undefined;
    #options: Partial<OrigamiOptions> = {};
    #unset: Record<string, undefined> = {};
    #rest = 0;
    #stale = false;
    #changes = new MutationObserver(() => this.#later());

    constructor() {
      super();
      const root = this.attachShadow({ mode: "open" });
      // Not a <style> element, which a strict content security policy would block.
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(SHEET);
      root.adoptedStyleSheets = [sheet];
      this.#canvas = document.createElement("canvas");
      this.#canvas.part.add("canvas");
      root.append(this.#canvas);
    }

    connectedCallback() {
      // Set before the element was defined, these would hide the real ones.
      for (const key of ["options", "progress", "scroll"] as const) {
        if (!Object.hasOwn(this, key)) continue;
        const own = this as unknown as Record<string, unknown>;
        const value = own[key];
        delete own[key];
        own[key] = value;
      }
      this.#changes.observe(this, { attributes: true, childList: true, characterData: true, subtree: true });
      this.#later();
    }

    disconnectedCallback() {
      // Moved within the page it is back at once, and keeps its paper.
      queueMicrotask(() => {
        if (this.isConnected || !this.#fold) return;
        this.#changes.disconnect();
        this.#stop();
      });
    }

    #stop() {
      if (!this.#fold) return;
      // Taken away while folding, it comes back as a whole shape.
      const { animating, progress } = this.#fold;
      this.#rest = animating ? Math.round(progress) : progress;
      this.#fold.destroy();
      this.#fold = undefined;
    }

    /** Several changes at once are read once, and only when the page has all children. */
    #later() {
      if (this.#stale) return;
      this.#stale = true;
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => this.#now(), { once: true });
      } else queueMicrotask(() => this.#now());
    }

    #now() {
      if (!this.#stale || !this.isConnected) {
        this.#stale = false;
        return;
      }
      this.#stale = false;
      const read = { ...readElement(this, []), ...this.#options };
      if (read.targets === undefined) {
        this.#stop();
        this.#canvas.width = 0;
        return;
      }
      const tell = (type: string, detail: unknown) =>
        this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail }));
      const options = {
        ...this.#unset,
        ...read,
        onStep: (step) => {
          read.onStep?.(step);
          tell("foldstep", { step });
        },
        onReport: (report) => {
          read.onReport?.(report);
          tell("foldreport", report);
        },
        onViewChange: (view) => {
          read.onViewChange?.(view);
          tell("foldview", view);
        },
      } as OrigamiOptions;
      if (this.#fold) {
        this.#fold.update(options);
        // A class or style on the element itself may have changed the CSS.
        this.#fold.refresh();
      } else this.#fold = createOrigami(this.#canvas, { ...options, start: this.#rest || options.start });
    }

    #ready() {
      if (document.readyState !== "loading") this.#now();
      return this.#fold;
    }

    get options() {
      return this.#options;
    }
    set options(options: Partial<OrigamiOptions>) {
      // An option taken out has to be named once more to go back to its default.
      for (const key of Object.keys(this.#options)) this.#unset[key] = undefined;
      this.#options = { ...options };
      if (this.isConnected) this.#later();
    }
    get progress() {
      return this.#ready()?.progress ?? this.#rest;
    }
    set progress(value: number | null) {
      if (value === null || value === undefined) this.removeAttribute("progress");
      else this.setAttribute("progress", String(value));
    }
    get maxProgress() {
      return this.#ready()?.maxProgress ?? 0;
    }
    get animating() {
      return this.#ready()?.animating ?? false;
    }
    get ready() {
      return this.#ready()?.ready ?? false;
    }
    get report() {
      return this.#ready()?.report;
    }
    get problems() {
      const problems: string[] = [];
      const read = { ...readElement(this, problems), ...this.#options };
      if (read.targets === undefined) {
        problems.push("There is nothing to fold; put an <svg> inside, or set text or targets.");
        read.targets = "?";
      }
      if (typeof read.scroll === "string" && read.scroll.trim() && !enclosing(this, read.scroll)) {
        problems.push(`scroll is ${JSON.stringify(read.scroll)}, which matches no ancestor; use a CSS selector of one.`);
      }
      return [...problems, ...checkOrigami(read)];
    }
    folds(target?: number) {
      return this.#ready()?.folds(target) ?? [];
    }
    limit(target: number, fold: string, wanted: FoldTiming) {
      return this.#ready()?.limit(target, fold, wanted) ?? wanted;
    }
    play() {
      this.#ready()?.play();
    }
    reverse() {
      this.#ready()?.reverse();
    }
    toggle() {
      this.#ready()?.toggle();
    }
    stepTo(step: number) {
      this.#ready()?.stepTo(step);
    }
    seek(progress: number) {
      this.#ready()?.seek(progress);
    }
    pause() {
      this.#ready()?.pause();
    }
    refresh() {
      this.#ready()?.refresh();
    }
  }
  // Every element already has a scroll() method, so React 19 assigns a `scroll` prop as a property
  // instead of writing the attribute. Reading still gives the method; assigning sets the attribute.
  Object.defineProperty(FoldOrigami.prototype, "scroll", {
    configurable: true,
    get: () => HTMLElement.prototype.scroll,
    set(this: HTMLElement, value: unknown) {
      // A replacement method stays a method.
      if (typeof value === "function") Object.defineProperty(this, "scroll", { configurable: true, writable: true, value });
      else if (value === null || value === undefined || value === false) this.removeAttribute("scroll");
      else this.setAttribute("scroll", value === true ? "" : String(value));
    },
  });
  customElements.define(name, FoldOrigami);
}
