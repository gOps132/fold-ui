import { presets, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";

/** Red and black two-sided paper, as on the landing page. */
const paper = { paper: "#2a221c", back: "#bd2703" };
const base: Scene = { ...presets.crisp, ...paper, text: "Origami", stagger: 0.22 };

export const DEFAULT: Scene = base;

/** Everything but the text, so a preset keeps what you typed. */
export const PRESETS: { name: string; scene: Omit<Scene, "text"> }[] = [
  { name: "Strip", scene: base },
  { name: "Word strip", scene: { ...base, connection: "word", stagger: 0.5, order: "left-to-right" } },
  {
    name: "Gathered",
    scene: { ...base, start: "blob", panelOrder: "random-seeded", panelStagger: 0.6, order: "center-out" },
  },
  {
    name: "Pile",
    scene: { ...base, start: "pile", panelOrder: "left-to-right", panelStagger: 0.55, envelope: 6 },
  },
  {
    name: "Fan",
    scene: { ...base, start: "fan", panelOrder: "center-out", panelStagger: 0.5, damping: 0.8, response: 0.8 },
  },
  {
    name: "Pinwheel",
    scene: { ...base, start: "pinwheel", panelOrder: "along-strip", panelStagger: 0.7, angle: 150 },
  },
  {
    name: "Loose pieces",
    scene: { ...base, connection: "loose", start: "blob", panelOrder: "random-seeded", panelStagger: 0.6 },
  },
  {
    name: "Crease map",
    scene: { ...presets["crease-map"], ...paper, stagger: 0.22 },
  },
];
