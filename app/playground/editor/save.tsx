"use client";

import * as React from "react";
import { Act } from "./parts";
import { download, record, savePicture, videoType, wholeFold, type Player, type Recording } from "@/lib/save-fold";

/** Saves what the preview shows. `player` is asked each time, as a new setting makes a new engine. */
export function Save({
  active = true,
  canvas,
  ready,
  player,
}: {
  active?: boolean;
  canvas: React.RefObject<HTMLCanvasElement | null> | (() => HTMLCanvasElement | null);
  /** Whether the paper shown is the one asked for. */
  ready: boolean;
  player: () => Player | null;
}) {
  const getCanvas = () => (typeof canvas === "function" ? canvas() : canvas.current);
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
  React.useEffect(() => {
    if (!active && running.current) running.current.stop();
  }, [active]);

  const picture = async () => {
    const el = getCanvas();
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
    const el = getCanvas();
    if (!el) return;
    const type = videoType();
    if (!type) return say("This browser cannot record video. Save a picture instead.");
    try {
      const made = record(el, {
        type,
        ground: getComputedStyle(el.closest(".c-stage") ?? el.closest("section") ?? el).backgroundColor,
        scene: wholeFold(player),
      });
      running.current = made;
      setRecording(true);
      say("Recording. Keep this tab in view.");
      const blob = await made.video;
      if (left.current) return;
      download(blob, type.startsWith("video/mp4") ? "fold.mp4" : "fold.webm");
      say("Video saved.");
    } catch {
      say("This browser could not record the video.");
    } finally {
      running.current = null;
      setRecording(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Act data-line="" onClick={picture} disabled={recording || !ready}>
          Save picture
        </Act>
        <Act data-line="" onClick={video} disabled={!ready && !recording}>
          {recording ? "Stop and save" : "Save video"}
        </Act>
      </div>
      <p role="status" className="t-small min-h-[1.45em] text-ink-2">{said}</p>
    </>
  );
}
