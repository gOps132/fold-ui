#!/usr/bin/env node
/**
 * Performance measurement harness for fold-ui.
 *
 * Profiles (headless Chromium + DevTools throttling):
 *   - slow-phone: 360x800, DPR 2, touch, CPU 6x slower, Slow 4G (1.6 Mbps / 750 kbps / 150 ms)
 *   - mid-phone:  390x844, DPR 3, touch, CPU 4x slower, Fast 4G (9 Mbps / 1.5 Mbps / 60 ms)
 *   - desktop:    1280x800, DPR 1, mouse, no CPU or network throttling
 *
 * Usage:
 *   node scripts/perf-measure.mjs --out /tmp/perf-run --runs 5 [--profiles slow-phone,mid-phone,desktop] [--journeys all] [--cpu-profile]
 *   node scripts/perf-measure.mjs --url http://127.0.0.1:4123 --out /tmp/perf-run --runs 5
 *   node scripts/perf-measure.mjs --url-a http://127.0.0.1:4123 --url-b http://127.0.0.1:4124 --label-a before --label-b after --out /tmp/perf-cmp --runs 5
 *   node scripts/perf-measure.mjs --screenshots /tmp/shots [--url http://127.0.0.1:4123]
 */

import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const PROFILES = {
  "slow-phone": {
    name: "slow-phone",
    viewport: { width: 360, height: 800 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    cpuRate: 6,
    network: {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    },
  },
  "mid-phone": {
    name: "mid-phone",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
    cpuRate: 4,
    network: {
      offline: false,
      latency: 60,
      downloadThroughput: (9 * 1024 * 1024) / 8,
      uploadThroughput: (1.5 * 1024 * 1024) / 8,
    },
  },
  desktop: {
    name: "desktop",
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
    cpuRate: 1,
    network: null,
  },
};

const ALL_JOURNEYS = [
  "home-load",
  "home-scroll",
  "home-idle",
  "home-hero",
  "home-demos",
  "playground",
  "origami-engine",
  "origami-lab",
];

function parseArgs(argv) {
  const opts = {
    runs: 5,
    profiles: Object.keys(PROFILES),
    journeys: [...ALL_JOURNEYS],
    out: null,
    url: null,
    urlA: null,
    urlB: null,
    labelA: "before",
    labelB: "after",
    cpuProfile: false,
    screenshots: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--runs") opts.runs = Number(argv[++i]);
    else if (a === "--profiles") opts.profiles = argv[++i].split(",").filter(Boolean);
    else if (a === "--journeys") {
      const v = argv[++i];
      opts.journeys = v === "all" ? [...ALL_JOURNEYS] : v.split(",").filter(Boolean);
    } else if (a === "--out") opts.out = argv[++i];
    else if (a === "--url") opts.url = argv[++i];
    else if (a === "--url-a") opts.urlA = argv[++i];
    else if (a === "--url-b") opts.urlB = argv[++i];
    else if (a === "--label-a") opts.labelA = argv[++i];
    else if (a === "--label-b") opts.labelB = argv[++i];
    else if (a === "--cpu-profile") opts.cpuProfile = true;
    else if (a === "--screenshots") opts.screenshots = argv[++i];
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function startServer(cwd = process.cwd()) {
  const port = await getFreePort();
  const child = spawn("pnpm", ["exec", "next", "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  let stderr = "";
  child.stderr.on("data", (d) => { stderr += d.toString(); });
  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`next start exited early (${child.exitCode}): ${stderr}`);
    }
    try {
      const res = await fetch(baseUrl);
      if (res.ok) break;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  const stop = () => {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      try { child.kill("SIGTERM"); } catch {}
    }
  };
  return { baseUrl, stop };
}

/**
 * Analyze Chrome DevTools trace events for the renderer main thread (`CrRendererMain`).
 * Uses an event stack for complete ("X") events so nested events do not double-count self time.
 */
function analyzeTrace(events, windowStartUs = -Infinity, windowEndUs = Infinity) {
  // Find all CrRendererMain threads; pick the one with the most activity in our window.
  const mainThreads = [];
  for (const e of events) {
    if (e.ph === "M" && e.name === "thread_name" && e.args?.name === "CrRendererMain") {
      mainThreads.push({ pid: e.pid, tid: e.tid });
    }
  }
  const threadSet = new Set(mainThreads.map((t) => `${t.pid}:${t.tid}`));
  const byThread = new Map();

  for (const e of events) {
    if (e.ph !== "X" || typeof e.dur !== "number" || e.dur <= 0) continue;
    const key = `${e.pid}:${e.tid}`;
    if (threadSet.size && !threadSet.has(key)) continue;
    const start = e.ts;
    const end = e.ts + e.dur;
    if (end < windowStartUs || start > windowEndUs) continue;
    let list = byThread.get(key);
    if (!list) { list = []; byThread.set(key, list); }
    list.push(e);
  }

  // Pick the busiest CrRendererMain thread.
  let bestEvents = [];
  for (const list of byThread.values()) {
    if (list.length > bestEvents.length) bestEvents = list;
  }

  bestEvents.sort((a, b) => a.ts - b.ts || b.dur - a.dur);

  const SCRIPT_NAMES = new Set([
    "EvaluateScript",
    "v8.compile",
    "v8.compileModule",
    "v8.evaluateModule",
    "FunctionCall",
    "EventDispatch",
    "TimerFire",
    "FireAnimationFrame",
    "FireIdleCallback",
    "RunMicrotasks",
    "V8.Execute",
    "v8.callFunction",
    "XHRReadyStateChange",
    "XHRLoad",
    "ParseHTML",
    "RequestAnimationFrame",
  ]);
  const STYLE_NAMES = new Set([
    "UpdateLayoutTree",
    "RecalculateStyles",
    "ParseAuthorStyleSheet",
    "ScheduleStyleRecalculation",
  ]);
  const LAYOUT_NAMES = new Set([
    "Layout",
    "UpdateLayerTree",
    "HitTest",
  ]);
  const PAINT_NAMES = new Set([
    "Paint",
    "PrePaint",
    "CompositeLayers",
    "Layerize",
    "Commit",
    "RasterTask",
    "DecodeImage",
    "DrawLazyPixelRef",
    "PaintImage",
    "UpdateLayer",
  ]);
  const GC_NAMES = new Set([
    "MinorGC",
    "MajorGC",
    "V8.GCScavenger",
    "V8.GCCompactor",
    "V8.GCIncrementalMarking",
  ]);
  const TASK_NAMES = new Set([
    "RunTask",
    "ThreadControllerImpl::RunTask",
  ]);

  const bucketOf = (name) => {
    if (SCRIPT_NAMES.has(name)) return "script";
    if (STYLE_NAMES.has(name)) return "style";
    if (LAYOUT_NAMES.has(name)) return "layout";
    if (PAINT_NAMES.has(name)) return "paint";
    if (GC_NAMES.has(name) || name.startsWith("V8.GC")) return "gc";
    return "other";
  };

  // Compute self-time for every X event via nesting stack, and collect top-level RunTask durations.
  const stack = [];
  const totals = { script: 0, style: 0, layout: 0, paint: 0, gc: 0, other: 0 };
  const tasks = [];
  let rafCount = 0;
  let timerCount = 0;
  let jsExecutedUs = 0;

  // Clip event duration to [windowStartUs, windowEndUs]
  const clip = (s, e) => Math.max(0, Math.min(e, windowEndUs) - Math.max(s, windowStartUs));

  for (const ev of bestEvents) {
    const start = ev.ts;
    const end = ev.ts + ev.dur;
    while (stack.length && stack[stack.length - 1].end <= start) {
      const done = stack.pop();
      const b = bucketOf(done.name);
      if (done.selfUs > 0) totals[b] += done.selfUs;
    }
    const durClipped = clip(start, end);
    if (stack.length) {
      stack[stack.length - 1].selfUs -= durClipped;
    }
    const isTask = TASK_NAMES.has(ev.name);
    if (isTask && !stack.some((s) => s.isTask)) {
      tasks.push({ startUs: start, durMs: durClipped / 1000 });
    }
    if (ev.name === "FireAnimationFrame") rafCount++;
    if (ev.name === "TimerFire") timerCount++;
    // JS executed: top-level script evaluation / compilation / function calls
    if (
      (ev.name === "EvaluateScript" ||
        ev.name === "v8.compile" ||
        ev.name === "v8.compileModule" ||
        ev.name === "v8.evaluateModule" ||
        ev.name === "FunctionCall") &&
      !stack.some((s) => s.isJsRoot)
    ) {
      jsExecutedUs += durClipped;
    }
    stack.push({
      name: ev.name,
      end,
      selfUs: durClipped,
      isTask,
      isJsRoot:
        ev.name === "EvaluateScript" ||
        ev.name === "v8.compile" ||
        ev.name === "v8.compileModule" ||
        ev.name === "v8.evaluateModule" ||
        ev.name === "FunctionCall",
    });
  }
  while (stack.length) {
    const done = stack.pop();
    const b = bucketOf(done.name);
    if (done.selfUs > 0) totals[b] += done.selfUs;
  }

  const longTasks = tasks.filter((t) => t.durMs >= 50);
  const longTaskCount = longTasks.length;
  const longTaskLongestMs = longTasks.reduce((m, t) => Math.max(m, t.durMs), 0);
  const longTaskTotalMs = longTasks.reduce((s, t) => s + t.durMs, 0);
  const tbtMs = longTasks.reduce((s, t) => s + Math.max(0, t.durMs - 50), 0);
  const totalMainThreadMs = tasks.reduce((s, t) => s + t.durMs, 0);

  return {
    scriptMs: round2(totals.script / 1000),
    styleMs: round2(totals.style / 1000),
    layoutMs: round2(totals.layout / 1000),
    paintMs: round2(totals.paint / 1000),
    gcMs: round2(totals.gc / 1000),
    jsExecutedMs: round2(jsExecutedUs / 1000),
    totalMainThreadMs: round2(totalMainThreadMs),
    longTaskCount,
    longTaskLongestMs: round2(longTaskLongestMs),
    longTaskTotalMs: round2(longTaskTotalMs),
    tbtMs: round2(tbtMs),
    rafCount,
    timerCount,
  };
}

function summarizeCpuProfile(profile) {
  if (!profile?.nodes?.length || !profile?.samples?.length) return [];
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const selfTimeUs = new Map();
  const deltas = profile.timeDeltas ?? [];
  for (let i = 0; i < profile.samples.length; i++) {
    const id = profile.samples[i];
    const dt = deltas[i] ?? 0;
    selfTimeUs.set(id, (selfTimeUs.get(id) ?? 0) + dt);
  }
  const agg = new Map();
  for (const [id, us] of selfTimeUs.entries()) {
    const node = byId.get(id);
    if (!node) continue;
    const cf = node.callFrame;
    if (cf.functionName === "(idle)" || cf.functionName === "(program)") continue;
    const key = `${cf.functionName || "(anonymous)"} @ ${cf.url || "(native)"}:${cf.lineNumber}`;
    agg.set(key, (agg.get(key) ?? 0) + us);
  }
  return [...agg.entries()]
    .map(([fn, us]) => ({ fn, selfMs: round2(us / 1000) }))
    .sort((a, b) => b.selfMs - a.selfMs)
    .slice(0, 12);
}

function summarizeFrames(deltas) {
  if (!deltas.length) {
    return { count: 0, medianMs: 0, p95Ms: 0, worstMs: 0, pctOver16_7: 0, pctOver50: 0 };
  }
  const sorted = [...deltas].sort((a, b) => a - b);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const over16 = sorted.filter((d) => d > 16.7).length;
  const over50 = sorted.filter((d) => d > 50).length;
  return {
    count: sorted.length,
    medianMs: round2(pct(0.5)),
    p95Ms: round2(pct(0.95)),
    worstMs: round2(sorted[sorted.length - 1]),
    pctOver16_7: round2((over16 / sorted.length) * 100),
    pctOver50: round2((over50 / sorted.length) * 100),
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

class TraceSession {
  constructor(cdp) {
    this.cdp = cdp;
    this.events = [];
    this.onData = ({ value }) => {
      if (Array.isArray(value)) this.events.push(...value);
    };
  }
  async start() {
    this.events = [];
    this.cdp.on("Tracing.dataCollected", this.onData);
    await this.cdp.send("Tracing.start", {
      transferMode: "ReportEvents",
      traceConfig: {
        recordMode: "recordUntilFull",
        includedCategories: [
          "devtools.timeline",
          "disabled-by-default-devtools.timeline",
          "v8.execute",
          "blink.user_timing",
        ],
      },
    });
  }
  async stop() {
    const done = new Promise((resolve) => {
      const handler = () => {
        this.cdp.off("Tracing.tracingComplete", handler);
        resolve();
      };
      this.cdp.on("Tracing.tracingComplete", handler);
    });
    await this.cdp.send("Tracing.end");
    await done;
    this.cdp.off("Tracing.dataCollected", this.onData);
    return this.events;
  }
}

async function openProfilePage(browser, profile) {
  const context = await browser.newContext({
    viewport: profile.viewport,
    deviceScaleFactor: profile.deviceScaleFactor,
    hasTouch: profile.hasTouch,
    isMobile: profile.isMobile,
  });

  // Inject vitals + frame + event-timing collectors before any page script runs.
  await context.addInitScript(() => {
    window.__perf = {
      lcp: 0,
      fcp: 0,
      cls: 0,
      longTasks: [],
      interactions: [],
      frames: [],
      recordingFrames: false,
      lastFrame: 0,
      rafId: 0,
    };
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.startTime > window.__perf.lcp) window.__perf.lcp = e.startTime;
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.name === "first-contentful-paint" && !window.__perf.fcp) window.__perf.fcp = e.startTime;
        }
      }).observe({ type: "paint", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) window.__perf.cls += e.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__perf.longTasks.push({ start: e.startTime, dur: e.duration });
        }
      }).observe({ type: "longtask", buffered: true });
    } catch {}
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.interactionId || ["click", "pointerdown", "pointerup", "keydown"].includes(e.name)) {
            window.__perf.interactions.push({ name: e.name, dur: e.duration, start: e.startTime });
          }
        }
      }).observe({ type: "event", durationThreshold: 16, buffered: true });
    } catch {}

    window.__startFrameCapture = () => {
      const p = window.__perf;
      p.frames = [];
      p.recordingFrames = true;
      p.lastFrame = 0;
      const tick = (now) => {
        if (!p.recordingFrames) return;
        if (p.lastFrame > 0) p.frames.push(now - p.lastFrame);
        p.lastFrame = now;
        p.rafId = requestAnimationFrame(tick);
      };
      p.rafId = requestAnimationFrame(tick);
    };
    window.__stopFrameCapture = () => {
      const p = window.__perf;
      p.recordingFrames = false;
      cancelAnimationFrame(p.rafId);
      return p.frames;
    };
  });

  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Performance.enable");
  if (profile.cpuRate > 1) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuRate });
  }
  if (profile.network) {
    await cdp.send("Network.emulateNetworkConditions", profile.network);
  }

  // Track transferred JS bytes.
  const scriptRequests = new Map();
  let jsTransferredBytes = 0;
  let jsRequestCount = 0;
  cdp.on("Network.responseReceived", ({ requestId, type, response }) => {
    const isJs =
      type === "Script" ||
      /javascript|ecmascript/i.test(response.mimeType || "") ||
      /\.m?js(\?|$)/.test(response.url || "");
    if (isJs) {
      scriptRequests.set(requestId, response.url);
    }
  });
  cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
    if (scriptRequests.has(requestId)) {
      jsTransferredBytes += encodedDataLength || 0;
      jsRequestCount++;
    }
  });

  const getJsTransfer = () => ({
    jsTransferredKB: round2(jsTransferredBytes / 1024),
    jsRequestCount,
  });
  const resetJsTransfer = () => {
    scriptRequests.clear();
    jsTransferredBytes = 0;
    jsRequestCount = 0;
  };

  return { context, page, cdp, getJsTransfer, resetJsTransfer };
}

async function measureActionDelay(page, actionFn) {
  await page.evaluate(() => {
    window.__perf.interactions = [];
  });
  const t0 = await page.evaluate(() => performance.now());
  await actionFn();
  // Measure time until next frame commits after the action dispatch
  const paintMs = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const s = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - s)));
      }),
  );
  const t1 = await page.evaluate(() => performance.now());
  const events = await page.evaluate(() => window.__perf.interactions);
  const worstEventMs = events.reduce((m, e) => Math.max(m, e.dur), 0);
  return round2(Math.max(worstEventMs, paintMs, Math.min(t1 - t0, 5000)));
}

async function runWithTrace(cdp, cpuProfile, fn) {
  const tracer = new TraceSession(cdp);
  if (cpuProfile) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
    await cdp.send("Profiler.start");
  }
  await tracer.start();
  let res;
  try {
    res = await fn();
  } finally {
    // always stop trace
  }
  const events = await tracer.stop();
  let topFunctions = [];
  if (cpuProfile) {
    const { profile } = await cdp.send("Profiler.stop");
    await cdp.send("Profiler.disable");
    topFunctions = summarizeCpuProfile(profile);
  }
  const trace = analyzeTrace(events);
  return { res, trace, topFunctions };
}

async function touchDrag(cdp, x0, y0, x1, y1, steps = 8) {
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: x0, y: y0, id: 1 }],
  });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, id: 1 }],
    });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

async function runJourney(browser, baseUrl, profile, journey, { cpuProfile = false } = {}) {
  const { context, page, cdp, getJsTransfer } = await openProfilePage(browser, profile);
  try {
    if (journey === "home-load") {
      const { trace, topFunctions } = await runWithTrace(cdp, cpuProfile, async () => {
        await page.goto(`${baseUrl}/`, { waitUntil: "load", timeout: 45000 });
        await page.evaluate(() => window.__startFrameCapture());
        await page.waitForTimeout(2500);
        await page.evaluate(() => window.__stopFrameCapture());
      });
      const vitals = await page.evaluate(() => ({
        lcpMs: Math.round(window.__perf.lcp * 100) / 100,
        fcpMs: Math.round(window.__perf.fcp * 100) / 100,
        cls: Math.round(window.__perf.cls * 10000) / 10000,
        frames: window.__perf.frames,
      }));
      return {
        ...getJsTransfer(),
        lcpMs: vitals.lcpMs,
        fcpMs: vitals.fcpMs,
        cls: vitals.cls,
        frames: summarizeFrames(vitals.frames),
        trace,
        ...(cpuProfile ? { topFunctions } : {}),
      };
    }

    if (journey === "home-scroll") {
      await page.goto(`${baseUrl}/`, { waitUntil: "load", timeout: 45000 });
      await page.waitForTimeout(2200);
      const { trace, topFunctions } = await runWithTrace(cdp, cpuProfile, async () => {
        await page.evaluate(() => window.__startFrameCapture());
        const dims = await page.evaluate(() => ({
          scrollHeight: document.documentElement.scrollHeight,
          innerHeight: window.innerHeight,
          innerWidth: window.innerWidth,
        }));
        const total = Math.max(1, dims.scrollHeight - dims.innerHeight);
        const steps = 16;
        for (let i = 1; i <= steps; i++) {
          if (profile.hasTouch) {
            const x = Math.round(dims.innerWidth * 0.5);
            await touchDrag(cdp, x, Math.round(dims.innerHeight * 0.75), x, Math.round(dims.innerHeight * 0.25), 6);
            // Ensure deterministic progression to bottom even under heavy throttle
            const targetY = Math.round((total * i) / steps);
            await page.evaluate((y) => window.scrollTo(0, y), targetY);
          } else {
            const targetY = Math.round((total * i) / steps);
            await page.evaluate((y) => window.scrollTo(0, y), targetY);
          }
          await page.waitForTimeout(160);
        }
        await page.waitForTimeout(400);
        await page.evaluate(() => window.__stopFrameCapture());
      });
      const frames = await page.evaluate(() => window.__perf.frames);
      const { metrics } = await cdp.send("Performance.getMetrics");
      const heapBytes = metrics.find((m) => m.name === "JSHeapUsedSize")?.value ?? 0;
      return {
        frames: summarizeFrames(frames),
        jsHeapMB: round2(heapBytes / (1024 * 1024)),
        trace,
        ...(cpuProfile ? { topFunctions } : {}),
      };
    }

    if (journey === "home-idle") {
      await page.goto(`${baseUrl}/`, { waitUntil: "load", timeout: 45000 });
      // Wait for hero intro (250ms + 1500ms + ~2s wave) to settle completely.
      await page.waitForTimeout(4500);

      const measureIdleAt = async (fraction) => {
        const y = await page.evaluate((f) => {
          const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          const target = Math.round(max * f);
          window.scrollTo(0, target);
          return target;
        }, fraction);
        // Wait for one-shot reveal/fold animations triggered by scrolling into view to finish
        await page.waitForTimeout(3000);
        const { trace, topFunctions } = await runWithTrace(cdp, cpuProfile, async () => {
          await page.waitForTimeout(5000);
        });
        return {
          scrollY: y,
          mainThreadMsPerSec: round2(trace.totalMainThreadMs / 5),
          scriptMsPerSec: round2(trace.scriptMs / 5),
          styleLayoutPaintMsPerSec: round2((trace.styleMs + trace.layoutMs + trace.paintMs) / 5),
          rafCount: trace.rafCount,
          timerCount: trace.timerCount,
          trace,
          ...(cpuProfile ? { topFunctions } : {}),
        };
      };

      const top = await measureIdleAt(0);
      const middle = await measureIdleAt(0.5);
      const end = await measureIdleAt(1);
      return {
        top,
        middle,
        end,
        avgMainThreadMsPerSec: round2((top.mainThreadMsPerSec + middle.mainThreadMsPerSec + end.mainThreadMsPerSec) / 3),
        maxMainThreadMsPerSec: round2(Math.max(top.mainThreadMsPerSec, middle.mainThreadMsPerSec, end.mainThreadMsPerSec)),
        totalRafsDuringIdle: top.rafCount + middle.rafCount + end.rafCount,
      };
    }

    if (journey === "home-hero") {
      await page.goto(`${baseUrl}/`, { waitUntil: "load", timeout: 45000 });
      await page.waitForTimeout(3500);
      const delays = [];
      const { trace, topFunctions } = await runWithTrace(cdp, cpuProfile, async () => {
        await page.evaluate(() => window.__startFrameCapture());
        const heroBtn = page.locator("button.d-pleats").first();
        await heroBtn.waitFor({ timeout: 10000 });
        delays.push(await measureActionDelay(page, () => heroBtn.click({ position: { x: 120, y: 120 } })));
        await page.waitForTimeout(1600);
        delays.push(await measureActionDelay(page, () => heroBtn.click({ position: { x: 200, y: 160 } })));
        await page.waitForTimeout(1600);
        await page.evaluate(() => window.__stopFrameCapture());
      });
      const frames = await page.evaluate(() => window.__perf.frames);
      return {
        interactionDelayMs: round2(Math.max(...delays)),
        delaysMs: delays,
        frames: summarizeFrames(frames),
        trace,
        ...(cpuProfile ? { topFunctions } : {}),
      };
    }

    if (journey === "home-demos") {
      await page.goto(`${baseUrl}/`, { waitUntil: "load", timeout: 45000 });
      await page.waitForTimeout(1800);
      await page.locator("#components").scrollIntoViewIfNeeded();
      await page.waitForTimeout(600);

      const delays = [];
      const pickDemo = async (groupName, itemName) => {
        // On narrow viewports, open the mobile picker bar first.
        const picker = page.locator("button.d-picker-bar");
        if (await picker.isVisible()) {
          if ((await picker.getAttribute("aria-expanded")) !== "true") {
            delays.push(await measureActionDelay(page, () => picker.click()));
            await page.waitForTimeout(450);
          }
        }
        const groupBtn = page.locator(".d-group-toggle", { hasText: groupName }).first();
        if ((await groupBtn.getAttribute("aria-expanded")) !== "true") {
          delays.push(await measureActionDelay(page, () => groupBtn.click()));
          await page.waitForTimeout(450);
        }
        const tab = page.getByRole("tab", { name: itemName, exact: true }).first();
        delays.push(await measureActionDelay(page, () => tab.click()));
        await page.waitForTimeout(900);
      };

      const { trace, topFunctions } = await runWithTrace(cdp, cpuProfile, async () => {
        await page.evaluate(() => window.__startFrameCapture());

        // 1. Dialog (3 hinged panels modal)
        await pickDemo("Surfaces", "Dialog");
        const orderBtn = page.locator("#stage button", { hasText: "Order samples" }).first();
        await orderBtn.waitFor({ timeout: 10000 });
        delays.push(await measureActionDelay(page, () => orderBtn.click()));
        await page.waitForTimeout(750);
        const closeBtn = page.getByRole("button", { name: "Not now", exact: true }).first();
        delays.push(await measureActionDelay(page, () => closeBtn.click()));
        await page.waitForTimeout(750);

        // 2. Date Picker (FoldPopover + full FoldCalendar)
        await pickDemo("Forms", "Date Picker");
        const dpBtn = page.locator('#stage button[aria-haspopup="dialog"]').first();
        await dpBtn.waitFor({ timeout: 10000 });
        delays.push(await measureActionDelay(page, () => dpBtn.click()));
        await page.waitForTimeout(700);
        delays.push(await measureActionDelay(page, () => page.keyboard.press("Escape")));
        await page.waitForTimeout(600);

        // 3. Drawer (4-pleat FoldDrawer)
        await pickDemo("Surfaces", "Drawer");
        const drawerBtn = page.locator("#stage button", { hasText: "Delivery, four days" }).first();
        await drawerBtn.waitFor({ timeout: 10000 });
        delays.push(await measureActionDelay(page, () => drawerBtn.click()));
        await page.waitForTimeout(700);
        delays.push(await measureActionDelay(page, () => drawerBtn.click()));
        await page.waitForTimeout(700);

        await page.evaluate(() => window.__stopFrameCapture());
      });
      const frames = await page.evaluate(() => window.__perf.frames);
      return {
        interactionDelayMs: round2(Math.max(...delays)),
        medianInteractionMs: round2([...delays].sort((a, b) => a - b)[Math.floor(delays.length / 2)]),
        frames: summarizeFrames(frames),
        trace,
        ...(cpuProfile ? { topFunctions } : {}),
      };
    }

    if (journey === "playground") {
      // Cold load phase
      const loadRun = await runWithTrace(cdp, cpuProfile, async () => {
        await page.goto(`${baseUrl}/playground`, { waitUntil: "load", timeout: 60000 });
        await page.locator(".c-grab").first().waitFor({ timeout: 30000 });
        await page.waitForTimeout(2500);
      });
      const vitals = await page.evaluate(() => ({
        lcpMs: Math.round(window.__perf.lcp * 100) / 100,
        cls: Math.round(window.__perf.cls * 10000) / 10000,
      }));
      const transfer = getJsTransfer();

      // Interaction phase: drag fold, change shape, switch palette
      const delays = [];
      const interactRun = await runWithTrace(cdp, cpuProfile, async () => {
        await page.evaluate(() => window.__startFrameCapture());

        // 1. Drag the shape fold
        const shapeGrab = page.locator(".c-grab").nth(1);
        const box = await shapeGrab.boundingBox();
        if (box) {
          const cx = box.x + box.width / 2;
          const cy = box.y + box.height / 2;
          delays.push(
            await measureActionDelay(page, async () => {
              if (profile.hasTouch) {
                await touchDrag(cdp, cx, cy, cx + 45, cy + 25, 8);
              } else {
                await page.mouse.move(cx, cy);
                await page.mouse.down();
                await page.mouse.move(cx + 45, cy + 25, { steps: 8 });
                await page.mouse.up();
              }
            }),
          );
          await page.waitForTimeout(450);
        }

        // 2. Select shape fold and change shape to Ring
        delays.push(
          await measureActionDelay(page, async () => {
            if (profile.hasTouch) await shapeGrab.tap();
            else await shapeGrab.click();
          }),
        );
        await page.waitForTimeout(500);

        const settings = page.getByRole("complementary", { name: "Settings" });
        const ringBtn = settings.getByRole("list", { name: "Shapes" }).getByRole("button", { name: "Ring", exact: true });
        if (await ringBtn.isVisible().catch(() => false)) {
          delays.push(await measureActionDelay(page, () => ringBtn.click()));
          await page.waitForTimeout(1800);
        }

        // 3. Switch palette (deselect piece to reach Canvas settings -> Colours)
        if (profile.hasTouch) {
          // Close settings sheet on phone, tap empty canvas, open Settings
          const settingsToggle = page.getByRole("button", { name: "Settings" }).first();
          if (await settingsToggle.isVisible().catch(() => false)) {
            await settingsToggle.tap();
            await page.waitForTimeout(300);
          }
          await touchDrag(cdp, 20, 700, 20, 700, 1);
          await page.waitForTimeout(250);
          if (await settingsToggle.isVisible().catch(() => false)) {
            await settingsToggle.tap();
            await page.waitForTimeout(400);
          }
        } else {
          await page.locator(".c-stage").click({ position: { x: 8, y: 400 } });
          await page.waitForTimeout(300);
        }
        const paletteTrigger = page.locator('button[aria-label^="Colours:"]').first();
        if (await paletteTrigger.isVisible().catch(() => false)) {
          delays.push(await measureActionDelay(page, () => paletteTrigger.click()));
          await page.waitForTimeout(400);
          const item = page.locator('[role="menu"][aria-label="Colour palettes"] [role="menuitemradio"][aria-checked="false"]').first();
          if (await item.isVisible().catch(() => false)) {
            delays.push(await measureActionDelay(page, () => item.click()));
            await page.waitForTimeout(500);
          }
        }

        await page.evaluate(() => window.__stopFrameCapture());
      });

      const frames = await page.evaluate(() => window.__perf.frames);
      return {
        ...transfer,
        lcpMs: vitals.lcpMs,
        cls: vitals.cls,
        loadTrace: loadRun.trace,
        interactionDelayMs: delays.length ? round2(Math.max(...delays)) : 0,
        frames: summarizeFrames(frames),
        trace: interactRun.trace,
        ...(cpuProfile ? { loadTopFunctions: loadRun.topFunctions, interactTopFunctions: interactRun.topFunctions } : {}),
      };
    }

    if (journey === "origami-engine") {
      const { trace, topFunctions } = await runWithTrace(cdp, cpuProfile, async () => {
        await page.goto(`${baseUrl}/origami-engine`, { waitUntil: "load", timeout: 45000 });
        await page.locator("canvas").first().waitFor({ timeout: 15000 });
        await page.evaluate(() => window.__startFrameCapture());
        await page.getByRole("button", { name: "Play", exact: true }).click();
        await page.waitForTimeout(1800);
        await page.evaluate(() => window.__stopFrameCapture());
      });
      const vitals = await page.evaluate(() => ({
        lcpMs: Math.round(window.__perf.lcp * 100) / 100,
        cls: Math.round(window.__perf.cls * 10000) / 10000,
        frames: window.__perf.frames,
      }));
      return {
        ...getJsTransfer(),
        lcpMs: vitals.lcpMs,
        cls: vitals.cls,
        frames: summarizeFrames(vitals.frames),
        trace,
        ...(cpuProfile ? { topFunctions } : {}),
      };
    }

    if (journey === "origami-lab") {
      const { trace, topFunctions } = await runWithTrace(cdp, cpuProfile, async () => {
        await page.goto(`${baseUrl}/origami-lab`, { waitUntil: "load", timeout: 45000 });
        await page.evaluate(() => window.__startFrameCapture());
        await page.waitForTimeout(2400);
        await page.evaluate(() => window.__stopFrameCapture());
      });
      const vitals = await page.evaluate(() => ({
        lcpMs: Math.round(window.__perf.lcp * 100) / 100,
        cls: Math.round(window.__perf.cls * 10000) / 10000,
        frames: window.__perf.frames,
      }));
      return {
        ...getJsTransfer(),
        lcpMs: vitals.lcpMs,
        cls: vitals.cls,
        frames: summarizeFrames(vitals.frames),
        trace,
        ...(cpuProfile ? { topFunctions } : {}),
      };
    }

    throw new Error(`Unknown journey: ${journey}`);
  } finally {
    await context.close();
  }
}

function stats(values) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  const median = nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
  return {
    median: round2(median),
    min: round2(nums[0]),
    max: round2(nums[nums.length - 1]),
    spread: round2(nums[nums.length - 1] - nums[0]),
    samples: nums.map(round2),
  };
}

function aggregateRuns(runs) {
  const flatKeys = new Set();
  const flatten = (obj, prefix = "", out = {}) => {
    for (const [k, v] of Object.entries(obj)) {
      if (k === "topFunctions" || k === "loadTopFunctions" || k === "interactTopFunctions" || k === "delaysMs") continue;
      const key = prefix ? `${prefix}.${k}` : k;
      if (typeof v === "number") out[key] = v;
      else if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    }
    return out;
  };
  const flattened = runs.map((r) => {
    const f = flatten(r);
    for (const k of Object.keys(f)) flatKeys.add(k);
    return f;
  });
  const summary = {};
  for (const k of flatKeys) {
    summary[k] = stats(flattened.map((f) => f[k]));
  }
  return summary;
}

async function captureScreenshots(browser, baseUrl, dir) {
  await mkdir(dir, { recursive: true });
  const widths = [
    { name: "360", width: 360, height: 800, dpr: 2, touch: true },
    { name: "390", width: 390, height: 844, dpr: 3, touch: true },
    { name: "1280", width: 1280, height: 800, dpr: 1, touch: false },
  ];

  const shot = async (page, name) => {
    const p = path.join(dir, `${name}.png`);
    await page.screenshot({ path: p, animations: "allow" });
    return p;
  };

  for (const vp of widths) {
    // 1. Front page (light and dark colorScheme; `/` is light-printed per DESIGN PRINCIPLES)
    for (const scheme of ["light", "dark"]) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.dpr,
        hasTouch: vp.touch,
        isMobile: vp.touch,
        colorScheme: scheme,
      });
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/`, { waitUntil: "load", timeout: 45000 });
      await page.waitForTimeout(3500);
      await shot(page, `home-${vp.name}-${scheme}-rest`);

      if (scheme === "light") {
        // Scroll to #components at rest
        await page.locator("#components").scrollIntoViewIfNeeded();
        await page.waitForTimeout(1000);
        await shot(page, `home-components-${vp.name}-light-rest`);

        // Scroll to StyleScreen (fixed open)
        await page.locator(".s-screen").scrollIntoViewIfNeeded();
        await page.waitForTimeout(2000);
        await shot(page, `home-style-${vp.name}-light-rest`);

        // Scroll to ScrollFold at fixed 50% track progress
        await page.evaluate(() => {
          const track = document.querySelector("[data-scroll-track]");
          if (track) {
            const r = track.getBoundingClientRect();
            const top = r.top + window.scrollY;
            window.scrollTo(0, top + (r.height - window.innerHeight) * 0.5);
          }
        });
        await page.waitForTimeout(1800);
        await shot(page, `home-scrollfold-${vp.name}-light-50pct`);
      }
      await ctx.close();
    }

    // 2. Playground light (default 221) and dark (prefers-color-scheme: dark + 211 Tidal pool)
    for (const [modeName, themeId, scheme] of [
      ["light", "221", "light"],
      ["dark", "211", "dark"],
    ]) {
      const pctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.dpr,
        hasTouch: vp.touch,
        isMobile: vp.touch,
        colorScheme: scheme,
      });
      await pctx.addInitScript((id) => {
        localStorage.setItem("fold-ui:theme", id);
      }, themeId);
      const ppage = await pctx.newPage();
      await ppage.goto(`${baseUrl}/playground`, { waitUntil: "load", timeout: 60000 });
      await ppage.locator(".c-grab").first().waitFor({ timeout: 30000 });
      await ppage.waitForTimeout(3500);
      await shot(ppage, `playground-${vp.name}-${modeName}-rest`);
      await pctx.close();
    }

    // 3. Origami Engine at fixed 50% fold progress (light & dark)
    for (const scheme of ["light", "dark"]) {
      const ectx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.dpr,
        hasTouch: vp.touch,
        isMobile: vp.touch,
        colorScheme: scheme,
      });
      const epage = await ectx.newPage();
      await epage.goto(`${baseUrl}/origami-engine`, { waitUntil: "load", timeout: 45000 });
      await epage.locator("canvas").first().waitFor({ timeout: 15000 });
      await epage.waitForTimeout(400);
      const slider = epage.getByLabel("Progress", { exact: true });
      await slider.evaluate((el) => {
        el.value = "0.5";
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await epage.waitForTimeout(300);
      await shot(epage, `engine-${vp.name}-${scheme}-50pct`);
      await ectx.close();
    }
  }
  console.log(`Screenshots written to ${dir}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let server = null;
  let browser = null;

  try {
    let baseUrl = opts.url;
    if (!baseUrl && !opts.urlA) {
      server = await startServer();
      baseUrl = server.baseUrl;
    }

    browser = await chromium.launch({ headless: true });

    if (opts.screenshots) {
      await captureScreenshots(browser, baseUrl, opts.screenshots);
      return;
    }

    const outDir = opts.out || path.join(os.tmpdir(), `fold-ui-perf-${Date.now()}`);
    await mkdir(outDir, { recursive: true });

    const targets = opts.urlA && opts.urlB
      ? [
          { label: opts.labelA, url: opts.urlA },
          { label: opts.labelB, url: opts.urlB },
        ]
      : [{ label: "single", url: baseUrl }];

    const results = {};
    for (const t of targets) {
      results[t.label] = {};
      for (const p of opts.profiles) {
        results[t.label][p] = {};
        for (const j of opts.journeys) {
          results[t.label][p][j] = [];
        }
      }
    }

    const meta = {
      startedAt: new Date().toISOString(),
      loadAvgStart: os.loadavg(),
      cpus: os.cpus().length,
      runs: opts.runs,
      profiles: opts.profiles,
      journeys: opts.journeys,
      targets,
    };

    // Interleave targets on every run index so shared-host load affects both equally.
    for (let r = 0; r < opts.runs; r++) {
      for (const pName of opts.profiles) {
        const profile = PROFILES[pName];
        if (!profile) throw new Error(`Unknown profile: ${pName}`);
        for (const j of opts.journeys) {
          for (const t of targets) {
            const wantCpu = opts.cpuProfile && r === 0;
            const load = os.loadavg()[0].toFixed(2);
            process.stdout.write(`[run ${r + 1}/${opts.runs}] [${t.label}] ${pName} / ${j} (load1m=${load}) ... `);
            const t0 = Date.now();
            const sample = await runJourney(browser, t.url, profile, j, { cpuProfile: wantCpu });
            const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
            results[t.label][pName][j].push(sample);
            process.stdout.write(`done (${elapsed}s)\n`);
          }
        }
      }
    }

    meta.finishedAt = new Date().toISOString();
    meta.loadAvgEnd = os.loadavg();

    const summary = {};
    for (const t of targets) {
      summary[t.label] = {};
      for (const p of opts.profiles) {
        summary[t.label][p] = {};
        for (const j of opts.journeys) {
          summary[t.label][p][j] = aggregateRuns(results[t.label][p][j]);
        }
      }
    }

    const payload = { meta, summary, raw: results };
    await writeFile(path.join(outDir, "perf.json"), JSON.stringify(payload, null, 2));
    console.log(`\nWrote ${path.join(outDir, "perf.json")}`);
  } finally {
    if (browser) await browser.close();
    if (server) server.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
