"use client";

import * as React from "react";
import { Act } from "./parts";
import { download, record, savePicture, videoType, wholeFold, type Player, type Recording } from "@/lib/save-fold";

export type PieceRecorder = {
  recording: boolean;
  said: string;
  toggle: (canvas: HTMLCanvasElement | null, player: () => Player | null) => void;
};

type Running = { rec: Recording; discarded: boolean };
type Status = { recording: boolean; said: string };

/**
 * Owns video recordings per piece so deselecting, switching pieces or closing Settings never drops one.
 * Call `discard` when a piece is removed so its recorder stops cleanly without throwing.
 */
export function useRecorders(active = true) {
  const [status, setStatus] = React.useState<Record<string, Status>>({});
  const running = React.useRef(new Map<string, Running>());
  const mounted = React.useRef(true);

  const set = React.useCallback((id: string, next: Status) => {
    if (!mounted.current) return;
    setStatus((prev) => ({ ...prev, [id]: next }));
  }, []);

  const stopOne = React.useCallback((entry: Running) => {
    try {
      entry.rec.stop();
    } catch {
      // Already stopped or canvas torn down.
    }
  }, []);

  const discard = React.useCallback(
    (id: string) => {
      const entry = running.current.get(id);
      if (entry) {
        entry.discarded = true;
        running.current.delete(id);
        stopOne(entry);
      }
      if (!mounted.current) return;
      setStatus((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    [stopOne],
  );

  const discardAll = React.useCallback(() => {
    for (const entry of running.current.values()) {
      entry.discarded = true;
      stopOne(entry);
    }
    running.current.clear();
    if (mounted.current) setStatus({});
  }, [stopOne]);

  React.useEffect(() => {
    mounted.current = true;
    const activeRuns = running.current;
    return () => {
      mounted.current = false;
      for (const entry of activeRuns.values()) stopOne(entry);
      activeRuns.clear();
    };
  }, [stopOne]);

  React.useEffect(() => {
    if (active) return;
    for (const entry of running.current.values()) stopOne(entry);
  }, [active, stopOne]);

  const toggle = React.useCallback(
    (id: string, el: HTMLCanvasElement | null, player: () => Player | null) => {
      const existing = running.current.get(id);
      if (existing) {
        stopOne(existing);
        return;
      }
      if (!el) return;
      const type = videoType();
      if (!type) {
        set(id, { recording: false, said: "This browser cannot record video. Save a picture instead." });
        return;
      }
      let made: Recording;
      try {
        made = record(el, {
          type,
          ground: getComputedStyle(el.closest(".c-stage") ?? el).backgroundColor,
          scene: wholeFold(player),
        });
      } catch {
        set(id, { recording: false, said: "This browser could not record the video." });
        return;
      }
      const entry: Running = { rec: made, discarded: false };
      running.current.set(id, entry);
      set(id, { recording: true, said: "Recording. Keep this tab in view." });
      made.video
        .then(
          (blob) => {
            if (entry.discarded) return;
            download(blob, type.startsWith("video/mp4") ? "fold.mp4" : "fold.webm");
            set(id, { recording: false, said: "Video saved." });
          },
          () => {
            if (entry.discarded) return;
            set(id, { recording: false, said: "This browser could not record the video." });
          },
        )
        .finally(() => {
          if (running.current.get(id) === entry) running.current.delete(id);
        });
    },
    [set, stopOne],
  );

  const forPiece = React.useCallback(
    (id: string): PieceRecorder => ({
      recording: status[id]?.recording ?? false,
      said: status[id]?.said ?? "",
      toggle: (el, player) => toggle(id, el, player),
    }),
    [status, toggle],
  );

  return { forPiece, discard, discardAll, running };
}

/** Saves what the preview shows. `player` is asked each time, as a new setting makes a new engine. */
export function Save({
  active = true,
  canvas,
  ready,
  player,
  recorder,
}: {
  active?: boolean;
  canvas: React.RefObject<HTMLCanvasElement | null> | (() => HTMLCanvasElement | null);
  /** Whether the paper shown is the one asked for. */
  ready: boolean;
  player: () => Player | null;
  /** Optional parent-owned recorder so unmounting the panel keeps the recording alive. */
  recorder?: PieceRecorder;
}) {
  const getCanvas = () => (typeof canvas === "function" ? canvas() : canvas.current);
  const [pictureSaid, setPictureSaid] = React.useState("");
  const local = useRecorders(active);
  const videoRecorder = recorder ?? local.forPiece("solo");
  const recording = videoRecorder.recording;
  const said = pictureSaid || videoRecorder.said;

  const picture = async () => {
    const el = getCanvas();
    if (!el) return;
    try {
      const blob = await savePicture(el, () => {
        const now = player();
        now?.setProgress(now.progress);
      });
      download(blob, "fold.png");
      setPictureSaid("Picture saved.");
    } catch {
      setPictureSaid("This browser could not make the picture.");
    }
  };

  const video = () => {
    setPictureSaid("");
    videoRecorder.toggle(getCanvas(), player);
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
