import test from "node:test";
import assert from "node:assert/strict";
import { pictureSize, savePicture, videoType } from "../lib/save-fold.ts";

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
