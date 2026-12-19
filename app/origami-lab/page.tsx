"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Paper } from "./paper";
import styles from "./lab.module.css";

const names = [
  "Hinge letters",
  "Accordion strip",
  "Strip glyphs",
  "Fold and cut",
  "Crease map",
];

export default function Lab() {
  const [text, setText] = useState("FOLD");
  const [mode, setMode] = useState(0);
  const [run, replay] = useState(0);
  const [progress, seek] = useState(1);
  const [paused, pause] = useState(false);
  const letters = useMemo(() => {
    const result = [];
    for (const { segment } of new Intl.Segmenter().segment(text)) {
      result.push(segment);
      if (result.length === 17) break;
    }
    return result;
  }, [text]);

  useEffect(() => {
    if (paused) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame: number;
    const start = performance.now();
    function tick(now: number) {
      const t = reduced.matches ? 1 : Math.min(1, (now - start) / 2200);
      seek(t);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, mode, text, paused]);

  return (
    <main className={styles.lab}>
      <header>
        <h1>Origami text</h1>
        <label>
          Text
          <input
            type="text"
            value={text}
            placeholder="Type here"
            onChange={(e) => {
              setText(e.target.value);
              pause(false);
            }}
          />
        </label>
      </header>
      <nav aria-label="Fold style">
        {names.map((name, i) => (
          <button
            key={name}
            aria-pressed={mode === i}
            onClick={() => {
              setMode(i);
              pause(false);
              replay(run + 1);
            }}
          >
            <small>0{i + 1}</small>
            {name}
          </button>
        ))}
      </nav>
      <section aria-label={`${names[mode]}: ${letters.slice(0, 16).join("")}`}>
        <Paper letters={letters.slice(0, 16)} mode={mode} t={progress} />
      </section>
      <footer>
        <button
          onClick={() => {
            pause(false);
            replay(run + 1);
          }}
        >
          <RotateCcw size={17} />
          Replay
        </button>
        <input
          aria-label="Animation progress"
          type="range"
          min="0"
          max="1000"
          value={Math.round(progress * 1000)}
          onChange={(e) => {
            pause(true);
            seek(+e.target.value / 1000);
          }}
        />
        <output>{Math.round(progress * 100)}%</output>
      </footer>
      {letters.length > 16 && <p>Previewing the first 16 characters.</p>}
    </main>
  );
}
