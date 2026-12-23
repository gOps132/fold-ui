"use client";
import { useState, useEffect, useRef } from "react";
import {
  OrigamiEngine,
  presets,
  descriptor,
  type Scene,
} from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { renderer } from "@/registry/fold-ui/lib/fold-ui/origami/canvas";
import styles from "./engine.module.css";

export default function Demo() {
  const [scene, set] = useState<Scene>(presets.crisp);
  const [copy, status] = useState("Copy config JSON");
  const engine = useRef<OrigamiEngine | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null),
    slider = useRef<HTMLInputElement>(null),
    output = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    const el = canvas.current!,
      bar = slider.current!,
      label = output.current!;
    const e = new OrigamiEngine(scene);
    const draw = renderer(el, e.glyphs, scene);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const finish = () => {
      if (motion.matches) e.seek(1);
    };
    motion.addEventListener("change", finish);
    e.onFrame = (values, t, fade) => {
      draw(values, t, fade);
      const shown = Math.min(1, Math.max(0, t));
      bar.value = String(shown);
      label.value = `${Math.round(shown * 100)}%`;
    };
    const unbind = e.bind(el);
    const resize = new ResizeObserver(([entry]) => {
      el.width = Math.round(entry.contentRect.width * devicePixelRatio);
      el.height = Math.round(entry.contentRect.height * devicePixelRatio);
      e.setProgress(e.progress);
    });
    resize.observe(el);
    e.seek(motion.matches ? 1 : (engine.current?.progress ?? 0));
    engine.current = e;
    return () => {
      resize.disconnect();
      unbind();
      e.pause();
      motion.removeEventListener("change", finish);
    };
  }, [scene]);
  function update(changes: Partial<Scene>) {
    set({ ...scene, ...changes });
    status("Copy config JSON");
  }
  return (
    <main className={styles.lab}>
      <header>
        <h1>Origami text</h1>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                JSON.stringify(scene, null, 2),
              );
              status("Copied");
            } catch {
              status("Clipboard unavailable");
            }
          }}
        >
          {copy}
        </button>
      </header>
      <div className={styles.columns}>
        <section>
          <div className={styles.row}>
            <input
              type="text"
              aria-label="Text"
              value={scene.text}
              onChange={(e) => update({ text: e.target.value })}
            />
            {(["strip", "sheet"] as const).map((mode) => (
              <button
                key={mode}
                aria-pressed={scene.mode === mode}
                onClick={() => update({ mode, overlay: mode === "sheet" })}
              >
                {mode === "strip" ? "Strip" : "Crease map"}
              </button>
            ))}
          </div>
          <canvas ref={canvas} aria-label={scene.text} />
          <p className={styles.hint}>Drag the text sideways to fold it, or tap it.</p>
          <div className={styles.row}>
            <button onClick={() => engine.current?.play()}>Play</button>
            <button onClick={() => engine.current?.pause()}>Pause</button>
            <button onClick={() => engine.current?.reverse()}>Reverse</button>
            <input
              ref={slider}
              aria-label="Progress"
              type="range"
              min={0}
              max={1}
              step={0.001}
              defaultValue={0}
              onInput={(e) => engine.current?.seek(+e.currentTarget.value)}
            />
            <output ref={output} />
          </div>
        </section>
        <aside>
          <div className={styles.row}>
            {Object.entries(presets).map(([key, s]) => (
              <button
                key={key}
                onClick={() => update({ ...s, text: scene.text })}
              >
                {key}
              </button>
            ))}
          </div>
          {Object.entries(descriptor.params).map(([key, p]) => {
            if (key === "text" || key === "mode" || key === "font") return null;
            const value = scene[key as keyof Scene];
            if (p.type === "array")
              return scene.order === "custom" ? (
                <label key={key}>
                  Indices
                  <input
                    aria-label={p.description}
                    defaultValue={scene.custom.join(",")}
                    onChange={(e) =>
                      update({
                        custom: [
                          ...new Set(
                            e.target.value
                              .split(",")
                              .filter((x) => /^\d+$/.test(x.trim()))
                              .map(Number)
                              .filter(Number.isSafeInteger),
                          ),
                        ],
                      })
                    }
                  />
                </label>
              ) : null;
            return (
              <label key={key}>
                {p.description}
                {p.type === "boolean" ? (
                  <input
                    type="checkbox"
                    checked={!!value}
                    onChange={(e) => update({ [key]: e.target.checked })}
                  />
                ) : p.type === "string" ? (
                  "enum" in p ? (
                    <select
                      value={String(value)}
                      onChange={(e) => update({ [key]: e.target.value })}
                    >
                      {p.enum.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="color"
                      value={String(value)}
                      onChange={(e) => update({ [key]: e.target.value })}
                    />
                  )
                ) : (
                  <>
                    <input
                      type={p.type === "integer" ? "number" : "range"}
                      value={Number(value)}
                      min={p.minimum}
                      max={p.maximum}
                      step={p.maximum > 10 ? 1 : 0.01}
                      onChange={(e) => {
                        if (e.target.validity.valid)
                          update({ [key]: +e.target.value });
                      }}
                    />
                    {p.type === "number" && <output>{String(value)}</output>}
                  </>
                )}
              </label>
            );
          })}
        </aside>
      </div>
    </main>
  );
}
