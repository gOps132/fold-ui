"use client";

import * as React from "react";
import { download, record, savePicture, videoType, type Recording } from "@/lib/save-fold";

/** What saving needs of the engine that is drawing. */
export type Player = {
  readonly progress: number;
  readonly animating: boolean;
  seek(progress: number): unknown;
  setProgress(progress: number): unknown;
  play(): unknown;
};

/** How long the unfolded sheet is shown before a recorded fold begins. */
const LEAD_IN = 500;

const button = "press target min-h-9 border border-rule-strong px-3.5 t-small hover:border-ink";

/** Saves what the preview shows. `player` is asked each time, as a new setting makes a new engine. */
export function Save({
  canvas,
  player,
}: {
  canvas: React.RefObject<HTMLCanvasElement | null>;
  player: () => Player | null;
}) {
  const [said, say] = React.useState("");
  const [recording, setRecording] = React.useState(false);
  const running = React.useRef<Recording | null>(null);
  const left = React.useRef(false);
  React.useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      running.current?.stop();
    };
  }, []);

  const picture = async () => {
    const el = canvas.current;
    if (!el) return;
    try {
      const blob = await savePicture(el, () => {
        const now = player();
        now?.setProgress(now.progress);
      });
      download(blob, "fold.png");
      say("Picture saved.");
    } catch {
      say("This browser could not make the picture.");
    }
  };

  const video = async () => {
    if (running.current) return running.current.stop();
    const el = canvas.current;
    if (!el) return;
    const type = videoType();
    if (!type) return say("This browser cannot record video. Save a picture instead.");
    let started = false;
    let begin: ReturnType<typeof setTimeout> | undefined;
    try {
      player()?.seek(0);
      const made = record(el, {
        type,
        ground: getComputedStyle(el.closest("section") ?? el).backgroundColor,
        moving: () => !started || Boolean(player()?.animating),
      });
      running.current = made;
      setRecording(true);
      say("Recording. Keep this tab in view.");
      begin = setTimeout(() => {
        started = true;
        player()?.play();
      }, LEAD_IN);
      const blob = await made.video;
      if (left.current) return;
      download(blob, type.startsWith("video/mp4") ? "fold.mp4" : "fold.webm");
      say("Video saved.");
    } catch {
      say("This browser could not record the video.");
    } finally {
      clearTimeout(begin);
      running.current = null;
      setRecording(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={picture} disabled={recording} className={`${button} disabled:opacity-50`}>
          Save picture
        </button>
        <button type="button" onClick={video} className={button}>
          {recording ? "Stop and save" : "Save video"}
        </button>
      </div>
      <p role="status" className="t-small min-h-[1.45em] text-ink-2">{said}</p>
    </>
  );
}
