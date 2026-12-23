import test from "node:test";
import assert from "node:assert/strict";
import { pictureSize, record, savePicture, videoType, wholeFold } from "../lib/save-fold.ts";

test("a picture is enlarged to 2048 pixels on its longer side and keeps its shape", () => {
  assert.deepEqual(pictureSize(512, 256), [2048, 1024]);
  assert.deepEqual(pictureSize(300, 400), [1536, 2048]);
  assert.deepEqual(pictureSize(3000, 1000), [3000, 1000], "never made smaller");
});

test("a video is mp4 where the browser can record it, and otherwise webm", () => {
  assert.match(videoType(() => true), /^video\/mp4/);
  assert.match(videoType((type) => type.startsWith("video/webm")), /^video\/webm/);
  assert.equal(videoType(() => false), undefined);
  assert.equal(videoType(undefined), undefined, "no recorder at all");
});

/** A canvas that notes the size it had whenever it was drawn or copied. */
function fakeCanvas(blob) {
  const log = [];
  const canvas = {
    width: 400,
    height: 200,
    toBlob: (done) => {
      log.push(`copy ${canvas.width}`);
      queueMicrotask(() => done(blob));
    },
  };
  return { canvas, log, draw: () => log.push(`draw ${canvas.width}`) };
}

test("the preview is back at its own size as soon as the picture is taken", async () => {
  const { canvas, log, draw } = fakeCanvas("png");
  const made = savePicture(canvas, draw);
  assert.deepEqual([canvas.width, canvas.height], [400, 200]);
  assert.equal(await made, "png");
  assert.deepEqual(log, ["draw 2048", "copy 2048", "draw 400"]);
});

test("a picture that fails leaves the preview as it was", async () => {
  const none = fakeCanvas(null);
  await assert.rejects(savePicture(none.canvas, none.draw));
  assert.equal(none.canvas.width, 400);
  const broken = fakeCanvas("png");
  broken.canvas.toBlob = () => {
    throw new Error("too large");
  };
  await assert.rejects(savePicture(broken.canvas, broken.draw), /too large/);
  assert.deepEqual([broken.canvas.width, broken.log.at(-1)], [400, "draw 400"]);
});

/** An engine that only notes what it is told. */
function fakePlayer() {
  const told = [];
  const player = { progress: 0, animating: false, told, seek: (to) => told.push(`seek ${to}`), setProgress() {} };
  player.play = () => (told.push("play"), (player.animating = true));
  player.pause = () => (told.push("pause"), (player.animating = false));
  return player;
}

test("a filmed fold shows the sheet, plays once and ends when the paper rests", () => {
  const player = fakePlayer();
  const scene = wholeFold(() => player, 500);
  assert.equal(scene.moving(499), true);
  assert.deepEqual(player.told, ["seek 0"]);
  assert.equal(scene.moving(500), true);
  assert.equal(scene.moving(600), true);
  player.animating = false;
  assert.equal(scene.moving(700), false);
  assert.deepEqual(player.told, ["seek 0", "play"]);
});

test("a hidden page holds the fold, and it carries on afterwards", () => {
  const player = fakePlayer();
  const scene = wholeFold(() => player, 500);
  scene.rest();
  assert.equal(scene.moving(400), true);
  assert.deepEqual(player.told, ["seek 0", "pause"], "nothing plays before the sheet has been shown");
  scene.moving(500);
  scene.rest();
  assert.equal(player.animating, false);
  assert.equal(scene.moving(510), true);
  assert.deepEqual(player.told.slice(2), ["play", "pause", "play"]);
});

test("a setting changed while filming hands the fold to the new engine", () => {
  let player = fakePlayer();
  const scene = wholeFold(() => player, 0);
  scene.moving(0);
  player = fakePlayer();
  assert.equal(scene.moving(10), true);
  assert.deepEqual(player.told, ["play"]);
});

/** Films with a browser whose frames, looks and visibility the test decides. */
function filming(t) {
  const log = [];
  const page = { hidden: false, frame: null, look: null, tell: null, cleared: false };
  const media = { state: "inactive" };
  const fakes = {
    document: {
      get hidden() {
        return page.hidden;
      },
      createElement: () => ({
        getContext: () => ({ fillRect() {}, drawImage() {} }),
        captureStream: () => ({ getTracks: () => [] }),
      }),
      addEventListener: (_, fn) => (page.tell = fn),
      removeEventListener: () => (page.tell = null),
    },
    MediaRecorder: class {
      constructor() {
        return Object.assign(media, {
          start: () => (media.state = "recording"),
          pause: () => (log.push("pause"), (media.state = "paused")),
          resume: () => (log.push("resume"), (media.state = "recording")),
          stop: () => {
            media.state = "inactive";
            media.ondataavailable({ data: new Blob(["film"]) });
            media.onstop();
          },
        });
      }
    },
    requestAnimationFrame: (fn) => (page.frame = fn),
    cancelAnimationFrame: () => {},
    setInterval: (fn) => (page.look = fn),
    clearInterval: () => (page.cleared = true),
  };
  for (const [name, value] of Object.entries(fakes)) {
    const had = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => (had ? Object.defineProperty(globalThis, name, had) : delete globalThis[name]));
  }
  const seen = [];
  const scene = { more: true, moving: (filmed) => (seen.push(filmed), scene.more), rest: () => log.push("rest") };
  const made = record({ width: 10, height: 10 }, { type: "video/webm", ground: "#fff", scene, hold: 100 });
  return { log, page, seen, scene, made };
}

test("a recording waits when no frames come, though the page is not hidden", async (t) => {
  const { log, page, seen, scene, made } = filming(t);
  page.frame(0);
  page.frame(16);
  for (let i = 0; i < 20; i++) page.look();
  assert.deepEqual(log, ["pause", "rest"], "it waits once");
  page.frame(5000);
  page.frame(5016);
  assert.deepEqual(log, ["pause", "rest", "resume"]);
  assert.deepEqual(seen, [0, 16, 16, 32], "the time away is not filmed");
  scene.more = false;
  page.frame(5032);
  page.frame(5132);
  assert.equal((await made.video).type, "video/webm");
  assert.ok(page.cleared);
});

test("slow frames do not make a recording wait", (t) => {
  const { log, page } = filming(t);
  for (let now = 0; now < 5000; now += 500) {
    page.frame(now);
    page.look();
    page.look();
  }
  assert.deepEqual(log, []);
});

test("a hidden page holds a recording at once, and only the first frame back lets it go on", (t) => {
  const { log, page, seen } = filming(t);
  page.frame(0);
  page.hidden = true;
  page.tell();
  for (let i = 0; i < 5; i++) page.look();
  page.frame(900);
  assert.deepEqual(log, ["pause", "rest"]);
  page.hidden = false;
  page.tell();
  assert.deepEqual(log, ["pause", "rest"]);
  page.frame(2000);
  assert.deepEqual(log, ["pause", "rest", "resume"]);
  assert.deepEqual(seen, [0, 0]);
});
