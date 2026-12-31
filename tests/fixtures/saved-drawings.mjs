import { readFileSync } from "node:fs";
import { FIX } from "./uncut-shapes.mjs";

export const STAR = '<svg viewBox="0 0 100 100"><path d="M50 5 61 38 96 38 68 59 79 93 50 72 21 93 32 59 4 38 39 38Z"/></svg>';
export const HEART = '<svg viewBox="0 0 24 24"><path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13Z"/></svg>';
export const LOGO = readFileSync(new URL("../../app/icon.svg", import.meta.url), "utf8");
export const RING = FIX.ring;
/** Too wide for a strip in one go: the fold goes by way of a square. */
export const WIDE = '<svg viewBox="0 0 10 10"><path d="M1 1H9V9H1Z"/></svg>';
