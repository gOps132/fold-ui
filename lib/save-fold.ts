/** Saving what the playground's canvas shows: a still picture, or a video of the whole fold. */

/** Kinds of video, most widely playable first. */
const VIDEO = ["video/mp4;codecs=avc1.4D0033", "video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"];
/** Pixels along the longer side of a saved picture, unless the canvas already has more. */
const PICTURE = 2048;
/** How often a recording looks whether frames still come, and how many looks without one make it wait. */
const LOOK = 100;
const LOOKS = 3;

/** The first kind of video this browser can record, if any. */
export function videoType(can = globalThis.MediaRecorder?.isTypeSupported?.bind(MediaRecorder)) {
  return can && VIDEO.find((type) => can(type));
}

/** `width` and `height` enlarged until the longer one is `PICTURE`; never made smaller. */
export function pictureSize(width: number, height: number): [number, number] {
  const scale = Math.max(1, PICTURE / Math.max(width, height, 1));
  return [Math.round(width * scale), Math.round(height * scale)];
}

/** A PNG of the canvas with nothing behind the paper. `draw` draws the present moment again. */
export async function savePicture(canvas: HTMLCanvasElement, draw: () => void): Promise<Blob> {
  const { width, height } = canvas;
  const [w, h] = pictureSize(width, height);
  try {
    Object.assign(canvas, { width: w, height: h });
    draw();
    // The browser copies the pixels before this returns, so the canvas can go back at once.
    const made = new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    Object.assign(canvas, { width, height });
    draw();
    const blob = await made;
    if (!blob) throw new Error("The browser made no picture.");
    return blob;
  } finally {
    if (canvas.width !== width || canvas.height !== height) {
      Object.assign(canvas, { width, height });
      draw();
    }
  }
}

/** What saving needs of the engine that is drawing. */
export type Player = {
  readonly progress: number;
  readonly animating: boolean;
  seek(progress: number): unknown;
  setProgress(progress: number): unknown;
  play(): unknown;
  pause(): unknown;
};

/** What a recording asks of the thing it films. */
export type Scene = {
  /** Called before each frame with the milliseconds filmed so far: is there more to come? */
  moving(filmed: number): boolean;
  /** The page is hidden or gets no frames. `moving` is next called once it does again. */
  rest(): void;
};

/**
 * One whole fold, begun after the flat sheet has been shown for `leadIn` milliseconds. `player` is
 * asked each time, as a new setting makes a new engine: that one carries on with the fold.
 */
export function wholeFold(player: () => Player | null, leadIn = 500): Scene {
  let playing: Player | null = null;
  player()?.seek(0);
  return {
    moving(filmed) {
      if (filmed < leadIn) return true;
      const now = player();
      if (now && now !== playing) now.play();
      playing = now;
      return Boolean(now?.animating);
    },
    rest() {
      // A spring left running would jump to its end on the first frame back.
      player()?.pause();
      playing = null;
    },
  };
}

export type Recording = {
  /** The finished video. */
  video: Promise<Blob>;
  /** Ends the video here. */
  stop(): void;
};

/**
 * Records the canvas on a plain `ground` until `scene` has not moved for `hold` milliseconds.
 * While the page is hidden, or the browser gives it no frames for another reason, both wait.
 */
export function record(
  canvas: HTMLCanvasElement,
  { type, ground, scene, hold = 900 }: { type: string; ground: string; scene: Scene; hold?: number },
): Recording {
  const copy = document.createElement("canvas");
  // Video is stored in pairs of pixels.
  copy.width = Math.max(2, canvas.width & ~1);
  copy.height = Math.max(2, canvas.height & ~1);
  const ctx = copy.getContext("2d")!;
  const paint = () => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, copy.width, copy.height);
    if (canvas.width > 0 && canvas.height > 0) ctx.drawImage(canvas, 0, 0, copy.width, copy.height);
  };
  paint();

  const stream = copy.captureStream(60);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10_000_000 });
  const parts: Blob[] = [];
  let frame = 0;
  let filmed = 0;
  let last: number | undefined;
  let still: number | undefined;
  const stop = () => {
    cancelAnimationFrame(frame);
    clearInterval(watch);
    if (recorder.state !== "inactive") recorder.stop();
  };
  /** Holds the video and the fold. The next frame lets both go on. */
  const wait = () => {
    if (recorder.state !== "recording") return;
    last = still = undefined;
    recorder.pause();
    scene.rest();
  };
  const hidden = () => document.hidden && wait();
  // A browser can stop giving frames without calling the page hidden. Looks are counted, not
  // milliseconds: a page busy drawing gets no looks either, and that is not a reason to wait.
  let looks = 0;
  const watch = setInterval(() => ++looks >= LOOKS && wait(), LOOK);
  const next = (now: number) => {
    if (recorder.state === "inactive") return;
    frame = requestAnimationFrame(next);
    looks = 0;
    if (document.hidden) return;
    if (recorder.state === "paused") recorder.resume();
    paint();
    filmed += now - (last ?? now);
    last = now;
    if (scene.moving(filmed)) still = undefined;
    else still ??= now;
    if (still !== undefined && now - still >= hold) stop();
  };
  const video = new Promise<Blob>((done, fail) => {
    recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
    recorder.onerror = () => fail(new Error("The browser stopped recording."));
    recorder.onstop = () =>
      parts.length ? done(new Blob(parts, { type: type.split(";")[0] })) : fail(new Error("Nothing was recorded."));
  }).finally(() => {
    cancelAnimationFrame(frame);
    clearInterval(watch);
    document.removeEventListener("visibilitychange", hidden);
    stream.getTracks().forEach((track) => track.stop());
  });
  document.addEventListener("visibilitychange", hidden);
  recorder.start();
  frame = requestAnimationFrame(next);
  return { video, stop };
}

/** Hands a file to the visitor. */
export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  const revoke = setTimeout(() => URL.revokeObjectURL(link.href), 60_000) as unknown as { unref?: () => void };
  revoke.unref?.();
}
