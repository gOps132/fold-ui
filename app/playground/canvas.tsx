"use client";

import * as React from "react";
import {
  addItem, commit, duplicateItem, emptyBoard, fitView, isWords, parseBoard, removeItem, reveal, undo, updateItem, zoomAt,
  type Board, type Item, type Kind, type View,
} from "@/lib/playground-canvas";
import { DEFAULT_THEME, THEMES, bookColours } from "@/lib/themes";
import { Paper, type Handle } from "./fold";
import { CanvasSettings, FoldSettings, type Printed } from "./panel";
import { useRecorders } from "./save";
import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";

const STORAGE = "fold-ui:canvas";
const WIDE = "(min-width: 52rem)";
/** Set once the sheet has been used, so the hint is only for the first visit. */
const HINT = "fold-ui:canvas-hint";
const seen = () => {
  try {
    return localStorage.getItem(HINT) !== null;
  } catch {
    return false;
  }
};
const KINDS: { kind: Kind; label: string }[] = [
  { kind: "text", label: "Text" },
  { kind: "shape", label: "Shape" },
  { kind: "chain", label: "Sequence" },
];

function subscribe(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** The Wada combination the whole page is printed in, as the site switch sets it. */
function usePrinted(): Printed {
  const attr = React.useSyncExternalStore(
    subscribe,
    () => document.documentElement.getAttribute("data-theme") ?? DEFAULT_THEME,
    () => DEFAULT_THEME,
  );
  const theme = THEMES.find((t) => t.id === attr) ?? THEMES[0];
  return React.useMemo(() => {
    const hex = (name: string) => bookColours(theme.id).find((c) => c.name === name)!.hex;
    return { id: theme.id, name: theme.name, face: hex(theme.face), back: hex(theme.back) };
  }, [theme]);
}

/** Fits the folds into what the two toolbars leave of a space, so none starts under them. */
function show(board: Board, width: number, height: number): View {
  const top = 72;
  // The zoom bar, or the one zoom button of a phone, lies along the bottom.
  const view = fitView(board, { width, height: height - top - 64 });
  return { ...view, y: view.y + top };
}

/** A first sheet with one of each, so there is something to take hold of. */
function starter(): Board {
  let board = addItem(emptyBoard(), "text", { x: 0, y: -130 });
  board = addItem(board, "shape", { x: -140, y: 110 });
  return addItem(board, "chain", { x: 140, y: 110 });
}

const never = () => () => {};

export function Canvas({ active = true }: { active?: boolean }) {
  // The sheet is kept in this browser, so there is nothing to render before it.
  const here = React.useSyncExternalStore(never, () => true, () => false);
  return here ? <Sheet active={active} /> : null;
}

function load() {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE);
  } catch {
    // Private mode: the sheet lasts for this visit only.
  }
  const kept = parseBoard(saved);
  if (kept) return kept;
  // The first sheet is shown whole, in what the header and panel leave of the window.
  const board = starter();
  const wide = matchMedia(WIDE).matches;
  return { ...board, view: show(board, innerWidth - (wide ? 320 : 0), innerHeight - 80) };
}

function Sheet({ active }: { active: boolean }) {
  const [history, setHistory] = React.useState(() => ({ now: load(), past: [] as Board[] }));
  const board = history.now;
  // Each press, key or field entered starts a new gesture, and one gesture's changes to one thing undo together.
  const gesture = React.useRef(0);
  const newGesture = React.useCallback(() => {
    gesture.current++;
  }, []);
  const edit = React.useCallback((change: (board: Board) => Board, what: string) => {
    const step = `${gesture.current} ${what}`;
    setHistory((h) => commit(h, change(h.now), step));
  }, []);
  const back = React.useCallback(() => {
    newGesture();
    setHistory(undo);
  }, [newGesture]);
  const [picked, setPicked] = React.useState<string>();
  const [panel, setPanel] = React.useState(() => matchMedia(WIDE).matches);
  const [added] = React.useState(() => new Set<string>());
  const [hint, setHint] = React.useState(() => !seen());
  const used = () => {
    if (!hint) return;
    setHint(false);
    try {
      localStorage.setItem(HINT, "1");
    } catch {
      // Private storage: the hint comes back next visit.
    }
  };
  const [zooming, setZooming] = React.useState(false);
  const settings = React.useRef<HTMLButtonElement>(null);
  const closeSettings = () => {
    setPanel(false);
    settings.current?.focus();
  };
  // Which pieces are folded or heading there, so the one fold button offers what it would change.
  const [folded, setFolded] = React.useState<ReadonlySet<string>>(() => new Set());
  const note = React.useCallback((id: string, is: boolean) => {
    setFolded((now) => {
      if (now.has(id) === is) return now;
      const next = new Set(now);
      if (is) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const printed = usePrinted();
  const paper = React.useMemo(() => ({ face: printed.face, back: printed.back }), [printed]);
  const stage = React.useRef<HTMLDivElement>(null);
  const side = React.useRef<HTMLElement>(null);
  const handles = React.useRef(new Map<string, Handle>());
  const boardRef = React.useRef(board);
  React.useLayoutEffect(() => {
    boardRef.current = board;
  }, [board]);
  const recorders = useRecorders(active);
  const watched = React.useRef(new Map<string, () => void>());
  const register = React.useCallback((id: string, handle: Handle | null) => {
    watched.current.get(id)?.();
    watched.current.delete(id);
    if (!handle) {
      handles.current.delete(id);
      note(id, false);
      return;
    }
    handles.current.set(id, handle);
    watched.current.set(id, handle.watch(() => note(id, handle.folded())));
  }, [note]);

  const { view, items } = board;
  const selected = items.find((item) => item.id === picked);
  const { discard: discardRecording, running: activeRecordings } = recorders;
  React.useEffect(() => {
    const present = new Set(items.map((item) => item.id));
    for (const id of [...activeRecordings.current.keys()]) {
      if (!present.has(id)) discardRecording(id);
    }
  }, [items, discardRecording, activeRecordings]);
  const setView = (next: (view: View) => View) =>
    setHistory((h) => ({ ...h, now: { ...h.now, view: next(h.now.view) } }));

  React.useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE, JSON.stringify(board));
      } catch {
        // Full or private storage: the sheet is still there until the page is left.
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [board]);

  /** The part of the stage the panel does not cover. */
  const room = React.useCallback(() => {
    const box = stage.current!.getBoundingClientRect();
    const cover = side.current?.getBoundingClientRect();
    const beside = cover && cover.width < box.width / 2 ? cover.width : 0;
    const below = cover && !beside ? cover.height : 0;
    return { left: box.left, top: box.top, width: box.width - beside, height: box.height - below };
  }, []);

  const showAll = () => {
    const box = room();
    setView(() => show(board, box.width, box.height));
  };

  React.useEffect(() => {
    if (!active) return;
    const el = stage.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const at = { x: e.clientX - box.left, y: e.clientY - box.top };
      setView((v) =>
        e.ctrlKey || e.metaKey
          ? zoomAt(v, at, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.01))
          : { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY },
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [active]);

  // On a phone the settings lie over the sheet, so a tap asks for them and the fold moves out from under.
  const [opened, setOpened] = React.useState(0);
  const several = React.useRef(false);
  const open = React.useCallback(() => {
    if (matchMedia(WIDE).matches || several.current) return;
    setPanel(true);
    setOpened((n) => n + 1);
  }, []);
  const showPicked = React.useEffectEvent(() => {
    const item = board.items.find((i) => i.id === picked);
    if (!item || matchMedia(WIDE).matches) return;
    const box = room();
    setView((v) => reveal(v, item, { left: 8, top: 72, right: box.width - 8, bottom: box.height - 64 }));
  });
  React.useEffect(() => {
    if (!panel) return;
    const frame = requestAnimationFrame(() => showPicked());
    return () => cancelAnimationFrame(frame);
  }, [panel, opened]);

  // Fingers or the mouse on the bare sheet: one pans, two pinch.
  const fingers = React.useRef(new Map<number, { x: number; y: number }>());
  const down = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget || (e.pointerType === "mouse" && e.button > 1)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setPicked(undefined);
  };
  const move = (e: React.PointerEvent) => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, now);
    if (!other) return setView((v) => ({ ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y }));
    const box = stage.current!.getBoundingClientRect();
    const mid = { x: (now.x + other.x) / 2 - box.left, y: (now.y + other.y) / 2 - box.top };
    const apart = (p: { x: number; y: number }) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
    setView((v) => {
      const zoomed = zoomAt(v, mid, apart(now) / apart(before));
      return { ...zoomed, x: zoomed.x + (now.x - before.x) / 2, y: zoomed.y + (now.y - before.y) / 2 };
    });
  };
  const up = (e: React.PointerEvent) => fingers.current.delete(e.pointerId);

  const zoomBy = (factor: number) => {
    const box = room();
    setView((v) => zoomAt(v, { x: box.width / 2, y: box.height / 2 }, factor));
  };

  const add = (kind: Kind) => {
    used();
    const box = room();
    // Keep the new fold clear of the bars laid over the sheet.
    const [top, bottom] = [72, 68];
    const onSheet = (x: number, y: number) => ({ x: (x - view.x) / view.zoom, y: (y - view.y) / view.zoom });
    const from = onSheet(12, top);
    const to = onSheet(box.width - 12, box.height - bottom);
    const next = addItem(
      board, kind, onSheet(box.width / 2, box.height / 2),
      { left: from.x, top: from.y, right: to.x, bottom: to.y },
    );
    const item = next.items.at(-1)!;
    const id = item.id;
    // No room left in view: the fold went further out, so step back far enough to show everything.
    if (item.x < from.x || item.y < from.y || item.x + item.w > to.x || item.y + item.h > to.y) {
      next.view = show(next, box.width, box.height);
    }
    added.add(id);
    newGesture();
    edit(() => next, "add");
    setPicked(id);
  };

  /** Folds or unfolds everything. Paper off the screen is set there at once. */
  const all = (folded: boolean) => {
    const box = stage.current!.getBoundingClientRect();
    handles.current.forEach((handle) => {
      const r = handle.canvas.getBoundingClientRect();
      const seen = r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom;
      if (!seen) handle.jump(folded);
      else if (folded) handle.fold();
      else handle.flatten();
    });
  };

  const allFolded = items.length > 0 && items.every((item) => folded.has(item.id));
  const selectItem = React.useCallback((id: string) => setPicked(id), []);
  const clearPicked = React.useCallback(() => setPicked(undefined), []);
  const change = React.useCallback(
    (id: string, next: Partial<Item>) => edit((b) => updateItem(b, id, next), `${id} ${Object.keys(next).join()}`),
    [edit],
  );
  const remove = React.useCallback(
    (id: string) => {
      discardRecording(id);
      newGesture();
      edit((b) => removeItem(b, id), "remove");
      setPicked(undefined);
      stage.current?.focus();
    },
    [discardRecording, edit, newGesture],
  );
  const duplicate = React.useCallback(
    (id: string) => {
      const next = duplicateItem(boardRef.current, id);
      const copy = next.items.at(-1)!.id;
      added.add(copy);
      newGesture();
      edit(() => next, "duplicate");
      setPicked(copy);
    },
    [added, edit, newGesture],
  );
  const toggleItem = React.useCallback((id: string) => {
    handles.current.get(id)?.toggle();
  }, []);

  // The usual shortcut, except in a field, where it takes back the typing.
  React.useEffect(() => {
    if (!active) return;
    const keys = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || typing(e.target)) return;
      e.preventDefault();
      // An open question is answered first.
      if (!document.querySelector('[data-slot="alert-dialog-overlay"][data-state="open"]')) back();
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [active, back]);

  return (
    <div
      className="c-board"
      data-ground={board.ground}
      onPointerDownCapture={newGesture}
      onClickCapture={newGesture}
      // A held key is one movement.
      onKeyDownCapture={(e) => {
        if (!e.repeat && !typing(e.target)) newGesture();
      }}
    >
      <div
        ref={stage}
        className="c-stage"
        tabIndex={-1}
        role="region"
        aria-label={`Canvas with ${items.length} ${items.length === 1 ? "piece" : "pieces"}`}
        onPointerDownCapture={(e) => {
          several.current = !e.isPrimary;
          setZooming(false);
          used();
        }}
        onKeyDownCapture={used}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {items.map((item) => (
          <Frame
            key={item.id}
            item={item}
            view={view}
            paper={paper}
            fresh={added.has(item.id)}
            active={active}
            selected={item.id === picked}
            onSelect={selectItem}
            onTap={open}
            onClear={clearPicked}
            onChange={change}
            onRemove={remove}
            onDuplicate={duplicate}
            onToggle={toggleItem}
            register={register}
          />
        ))}
        {!items.length && <p className="c-empty">The sheet is bare. Add text, a shape or a sequence.</p>}
      </div>

      {hint && (
        <p className="c-hint">
          <span className="pointer-coarse:hidden">Click a piece to set it. Drag to move; Ctrl and scroll to zoom.</span>
          <span className="hidden pointer-coarse:inline">Tap a piece to set it. Drag to move; pinch to zoom.</span>
        </p>
      )}

      <div className="c-bar c-tools" role="toolbar" aria-label="Add and fold">
        <FoldMenu
          className="c-add"
          variant="ghost"
          label="Add"
          items={KINDS.map(({ kind, label }) => ({ id: kind, label, onSelect: () => add(kind) }))}
        />
        <button type="button" className="c-tool c-switch target" disabled={!items.length} onClick={() => all(!allFolded)}>
          {allFolded ? "Unfold all" : "Fold all"}
        </button>
        <button type="button" className="c-tool target" disabled={!history.past.length} onClick={back}>Undo</button>
        <button ref={settings} type="button" className="c-tool target" aria-expanded={panel} onClick={() => setPanel((p) => !p)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && panel) closeSettings();
          }}
        >
          Settings
        </button>
      </div>

      <div
        className="c-bar c-zoom"
        role="toolbar"
        aria-label="Zoom"
        data-open={zooming}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !zooming) return;
          e.stopPropagation();
          setZooming(false);
          e.currentTarget.querySelector<HTMLElement>(".c-zoom-more")?.focus();
        }}
      >
        {/* First in the bar, so Tab goes on into the buttons it opens. */}
        <button
          type="button"
          className="c-tool c-zoom-more target"
          aria-label="Zoom controls"
          aria-expanded={zooming}
          onClick={() => setZooming((z) => !z)}
        >
          {zooming ? "×" : `${Math.round(view.zoom * 100)}%`}
        </button>
        <button type="button" className="c-tool c-zoom-tool target" aria-label="Zoom out" onClick={() => zoomBy(0.8)}>−</button>
        <button type="button" className="c-tool c-zoom-tool target" aria-label="Zoom to 100%" onClick={() => zoomBy(1 / view.zoom)}>
          {Math.round(view.zoom * 100)}%
        </button>
        <button type="button" className="c-tool c-zoom-tool target" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>+</button>
        <button type="button" className="c-tool c-zoom-tool target" onClick={showAll}>Show all</button>
      </div>

      {panel && (
        <aside
          ref={side}
          className="c-panel"
          aria-label="Settings"
          onKeyDown={(e) => {
            // A menu or a question inside has its own Escape, and takes it first.
            if (e.key !== "Escape" || e.defaultPrevented || !e.currentTarget.contains(e.target as Node)) return;
            closeSettings();
          }}
        >
          <div className="c-panel-head">
            <button type="button" className="c-done target" onClick={closeSettings}>Done</button>
          </div>
          {selected ? (
            <FoldSettings
              key={selected.id}
              active={active}
              item={selected}
              printed={printed}
              handle={() => handles.current.get(selected.id)}
              recorder={recorders.forPiece(selected.id)}
              onChange={(next) => change(selected.id, next)}
              onDuplicate={() => duplicate(selected.id)}
              onDelete={() => remove(selected.id)}
            />
          ) : (
            <CanvasSettings
              board={board}
              printed={printed}
              onChange={(next) => edit(() => next, "canvas")}
              onClear={() => {
                recorders.discardAll();
                newGesture();
                edit((b) => ({ ...b, items: [] }), "clear");
                // The button that asked is off now, so the sheet takes the focus.
                requestAnimationFrame(() => stage.current?.focus());
              }}
            />
          )}
        </aside>
      )}
    </div>
  );
}

/** Whether a key press belongs to a field with its own undo. */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches("textarea, [contenteditable], input:not([type=range], [type=checkbox], [type=color])");

const describe = (item: Item) =>
  item.kind === "text" ? `Text piece: ${item.text || "empty"}` : item.kind === "shape" ? "Shape piece" : `Sequence of ${item.chain.length} shapes`;

/** One fold's place on the sheet: it is selected, moved and sized here, above the paper. */
const Frame = React.memo(function Frame({
  item,
  view,
  paper,
  fresh,
  active,
  selected,
  onSelect,
  onTap,
  onClear,
  onChange,
  onRemove,
  onDuplicate,
  onToggle,
  register,
}: {
  item: Item;
  view: View;
  paper: { face: string; back: string };
  fresh: boolean;
  active: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
  /** A click or a tap that did not drag. */
  onTap: () => void;
  onClear: () => void;
  onChange: (id: string, change: Partial<Item>) => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
  onToggle: (id: string) => void;
  register: (id: string, handle: Handle | null) => void;
}) {
  const drag = React.useRef<{ id: number; x: number; y: number; from: Item; size: boolean }>(null);
  const dragged = React.useRef(false);
  const start = (e: React.PointerEvent<HTMLElement>, size: boolean) => {
    if (!active) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: item, size };
    dragged.current = false;
    onSelect(item.id);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    // A finger is never quite still, so a few pixels are still a tap.
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) dragged.current = true;
    if (!dragged.current) return;
    const dx = (e.clientX - d.x) / view.zoom;
    const dy = (e.clientY - d.y) / view.zoom;
    onChange(
      item.id,
      d.size ? { w: Math.round(d.from.w + dx), h: Math.round(d.from.h + dy) } : { x: Math.round(d.from.x + dx), y: Math.round(d.from.y + dy) },
    );
  };
  const end = () => {
    drag.current = null;
  };
  const keys = (e: React.KeyboardEvent) => {
    if (!active) return;
    const by = e.shiftKey ? 32 : 8;
    const step = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key];
    if (step) onChange(item.id, { x: item.x + step[0], y: item.y + step[1] });
    else if (e.key === "Delete" || e.key === "Backspace") onRemove(item.id);
    else if (e.key === "Escape") onClear();
    else if (e.key === "d" && (e.metaKey || e.ctrlKey)) onDuplicate(item.id);
    else if (e.key === "Enter" || e.key === " ") {
      onSelect(item.id);
      onToggle(item.id);
    } else return;
    e.preventDefault();
  };
  const orbiting = selected && Boolean(item.orbit) && !isWords(item);
  return (
    <div
      className="c-fold"
      data-selected={selected || undefined}
      data-orbiting={orbiting || undefined}
      data-kind={item.kind}
      style={{ left: item.x * view.zoom + view.x, top: item.y * view.zoom + view.y, width: item.w * view.zoom, height: item.h * view.zoom }}
    >
      <Paper
        item={item}
        paper={paper}
        fresh={fresh}
        active={active}
        selected={selected}
        onItemViewChange={onChange}
        register={register}
      />
      {orbiting ? (
        <button
          type="button"
          className="c-move"
          aria-label={`Move ${describe(item)}`}
          onPointerDown={(e) => start(e, false)}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onKeyDown={keys}
          onClick={() => {
            onSelect(item.id);
            if (!dragged.current) onToggle(item.id);
            dragged.current = false;
          }}
        >
          Move
        </button>
      ) : (
        <button
          type="button"
          className="c-grab"
          aria-label={describe(item)}
          aria-pressed={selected}
          onPointerDown={(e) => start(e, false)}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onDoubleClick={() => onToggle(item.id)}
          onKeyDown={keys}
          onClick={() => {
            onSelect(item.id);
            if (!dragged.current) onTap();
            dragged.current = false;
          }}
        />
      )}
      {selected && (
        <span
          className="c-size"
          aria-hidden="true"
          onPointerDown={(e) => start(e, true)}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        />
      )}
    </div>
  );
});
