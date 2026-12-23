import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { answer, answersOf, ask } from "../registry/fold-ui/lib/fold-ui/origami/answers.ts";
import { compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { registerStandardShape, standardTarget, svgTarget, textTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { createOrigami } from "../registry/fold-ui/lib/fold-ui/origami/sdk.ts";
import { help, solve, solveShared } from "../registry/fold-ui/lib/fold-ui/origami/solver-worker.ts";
import { fakeCanvas, fakeClock } from "./fixtures/page.mjs";

globalThis.devicePixelRatio ??= 1;

/** Every test folds shapes of its own, as answers stay known. */
let made = 0;
const shape = () => `<svg viewBox="0 0 100 100"><path d="M${10 + ++made / 7} 10H90V${60 + made / 3}L40 90Z"/></svg>`;
const work = (svg = shape()) => [[standardTarget("square"), svgTarget(svg)], { surface: "table" }];

/** A thread that answers when told to, and gets and gives copies as a real one does. */
class FakeWorker {
  static all = [];
  static broken = false;
  posted = [];
  listeners = {};
  ended = false;
  constructor() {
    FakeWorker.all.push(this);
    if (FakeWorker.broken) setTimeout(() => this.listeners.error({ preventDefault() {} }));
  }
  addEventListener(type, fn) {
    this.listeners[type] = fn;
  }
  postMessage(request, transfer) {
    this.posted.push(structuredClone(request, { transfer }));
  }
  terminate() {
    this.ended = true;
  }
  answer(data = solve(this.posted.at(-1))) {
    this.listeners.message({ data: structuredClone(data) });
  }
}

/** A solver of its own for each test, as it keeps one thread. */
let copies = 0;
async function withThreads() {
  FakeWorker.all = [];
  FakeWorker.broken = false;
  globalThis.Worker = FakeWorker;
  return import(`../registry/fold-ui/lib/fold-ui/origami/solver.ts?copy=${++copies}`);
}
afterEach(() => delete globalThis.Worker);

test("answers worked out elsewhere give the same paper", () => {
  const job = work();
  const own = compileChain(...job);
  let again;
  const answers = answersOf(() => (again = compileChain(...job)));
  assert.ok(answers.length > 0);
  assert.deepEqual(JSON.parse(JSON.stringify(again.report)), JSON.parse(JSON.stringify(own.report)));
  assert.equal(ask(() => compileChain(...work())), undefined, "a shape never seen is not worked out");
  assert.deepEqual(ask(() => compileChain(...job)).report, own.report);
});

test("a drawing that folds best directly is known too", () => {
  // A square beside a dot: the plain folds beat the band here.
  const svg = `<svg viewBox="0 0 100 100"><rect x="5" y="30" width="30" height="30"/><circle cx="70" cy="60" r="20"/></svg>`;
  const job = work(svg);
  let own;
  const answers = structuredClone(answersOf(() => (own = compileChain(...job))));
  const direct = answers.find(([key]) => key.startsWith('["direct"'));
  assert.ok(direct?.[1]?.sheet, "the direct fold won, and is kept whole");
  const kept = structuredClone(direct[1]);
  const drawn = (chain) => JSON.stringify([chain.report, [0, 0.3, 0.7, 1].map((t) => chain.evaluate(t))]);
  const first = drawn(own);
  for (let i = 0; i < 2; i++) assert.equal(drawn(ask(() => compileChain(...job))), first);
  assert.deepEqual(structuredClone(answersOf(() => compileChain(...job)).find(([key]) => key === direct[0])[1]), kept, "drawing leaves the answer as it was");
});

test("without background threads the chain is there at once", async () => {
  const { chainNow } = await withThreads();
  delete globalThis.Worker;
  assert.ok(chainNow(...work()));
});

test("jobs run one at a time, the same job once, and known shapes need no thread", async () => {
  const { chainLater, chainNow } = await withThreads();
  const [one, two] = [work(), work()];
  const got = [];
  assert.equal(chainNow(...one), undefined);
  chainLater(...one, (chain) => got.push(["one", chain.maxProgress]));
  chainLater(...one, () => got.push(["same"]));
  chainLater(...two, () => got.push(["two"]));
  await wait(5);
  const [thread] = FakeWorker.all;
  assert.equal(thread.posted.length, 1);
  thread.answer();
  await wait(20);
  assert.deepEqual(got, [["one", 1], ["same"]]);
  assert.equal(thread.posted.length, 2);
  thread.answer();
  await wait(20);
  assert.equal(got.length, 3);
  assert.equal(FakeWorker.all.length, 1);
  assert.ok(chainNow(...one));
});

test("a job nobody waits for is given up, but not one asked for again at once", async () => {
  const { chainLater } = await withThreads();
  const [one, two] = [work(), work()];
  let got = 0;
  const off = chainLater(...one, () => got++);
  await wait(5);
  off();
  const offAgain = chainLater(...one, () => got++);
  await wait(5);
  assert.equal(FakeWorker.all[0].ended, false);
  chainLater(...two, () => (got += 10));
  offAgain();
  await wait(5);
  assert.equal(FakeWorker.all[0].ended, true);
  FakeWorker.all[1].answer();
  await wait(20);
  assert.equal(got, 10);
});

test("where threads are not allowed, or fail at a shape, the page does the work", async () => {
  const { chainLater } = await withThreads();
  FakeWorker.broken = true;
  let got = 0;
  chainLater(...work(), () => got++);
  await wait(50);
  assert.equal(got, 1);
  const other = await withThreads();
  other.chainLater(...work(), () => got++);
  await wait(5);
  FakeWorker.all[0].answer([]);
  await wait(50);
  assert.equal(got, 2);
});

test("text is drawn by the page, and start sheets it added are sent along", async () => {
  const { chainLater } = await withThreads();
  registerStandardShape({ id: "kite", label: "Kite", polygon: [[0, -1], [0.7, 0], [0, 1.4], [-0.7, 0]] });
  const drawText = (text) => ({
    layers: [{ rings: [[[0, 0], [60 + text.length, 0], [70, 80], [0, 80]]] }],
    width: 70,
    coloured: false,
  });
  let got;
  chainLater([standardTarget("kite"), textTarget("sent along", undefined, { font: { family: "Test" } })], { drawText, startShape: "kite" }, (chain) => (got = chain));
  await wait(5);
  const [request] = FakeWorker.all[0].posted;
  assert.equal(request.drawings.length, 1);
  assert.ok(request.sheets.some((sheet) => sheet.id === "kite"));
  const answers = solve(request);
  assert.ok(answers.length > 0);
  FakeWorker.all[0].answer(answers);
  await wait(50);
  assert.equal(got.maxProgress, 1);
});

test("a fold shared by helpers is the same fold", async () => {
  const request = () => ({ targets: work(`<svg viewBox="0 0 100 100"><path d="M10 10H90V40H55V90H40V40H10Z"/><circle cx="80" cy="75" r="${12 + ++made / 50}"/></svg>`)[0], options: {}, drawings: [], sheets: [] });
  // Two shapes, so that two sweeps are shared one after the other.
  const [a, b] = [request(), request()];
  const both = { ...a, targets: [...a.targets, b.targets[1]] };
  const channels = [];
  let calls = 0;
  const helpers = async () => {
    calls++;
    if (!channels.length)
      for (let i = 0; i < 3; i++) {
        channels.push(new MessageChannel());
        help(channels[i].port1);
      }
    return channels.map(({ port2 }) => port2);
  };
  const shared = await solveShared(both, helpers, 0);
  channels.forEach(({ port1 }) => port1.close());
  assert.equal(calls, 2);
  // Forget them, so they are worked out again.
  for (let i = 0; i < 400; i++) answer(["forget", i], () => i);
  assert.deepEqual(shared, solve(both));
});

test("helpers start only when called for, and end with the job or when they fail", async () => {
  const { chainLater, optimize } = await withThreads();
  optimize({ threads: 3 });
  let got = 0;
  const off = chainLater(...work(), () => got++);
  await wait(5);
  const [lead] = FakeWorker.all;
  assert.equal(lead.posted[0].helpers, true);
  assert.equal(FakeWorker.all.length, 1);
  lead.answer("help");
  assert.equal(FakeWorker.all.length, 3);
  assert.equal(lead.posted[1].ports.length, 2);
  off();
  await wait(5);
  assert.ok(FakeWorker.all.every((each) => each.ended));

  FakeWorker.all = [];
  chainLater(...work(), () => got++);
  await wait(5);
  FakeWorker.all[0].answer("help");
  FakeWorker.all[2].listeners.error({ preventDefault() {} });
  assert.ok(FakeWorker.all.slice(0, 3).every((each) => each.ended));
  const again = FakeWorker.all[3];
  assert.equal(again.posted[0].helpers, false, "one thread does it alone");
  again.answer();
  await wait(20);
  assert.equal(got, 1);
});

test("one thread shares nothing", async () => {
  const { chainLater, optimize } = await withThreads();
  optimize({ threads: 1 });
  chainLater(...work(), () => {});
  await wait(5);
  assert.equal(FakeWorker.all[0].posted[0].helpers, false);
});

/** Paper on a page with threads, whose shapes are not there yet. */
function onPage(options) {
  FakeWorker.all.length = 0;
  globalThis.Worker = FakeWorker;
  const page = fakeCanvas();
  const time = fakeClock();
  const log = [];
  const fold = createOrigami(page.canvas, {
    targets: ["square", shape(), shape()].map((t) => (t === "square" ? standardTarget(t) : t)),
    clock: time.clock,
    reducedMotion: () => false,
    onReport: () => log.push("report"),
    ...options,
  });
  const arrive = async () => {
    await wait(5);
    threadOf().answer();
    await wait(60);
  };
  return { ...page, ...time, fold, log, arrive };
}
// The controller's own solver keeps its thread between tests.
let last;
const threadOf = () => (last = FakeWorker.all.at(-1) ?? last);

test("a flat sheet is shown first, and folds to where it was sent once the shapes are there", async () => {
  const { fold, run, log, calls, arrive } = onPage();
  assert.equal(fold.ready, false);
  assert.equal(fold.report, undefined);
  assert.equal(fold.maxProgress, 2);
  assert.ok(calls.length > 0, "drawn at once");
  fold.play();
  run(100);
  assert.equal(fold.progress, 0, "a flat sheet stays flat");
  await arrive();
  assert.equal(fold.ready, true);
  assert.deepEqual(log, ["report"]);
  run(400);
  assert.equal(fold.progress, 2);
  fold.destroy();
});

test("a tap, toggle, seek or pause while waiting counts", async () => {
  const tapped = onPage();
  tapped.send("pointerdown", {});
  tapped.send("click", {});
  await tapped.arrive();
  tapped.run(400);
  assert.equal(tapped.fold.progress, 1);
  tapped.fold.destroy();

  const turned = onPage();
  turned.fold.toggle();
  turned.fold.toggle();
  await turned.arrive();
  turned.run(400);
  assert.equal(turned.fold.progress, 0);
  turned.fold.destroy();

  const held = onPage();
  held.fold.play();
  held.fold.seek(1.5);
  await held.arrive();
  held.run(400);
  assert.equal(held.fold.progress, 1.5);
  held.fold.destroy();
});

test("a change keeps the paper from before until the new shapes are there", async () => {
  const { fold, run, log, arrive } = onPage();
  await arrive();
  fold.seek(2);
  const before = fold.report;
  fold.update({ targets: [standardTarget("square"), shape()] });
  assert.equal(fold.ready, false);
  assert.equal(fold.report, before);
  assert.equal(fold.maxProgress, 2);
  await arrive();
  assert.equal(fold.ready, true);
  assert.equal(fold.maxProgress, 1);
  assert.equal(fold.progress, 1);
  assert.equal(log.length, 2);
  fold.play();
  fold.toggle();
  run(400);
  assert.equal(fold.progress, 0);
  fold.destroy();
});

/** A pointer on the paper; each event comes 50 ms after the last. */
function pointer(send) {
  let timeStamp = 0;
  return (type, clientX, clientY = 0) =>
    send(type, { pointerId: 1, pointerType: "mouse", button: 0, clientX, clientY, timeStamp: (timeStamp += 50) });
}

test("a drag goes on when the new shapes arrive under it", async () => {
  const { fold, run, send, arrive } = onPage();
  await arrive();
  fold.update({ targets: [standardTarget("square"), shape(), shape()] });
  const at = pointer(send);
  at("pointerdown", 0);
  at("pointermove", 60);
  const before = fold.progress;
  assert.ok(before > 0.1);
  await arrive();
  assert.equal(fold.ready, true);
  assert.equal(fold.progress, before, "the paper stays where it was held");
  at("pointermove", 60);
  assert.ok(Math.abs(fold.progress - before) < 1e-9);
  at("pointermove", 90);
  assert.ok(Math.abs(fold.progress - before * 1.5) < 0.02, `${fold.progress} after ${before}`);
  at("pointerup", 90);
  run(400);
  assert.equal(fold.progress, Math.round(fold.progress), "let go, it comes to rest");
  at("pointerdown", 0);
  at("pointerup", 0);
  run(400);
  assert.ok(fold.progress === 1 || fold.progress === 2, "and takes the next press");
  fold.destroy();
});

test("play goes on when the new shapes arrive", async () => {
  const { fold, run, arrive } = onPage();
  await arrive();
  fold.update({ targets: [standardTarget("square"), shape(), shape()] });
  fold.play();
  run(8);
  const before = fold.progress;
  assert.ok(before > 0 && before < 2);
  await arrive();
  assert.equal(fold.progress, before);
  run(400);
  assert.equal(fold.progress, 2);
  fold.destroy();
});

test("a drag to look around goes on when the new shapes arrive", async () => {
  const views = [];
  const { fold, send, arrive } = onPage({ orbit: true, onViewChange: (view) => views.push(view) });
  await arrive();
  fold.update({ targets: [standardTarget("square"), shape(), shape()] });
  const at = pointer(send);
  at("pointerdown", 0);
  at("pointermove", 20);
  await arrive();
  const { turn } = views.at(-1);
  at("pointermove", 40);
  assert.ok(Math.abs(views.at(-1).turn - 2 * turn) < 1e-6, `${views.at(-1).turn} after ${turn}`);
  fold.destroy();
});

test("a press on the flat sheet counts though the shapes arrive before it ends", async () => {
  const { fold, run, send, arrive } = onPage();
  const at = pointer(send);
  at("pointerdown", 0);
  await arrive();
  at("pointerup", 0);
  send("click", {});
  run(400);
  assert.equal(fold.progress, 1);
  send("click", {});
  run(400);
  assert.equal(fold.progress, 1, "only that once");
  fold.destroy();
});

test("paper taken away while waiting reports nothing", async () => {
  const { fold, log, listening } = onPage();
  await wait(5);
  fold.destroy();
  await wait(5);
  assert.equal(threadOf().ended, true);
  assert.equal(listening(), 0);
  assert.deepEqual(log, []);
});
