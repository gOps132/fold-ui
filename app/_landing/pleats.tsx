"use client";

import * as React from "react";
import { presets, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { renderer } from "@/registry/fold-ui/lib/fold-ui/origami/canvas";

/**
 * One uncut sheet in a Miura fold, with a picture on each run of faces: the faces turned left carry `left`,
 * the faces turned right carry `right`. Every cell leans on its own spring, so the turn travels as a wave.
 */
const OPEN = Math.PI / 3; // how steep the pleats stand when the sheet is open
const SHUT = 1.535;
const LEAN = 0.9; // short of 1, so a sliver of the other picture always shows
const ZIG = 0.3; // how far each row slants when open, and when shut
const ZAG = 1.2;

function word(text: string, paper: string, back: string, w: number, h: number, probe = false) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  if (probe) c.getContext("2d", { willReadFrequently: true });
  const s = {
    ...presets.crisp,
    connection: "word",
    text,
    paper,
    back,
    shading: probe ? 0 : 0.5,
    shadow: probe ? 0 : 0.2,
    grain: probe ? 0 : 0.1,
  } as Scene;
  renderer(c, [...text], s)([...text].map(() => 1));
  return c;
}

const fibreCache = new Map<string, HTMLCanvasElement>();
const pictureCache = new Map<string, HTMLCanvasElement>();

function fibreGround(ground: string, fibre: string, w: number, h: number) {
  const key = `${ground}|${fibre}|${w}x${h}`;
  const hit = fibreCache.get(key);
  if (hit) return hit;
  if (fibreCache.size >= 8) fibreCache.clear();
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = ground;
  x.fillRect(0, 0, w, h);
  let n = 7;
  const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  x.strokeStyle = fibre;
  x.lineWidth = Math.max(1, w / 1800);
  for (let i = 0; i < (w * h) / 5200; i++) {
    const a = r() * w, b = r() * h, t = r() * 6.3, l = 8 + r() * 26;
    x.beginPath(); x.moveTo(a, b);
    x.quadraticCurveTo(a + Math.cos(t) * l, b + Math.sin(t) * l, a + Math.cos(t + 0.7) * l * 1.6, b + Math.sin(t + 0.7) * l * 1.6);
    x.stroke();
  }
  fibreCache.set(key, c);
  return c;
}

/** A sheet of paper with a folded word laid on it, as large as it goes. */
function picture(text: string, ground: string, paper: string, back: string, fibre: string, w: number, h: number, area: { w: number; h: number; y: number }) {
  const cacheKey = `${text}|${ground}|${paper}|${back}|${fibre}|${w}x${h}|${area.w.toFixed(1)}x${area.h.toFixed(1)}@${area.y.toFixed(1)}`;
  const cached = pictureCache.get(cacheKey);
  if (cached) return cached;
  if (pictureCache.size >= 16) pictureCache.clear();

  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d")!;
  x.drawImage(fibreGround(ground, fibre, w, h), 0, 0);

  // Measure the word's solid paper silhouette without shading, shadows or grain.
  const big = word(text, paper, back, w, h, true);
  const px = big.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  let l = w, t = h, rr = 0, b = 0;
  for (let v = 0; v < h; v++) {
    let idx = v * w * 4 + 3;
    for (let u = 0; u < w; u++, idx += 4) {
      if (px[idx] > 200) {
        if (u < l) l = u;
        if (u > rr) rr = u;
        if (v < t) t = v;
        if (v > b) b = v;
      }
    }
  }
  const k = Math.min(area.w / Math.max(1, rr - l), area.h / Math.max(1, b - t));
  const sharp = word(text, paper, back, Math.round(w * k), Math.round(h * k));
  x.drawImage(sharp, w / 2 - ((l + rr) / 2) * k, area.y - ((t + b) / 2) * k);
  pictureCache.set(cacheKey, c);
  return c;
}

const VERT = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 t; layout(location=3) in float side;
uniform vec2 view; uniform float eye, reach; uniform vec3 mid; uniform vec3 lx, ly, lz; uniform bool light;
out vec4 vt; out vec3 vl; flat out vec3 vn; flat out float vs;
void main() {
  vt = t; vn = n; vs = side;
  vec3 m = p - mid; vl = vec3(dot(m, lx), dot(m, ly), -dot(m, lz)) / reach;
  if (light) { gl_Position = vec4(vl, 1.); vl = vl * .5 + .5; return; }
  vl = vl * .5 + .5;
  float w = 1. - p.z / eye;
  gl_Position = vec4(p.xy / view, -p.z / eye * .5 * w, w);
}`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec4 vt; in vec3 vl; flat in vec3 vn; flat in float vs;
uniform sampler2D a, b, c0; uniform float fresh, mark; uniform vec3 ca, cb; uniform sampler2DShadow depth; uniform vec3 lz; uniform bool light;
out vec4 o;
float lit(float bias) {
  float s = 0., e = .5 / 2048.;
  for (int i = 0; i < 4; i++) s += texture(depth, vec3(vl.xy + e * vec2(i & 1, i >> 1) * 2. - e, vl.z - bias));
  if (any(lessThan(vl, vec3(0.))) || any(greaterThan(vl, vec3(1.)))) s = 4.; // outside the shadow map nothing is in shade
  return s / 4.;
}
void main() {
  if (light) return;
  vec3 ink = vec3(22., 32., 42.) / 255.;
  bool odd = vs > 5.; float side = odd ? vs - 10. : vs;
  if (side > 1.5) { float k = (1. - lit(.001)) * .13 * (1. - mark); o = vec4(ink * k, k); return; }
  vec3 c = side < .5 ? texture(a, vt.xy).rgb : mix(texture(c0, vt.xy).rgb, texture(b, vt.xy).rgb, fresh);
  vec3 n = normalize(vn);
  if (!gl_FrontFacing) { n = -n; c = vec3(251., 251., 249.) / 255.; }
  c = mix(c, odd ? cb : ca, mark);
  // Flat tone per face, then one hard shadow from the neighbouring folds.
  float d = dot(n, lz);
  float s = mix(d > 0. ? lit(.0035) : 0., 1., mark);
  c = mix(ink, c, clamp(.66 + .44 * max(d, 0.), 0., 1.)) * mix(.84, 1., s);
  // Worn paper along each crease.
  vec2 g = min(vt.zw, 1. - vt.zw) / fwidth(vt.zw);
  c = mix(c, vec3(.98), .3 * (1. - mark) * (1. - smoothstep(.3, 1.3, min(g.x, g.y))));
  o = vec4(c, 1.);
}`;

const unit = (v: number[]) => { const l = Math.hypot(...v); return v.map((k) => k / l); };
const LZ = unit([-0.1, 0.56, 0.82]);
const LX = unit([LZ[2], 0, -LZ[0]]);
const LY = [LZ[1] * LX[2] - LZ[2] * LX[1], LZ[2] * LX[0] - LZ[0] * LX[2], LZ[0] * LX[1] - LZ[1] * LX[0]];
const MAP = 2048;

function painter(el: HTMLCanvasElement) {
  const gl = el.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
    // A driver that cannot build the shader keeps the page's still; throwing would take the page down.
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s) ?? "shader"); return null; }
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const at = (n: string) => gl.getUniformLocation(prog, n);
  const u = { view: at("view"), eye: at("eye"), reach: at("reach"), light: at("light"), mid: at("mid"), fresh: at("fresh"), mark: at("mark"), ca: at("ca"), cb: at("cb"), b: at("b"), c0: at("c0") };
  gl.uniform3fv(at("lx"), LX); gl.uniform3fv(at("ly"), LY); gl.uniform3fv(at("lz"), LZ);
  gl.uniform1i(at("a"), 0); gl.uniform1i(at("b"), 1); gl.uniform1i(at("depth"), 2); gl.uniform1i(at("c0"), 3);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  [3, 3, 4, 1].reduce((o, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o); return o + n * 4; }, 0);
  const pics = [gl.createTexture(), gl.createTexture(), gl.createTexture()];
  let top = 1, under = 3; // texture units of the newest and the previous right-hand picture
  const map = gl.createTexture(), fb = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, MAP, MAP);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
  gl.drawBuffers([gl.NONE]);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  let bufBytes = 0;
  return {
    /** Prints the left picture (0), or a new right picture (1) over the last one. */
    print(img: HTMLCanvasElement, side: 0 | 1) {
      if (side) { [top, under] = [under, top]; gl.uniform1i(u.b, top); gl.uniform1i(u.c0, under); }
      const unit = side ? top : 0;
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, pics[unit === 3 ? 2 : unit]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    },
    /** `data` holds the sheet, then six vertices of table for the shadow to land on. */
    paint(data: Float32Array, W: number, H: number, reach: number, mid: Float32Array, fresh: number, mark: number, ca: Float32Array, cb: Float32Array) {
      const n = data.length / 11;
      if (data.byteLength !== bufBytes) {
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        bufBytes = data.byteLength;
      } else {
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      }
      gl.uniform2f(u.view, W / 2, H / 2); gl.uniform1f(u.eye, W * 4); gl.uniform1f(u.reach, reach); gl.uniform3fv(u.mid, mid); gl.uniform1f(u.fresh, fresh);
      gl.uniform1f(u.mark, mark); gl.uniform3fv(u.ca, ca); gl.uniform3fv(u.cb, cb);
      // When fully docked (mark >= 1), the fragment shader ignores both the shadow map and the floor quad.
      const docked = mark >= 1;
      if (!docked) {
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, MAP, MAP);
        gl.uniform1i(u.light, 1); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, n - 6);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, map);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform1i(u.light, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
      if (!docked) {
        gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, n - 6, 6);
      }
      gl.depthMask(true); gl.drawArrays(gl.TRIANGLES, 0, n - 6);
    },
  };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
type Spring = { x: number; v: number; to: number; k: number; c: number };
const spring = (x: number, k: number, c: number): Spring => ({ x, v: 0, to: x, k, c });
/** Moves a spring one step and says whether it is still going. */
const step = (s: Spring, dt: number) => {
  s.v += ((s.to - s.x) * s.k - s.v * s.c) * dt; s.x += s.v * dt;
  if (Math.abs(s.to - s.x) + Math.abs(s.v) > 0.002) return true;
  s.x = s.to; s.v = 0; return false;
};

const rgb = (hex: string) => new Float32Array([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
const MARK = 26; // px, the parked mark
const CATCH = 0.55, LET_GO = 0.4; // scroll progress where the header takes the packet, and where it gives it back
const FIBRE = "rgba(251,251,249,.14)";
const smooth = (t: number) => { const v = clamp(t); return v * v * (3 - 2 * v); };
type Print = { text: string; ground: string; paper: string; back: string };

/** `left` stays; each time it comes round again the hidden side is printed with the next of `rights`. */
export function Pleats({ left, rights }: { left: Print; rights: Print[] }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const flip = React.useRef<(x?: number, y?: number) => void>(() => {});
  const [says, setSays] = React.useState(left.text);

  React.useEffect(() => {
    const el = ref.current!, box = el.parentElement!, dockAt = document.querySelector("[data-dock]") as HTMLElement | null;
    const nameEl = dockAt?.nextElementSibling as HTMLElement | null;
    const labelEl = box.nextElementSibling as HTMLElement | null;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let gl = painter(el);
    let lost = false; // the GPU took the context: nothing may draw until it is back
    const leftRgb = rgb(left.ground);
    const rightsRgb = rights.map((r) => rgb(r.ground));
    const midVec = new Float32Array(3);
    let begin = 0, later = 0, turn = 0, cyc = 0, W = 0, H = 0, N = 0, M = 0, w = 0, s = 0, wide = 0, tall = 0, frame = 0, last = 0;
    let folds = [0, 0, 0, 0, 0], waist = 0;
    let slotRect: { left: number; top: number; width: number; height: number } | null = null;
    let way = 0;
    let lastNameTransform = "";
    let lastZIndex = "";
    let pendingReprint = false;
    let suspended = false;
    let cells: Spring[] = [], due: number[] = [];
    let data = new Float32Array(0), pt = new Float32Array(0);
    let now = still ? 1 : -1, finger: { x: number; y: number } | null = null, shut = 0;
    let area = { w: 0, h: 0, y: 0 }, size: [number, number] = [0, 0], fine = 1;
    const lens = spring(0, 120, 20); // how much the pointer turns the paper under it
    const grip = spring(0, 170, 14); // how far a press gathers the sheet
    const pack = spring(still ? 0 : 1, 34, 8.2); // 1 is the folded packet, 0 the open sheet
    const away = spring(0, 210, 29); // follows the scroll and folds the sheet up
    const dock = spring(0, 190, 23); // 1 is parked beside the name; the header pulls it in and holds it
    const leanX = spring(0, 240, 17), leanY = spring(0, 240, 17); // the parked mark pulled off its place
    const swell = spring(0, 300, 15); // the parked mark opening a little under the pointer
    let held = false, landed = false;
    const fresh = spring(1, 60, 16);
    const yaw = spring(0, 60, 13), pitch = spring(0, 60, 13);

    const measureDock = () => {
      if (!dockAt) { slotRect = null; way = 0; return; }
      const r = dockAt.getBoundingClientRect();
      slotRect = { left: r.left, top: r.top, width: r.width, height: r.height };
      way = MARK + 10; // the name makes way for the mark that parks beside it
    };

    const ink = (p: Print) => picture(p.text, p.ground, p.paper, p.back, FIBRE, ...size, area);
    const flushReprint = () => {
      if (!pendingReprint || !gl || lost || !W || held || document.hidden) return;
      pendingReprint = false;
      gl.print(ink(rights[++turn % rights.length]), 1);
      fresh.x = 0;
      wake();
    };
    const setup = () => {
      const nw = el.clientWidth, nh = el.clientHeight;
      if (lost || !nw || (nw === W && nh === H)) return;
      const d = Math.min(2, devicePixelRatio);
      W = nw; H = nh; el.width = Math.round(W * d); el.height = Math.round(H * d);
      const small = W < 700;
      const [n, m] = small ? [9, 12] : [22, 11];
      // The sheet runs off the page on three sides and starts under the header.
      const head = box.getBoundingClientRect().top + scrollY, label = labelEl!.getBoundingClientRect().top + scrollY;
      measureDock();
      wide = W * 1.12; tall = (H - head) * 1.1; cyc = H / 2 - head - tall / 2;
      const f = LEAN * (Math.PI / 2 - OPEN);
      w = wide / (n * 2 * Math.cos(OPEN) * Math.cos(f));
      s = tall / m / Math.cos(ZIG);
      fine = Math.min(d, 1.5);
      size = [Math.round(wide * fine), Math.round(tall * fine)];
      area = { w: W * 0.84 * fine, h: (label - head) * 0.72 * fine, y: ((label - head) / 2) * fine };
      const first = ink(left);
      if (!gl) {
        const flat = el.getContext("2d");
        if (flat) { flat.drawImage(first, (W - wide) / 2 * d, head * d, wide * d, tall * d); box.dataset.painted = ""; }
        return;
      }
      gl.print(first, 0);
      gl.print(ink(rights[turn % rights.length]), 1);
      if (n !== N || m !== M) {
        N = n; M = m;
        folds = [0, 1, 2, 3, 4].map((k) => Math.round((k * N) / 2));
        waist = Math.round(M / 2);
        cells = Array.from({ length: N * (M + 1) }, () => spring(now, 95, 13));
        due = cells.map(() => 0);
        data = new Float32Array((N * 2 * M * 6 + 6) * 11);
        pt = new Float32Array((N * 2 + 1) * (M + 1) * 3);
      }
      wake();
    };

    // The turn starts where the paper was touched and travels out from there.
    const send = (to: number, x: number, y: number, wait = 0) => {
      now = to;
      setSays(to > 0 ? left.text : rights[turn % rights.length].text);
      clearTimeout(later);
      pendingReprint = false;
      // Once the right-hand side is hidden again, print the next one on it.
      if (to > 0 && gl && !still) {
        later = window.setTimeout(() => {
          if (!gl || held || lost || document.hidden) { pendingReprint = true; return; }
          gl.print(ink(rights[++turn % rights.length]), 1);
          fresh.x = 0;
          wake();
        }, wait + 2100);
      }
      if (still) { cells.forEach((c) => { c.x = c.to = to; }); el.animate([{ opacity: 0 }, { opacity: 1 }], 180); wake(); return; }
      const t = performance.now() + wait;
      for (let i = 0; i < N; i++) for (let j = 0; j <= M; j++)
        due[i * (M + 1) + j] = t + Math.hypot(((i + 0.5) / N - x) * wide, (j / M - y) * tall) / wide * 800;
      wake();
    };

    const draw = (t: number) => {
      if (document.hidden) { frame = 0; suspended = true; return; }
      const dt = Math.min(0.032, (t - last) / 1000 || 0.016);
      last = t;
      let busy = false;
      if (step(dock, dt)) busy = true;
      if (step(leanX, dt)) busy = true;
      if (step(leanY, dt)) busy = true;
      if (step(swell, dt)) busy = true;
      const trip = clamp(dock.x), mark = smooth((dock.x - 0.4) / 0.5);
      const docked = held && mark >= 1;
      if (docked) {
        // Fully docked as a monochrome 26px mark: hero wave springs are invisible, so settle them cleanly.
        for (const q of [lens, grip, pack, yaw, pitch, away, fresh]) { q.x = q.to; q.v = 0; }
        for (let k = 0; k < cells.length; k++) { cells[k].x = cells[k].to = now; cells[k].v = 0; due[k] = 0; }
      } else {
        for (const q of [lens, grip, pack, yaw, pitch, away, fresh]) if (step(q, dt)) busy = true;
      }
      const gone = smooth(away.x / CATCH);
      if (held && !landed && dock.x > 0.97) { landed = true; swell.v -= 7; busy = true; } // the click as it seats
      const shutBy = 1 - (1 - clamp(pack.x, -0.12)) * (1 - gone) * (1 - clamp(grip.x, -0.25) * 0.5);
      const a = OPEN + (SHUT - OPEN) * shutBy, zig = ZIG + (ZAG - ZIG) * clamp(shutBy);
      const dy = s * Math.cos(zig), slant = (s * Math.sin(zig)) / 2, rise = w * Math.sin(a);
      const print = (s * Math.sin(ZIG)) / 2 / wide;
      const tip = gone * 0.9 + clamp(pack.x) * 1.05, spin = clamp(pack.x) * -0.7;
      const cy = Math.cos(yaw.x), sy = Math.sin(yaw.x), cx = Math.cos(pitch.x - tip), sx = Math.sin(pitch.x - tip);
      const cz = Math.cos(spin), sz = Math.sin(spin);

      const cols = N * 2 + 1;
      // Shut, the packet shrinks to a mark and parks beside the name in the header.
      const long = Math.max(N * 2 * w * Math.cos(SHUT) + s, M * s * Math.cos(ZAG));
      if (nameEl) {
        const tx = dock.x * way + leanX.x * 0.75;
        const ty = leanY.x * 0.4;
        const nextTransform = tx === 0 && ty === 0 ? "" : `translate(${tx}px, ${ty}px)`;
        if (nextTransform !== lastNameTransform) {
          nameEl.style.transform = nextTransform;
          lastNameTransform = nextTransform;
        }
      }
      const nextZ = shut > 0.38 || dock.x > 0.01 ? "7" : "";
      if (nextZ !== lastZIndex) {
        el.style.zIndex = nextZ;
        lastZIndex = nextZ;
      }
      const size1 = 1 + ((slotRect ? MARK * 1.3 : 36) / long - 1) * trip;
      const open = 1 - clamp(shutBy);
      const goX = slotRect ? (slotRect.left + slotRect.width / 2 - W / 2) * dock.x + leanX.x : 0;
      const goY = (cyc * open) * (1 - trip) + (slotRect ? (H / 2 - slotRect.top - slotRect.height / 2) * dock.x - leanY.x : 0);
      // The mark is the same sheet with most of its creases flattened: four panels, two rows.
      const big = MARK * (1 + swell.x * 0.14);
      const invEye = 1 / (W * 4);
      const f1 = folds[1], f2 = folds[2], f3 = folds[3];

      if (docked) {
        for (let j = 0; j <= M; j++) {
          const down = j <= waist ? j / waist / 2 : 0.5 + (j - waist) / (M - waist) / 2;
          const point = 1 - Math.abs(down - 0.5) * 2;
          const py = (0.5 - down) * big;
          const pxBias = (point - 0.5) * big * 0.2 - leanX.x * (down - 0.5) * 0.5;
          for (let i = 0; i < cols; i++) {
            let k = 0; while (k < 3 && i > folds[k + 1]) k++;
            const e = (i - folds[k]) / (folds[k + 1] - folds[k]);
            const ridge = k % 2 ? 1 - e : e;
            const vx = ((k + e) / 4 - 0.5) * big * 0.8 + pxBias;
            const vz = (ridge - 0.5) * big * 0.16;
            const flat = 1 - vz * invEye;
            const o = (j * cols + i) * 3;
            pt[o] = (vx + goX) * flat;
            pt[o + 1] = (py + goY) * flat;
            pt[o + 2] = vz;
          }
        }
      } else {
        const fingerRadius = Math.min(270, wide * 0.3);
        const halfA = LEAN * (Math.PI / 2 - a);
        const liftScale = 1 - clamp(shutBy);
        for (let j = 0; j <= M; j++) {
          let x = 0;
          for (let i = 0; i < N; i++) {
            const k = i * (M + 1) + j, c = cells[k];
            if (due[k]) { busy = true; if (t >= due[k]) due[k] = 0; }
            if (!due[k]) {
              let near = 0;
              if (finger && lens.x > 0.01) {
                const r = Math.hypot(((i + 0.5) / N - finger.x) * wide, (j / M - finger.y) * tall) / fingerRadius;
                near = clamp(1.5 - r) * lens.x;
              }
              c.to = now * (1 - 2 * clamp(near));
            }
            if (step(c, dt)) busy = true;
            const f = clamp(c.x, -1.08, 1.08) * halfA;
            const lift = Math.min(26, Math.abs(c.v) * 2.6) * liftScale; // paper rides up as the wave passes
            const o = (j * cols + i * 2) * 3;
            pt[o] = x; pt[o + 2] = i ? (pt[o + 2] + lift) / 2 : lift;
            x += w * Math.cos(a - f);
            pt[o + 3] = x; pt[o + 5] = rise + lift;
            x += w * Math.cos(a + f);
            pt[o + 6] = x; pt[o + 8] = lift;
          }
          const y = (M / 2 - j) * dy, off = (j % 2 ? slant : -slant) - x / 2;
          const down = mark > 0 ? (j <= waist ? j / waist / 2 : 0.5 + (j - waist) / (M - waist) / 2) : 0;
          const point = mark > 0 ? 1 - Math.abs(down - 0.5) * 2 : 0;
          const py = (0.5 - down) * big;
          const pxBias = (point - 0.5) * big * 0.2 - leanX.x * (down - 0.5) * 0.5;
          for (let i = 0; i < cols; i++) {
            const o = (j * cols + i) * 3;
            const X = pt[o] + off, Z = pt[o + 2] - rise / 2;
            const x1 = X * cz - y * sz, y1 = X * sz + y * cz;
            const x2 = x1 * cy + Z * sy, z2 = Z * cy - x1 * sy;
            let px = x2 * size1, ppy = (y1 * cx - z2 * sx) * size1, pz = (y1 * sx + z2 * cx) * size1;
            if (mark > 0) {
              let k = 0; while (k < 3 && i > folds[k + 1]) k++;
              const e = (i - folds[k]) / (folds[k + 1] - folds[k]);
              const ridge = k % 2 ? 1 - e : e;
              const vx = ((k + e) / 4 - 0.5) * big * 0.8 + pxBias;
              const vz = (ridge - 0.5) * big * 0.16;
              px += (vx - px) * mark;
              ppy += (py - ppy) * mark;
              pz += (vz - pz) * mark;
            }
            // Parked far from the middle of the view, perspective would make the edges ragged; cancel it.
            const flat = 1 - pz * invEye * mark;
            pt[o] = (px + goX) * flat; pt[o + 1] = (ppy + goY) * flat; pt[o + 2] = pz;
          }
        }
      }

      let q = 0;
      const invN = 1 / N, invM = 1 / M;
      for (let j = 0; j < M; j++) {
        const row0 = j * cols, row1 = (j + 1) * cols;
        const v0 = j * invM, v1 = (j + 1) * invM;
        const p0Off = j % 2 ? print : -print;
        const p1Off = (j + 1) % 2 ? print : -print;
        for (let i = 0; i < N * 2; i++) {
          const p0 = (row0 + i) * 3, p1 = (row1 + i) * 3, p2 = (row1 + i + 1) * 3, p3 = (row0 + i + 1) * 3;
          const e0 = pt[p2] - pt[p0], e1 = pt[p2 + 1] - pt[p0 + 1], e2 = pt[p2 + 2] - pt[p0 + 2];
          const g0 = pt[p3] - pt[p1], g1 = pt[p3 + 1] - pt[p1 + 1], g2 = pt[p3 + 2] - pt[p1 + 2];
          const nx = e1 * g2 - e2 * g1, ny = e2 * g0 - e0 * g2, nz = e0 * g1 - e1 * g0;
          const colBase = (i >> 1) * invN;
          const u00 = colBase + p0Off, u01 = colBase + p1Off;
          const u10 = colBase + invN + p0Off, u11 = colBase + invN + p1Off;
          const sideVal = (i & 1) + ((i >= f1 && i < f2) || i >= f3 ? 10 : 0);

          // Triangle 1: p0 (r=0,b=0), p1 (r=0,b=1), p2 (r=1,b=1)
          data[q++] = pt[p0]; data[q++] = pt[p0 + 1]; data[q++] = pt[p0 + 2]; data[q++] = nx; data[q++] = ny; data[q++] = nz; data[q++] = u00; data[q++] = v0; data[q++] = 0; data[q++] = 0; data[q++] = sideVal;
          data[q++] = pt[p1]; data[q++] = pt[p1 + 1]; data[q++] = pt[p1 + 2]; data[q++] = nx; data[q++] = ny; data[q++] = nz; data[q++] = u01; data[q++] = v1; data[q++] = 0; data[q++] = 1; data[q++] = sideVal;
          data[q++] = pt[p2]; data[q++] = pt[p2 + 1]; data[q++] = pt[p2 + 2]; data[q++] = nx; data[q++] = ny; data[q++] = nz; data[q++] = u11; data[q++] = v1; data[q++] = 1; data[q++] = 1; data[q++] = sideVal;
          // Triangle 2: p0 (r=0,b=0), p2 (r=1,b=1), p3 (r=1,b=0)
          data[q++] = pt[p0]; data[q++] = pt[p0 + 1]; data[q++] = pt[p0 + 2]; data[q++] = nx; data[q++] = ny; data[q++] = nz; data[q++] = u00; data[q++] = v0; data[q++] = 0; data[q++] = 0; data[q++] = sideVal;
          data[q++] = pt[p2]; data[q++] = pt[p2 + 1]; data[q++] = pt[p2 + 2]; data[q++] = nx; data[q++] = ny; data[q++] = nz; data[q++] = u11; data[q++] = v1; data[q++] = 1; data[q++] = 1; data[q++] = sideVal;
          data[q++] = pt[p3]; data[q++] = pt[p3 + 1]; data[q++] = pt[p3 + 2]; data[q++] = nx; data[q++] = ny; data[q++] = nz; data[q++] = u10; data[q++] = v0; data[q++] = 1; data[q++] = 0; data[q++] = sideVal;
        }
      }
      if (!docked) {
        const R = W * 1.2, floor = (-rise / 2 - 18) * size1;
        data[q++] = -R; data[q++] = -R; data[q++] = floor; data[q++] = 0; data[q++] = 0; data[q++] = 1; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 2;
        data[q++] = R; data[q++] = -R; data[q++] = floor; data[q++] = 0; data[q++] = 0; data[q++] = 1; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 2;
        data[q++] = R; data[q++] = R; data[q++] = floor; data[q++] = 0; data[q++] = 0; data[q++] = 1; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 2;
        data[q++] = -R; data[q++] = -R; data[q++] = floor; data[q++] = 0; data[q++] = 0; data[q++] = 1; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 2;
        data[q++] = R; data[q++] = R; data[q++] = floor; data[q++] = 0; data[q++] = 0; data[q++] = 1; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 2;
        data[q++] = -R; data[q++] = R; data[q++] = floor; data[q++] = 0; data[q++] = 0; data[q++] = 1; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 0; data[q++] = 2;
      }
      midVec[0] = goX; midVec[1] = goY; midVec[2] = 0;
      gl!.paint(data, W, H, Math.hypot(wide, tall) * 0.62 * size1, midVec, clamp(fresh.x), mark, leftRgb, rightsRgb[turn % rightsRgb.length]);
      box.dataset.painted = ""; // the CSS still under the canvas can go
      frame = busy ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => {
      if (document.hidden) { suspended = true; return; }
      if (!frame && gl && N && W && !lost) { last = 0; frame = requestAnimationFrame(draw); }
    };

    const where = (e: { clientX: number; clientY: number }) => {
      return { x: (e.clientX - (W - wide) / 2) / wide, y: (e.clientY - box.getBoundingClientRect().top) / tall };
    };
    const move = (e: PointerEvent) => {
      if (still || e.pointerType === "touch") return;
      finger = where(e);
      lens.to = 1; yaw.to = (finger.x - 0.5) * 0.2; pitch.to = (finger.y - 0.5) * 0.24;
      wake();
    };
    const leave = () => { lens.to = grip.to = yaw.to = pitch.to = 0; wake(); };
    const down = () => { if (!still) { grip.to = 1; wake(); } };
    const up = () => { grip.to = 0; wake(); };
    const scroll = () => {
      // A still picture scrolls with the page; only the live sheet stays put and folds.
      if (still || !gl) { el.style.transform = `translateY(${-scrollY}px)`; return; }
      const v = clamp((scrollY - H * 0.03) / (H * 0.85));
      if (v === shut) return;
      shut = away.to = v;
      if (!held && v >= CATCH) { held = true; landed = false; measureDock(); }
      else if (held && v <= LET_GO) { held = false; flushReprint(); }
      // Close by, the packet already leans toward the header. Held, it stretches before it comes away.
      const near = clamp((v - LET_GO) / (CATCH - LET_GO));
      dock.to = held ? 1 : near * near * 0.08;
      leanY.to = held ? (1 - near) * 9 : 0; leanX.to = 0;
      if (v > 0.02) lens.to = 0;
      wake();
    };
    // The parked mark reaches for a pointer that comes close, and springs back when it goes.
    const attract = (e: PointerEvent) => {
      if (still || !held || !slotRect || e.pointerType === "touch") return;
      const dx = e.clientX - slotRect.left - slotRect.width / 2, dy = e.clientY - slotRect.top - slotRect.height / 2;
      const pull = clamp(1 - Math.hypot(dx, dy) / 120);
      const x = dx * pull * 0.32, y = dy * pull * 0.32;
      if (x === leanX.to && y === leanY.to && pull === swell.to) return;
      leanX.to = x; leanY.to = y; swell.to = pull; wake();
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (frame) { cancelAnimationFrame(frame); frame = 0; suspended = true; }
      } else {
        flushReprint();
        if (suspended) { suspended = false; wake(); }
      }
    };
    flip.current = (x, y) => {
      const p = x === undefined ? { x: 0.5, y: 0.5 } : where({ clientX: x, clientY: y! });
      if (!still) grip.v += 3;
      lens.x = 0; // the paper under the pointer already shows the other side
      send(-now, p.x, p.y);
    };

    const onLost = (e: Event) => {
      e.preventDefault(); // or the browser never gives it back
      lost = true;
      cancelAnimationFrame(frame); frame = 0;
      delete box.dataset.painted;
    };
    const onRestored = () => {
      gl = painter(el);
      if (!gl) return; // stay on the still
      lost = false;
      W = 0; // print everything again
      fresh.x = fresh.to = 1;
      setup();
      flushReprint();
    };
    el.addEventListener("webglcontextlost", onLost);
    el.addEventListener("webglcontextrestored", onRestored);
    setup();
    if (!still && gl) { pack.to = 1; begin = window.setTimeout(() => { pack.to = 0; if (!held || dock.x < 0.9) wake(); }, 250); send(1, 0, 1, 1500); }
    scroll();
    const seen = new ResizeObserver(setup);
    seen.observe(el);
    const on = { pointermove: move, pointerleave: leave, pointerdown: down, pointerup: up, pointercancel: leave } as Record<string, (e: PointerEvent) => void>;
    for (const k in on) box.addEventListener(k, on[k] as EventListener);
    addEventListener("scroll", scroll, { passive: true });
    addEventListener("pointermove", attract, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(frame); clearTimeout(begin); clearTimeout(later); seen.disconnect();
      el.removeEventListener("webglcontextlost", onLost); el.removeEventListener("webglcontextrestored", onRestored); delete box.dataset.painted;
      for (const k in on) box.removeEventListener(k, on[k] as EventListener);
      removeEventListener("scroll", scroll); removeEventListener("pointermove", attract);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [left, rights]);

  return (
    <button
      type="button" className="d-pleats"
      aria-label={`A folded sheet of paper that reads “${says}” from this side. Press to see the other side.`}
      onClick={(e) => (e.detail ? flip.current(e.clientX, e.clientY) : flip.current())}
    >
      <canvas ref={ref} aria-hidden />
    </button>
  );
}
