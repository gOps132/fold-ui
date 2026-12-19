"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Copy `text`, then say so for a moment. Screen readers hear the result. */
export function CopyButton({
  text,
  label = "Copy",
  className,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = React.useState<"idle" | "copied" | "failed">("idle");
  const timer = React.useRef<number>(undefined);

  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1600);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={cn(
        "press target inline-flex min-h-8 shrink-0 items-center rounded-[var(--radius)] px-2.5 t-small font-medium text-ink-2 hover:bg-stage hover:text-ink",
        className,
      )}
    >
      <span aria-live="polite">
        {state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : label}
      </span>
    </button>
  );
}

/** A shell command on one line, scrollable when it is wider than its box. */
export function Command({ command, className }: { command: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 rounded-[var(--radius)] border border-rule bg-sheet py-1 pl-3.5 pr-1",
        className,
      )}
    >
      <code
        tabIndex={0}
        aria-label={`Command: ${command}`}
        className="no-scrollbar min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-1.5 font-mono text-[0.8125rem] text-ink"
      >
        {command}
      </code>
      <CopyButton text={command} />
    </div>
  );
}

const TOKEN =
  /(\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|<\/?[A-Z][A-Za-z0-9.]*|\b(?:import|from|export|function|const|let|return|new|true|false)\b)/g;

function highlight(line: string) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const match of line.matchAll(TOKEN)) {
    const token = match[0];
    const at = match.index ?? 0;
    if (at > last) out.push(line.slice(last, at));
    const kind = token.startsWith("//")
      ? "text-ink-2"
      : /^["']/.test(token)
        ? "text-[var(--code-string)]"
        : token.startsWith("<")
          ? "font-medium text-ink"
          : "text-ink-2";
    out.push(
      <span key={at} className={kind}>
        {token}
      </span>,
    );
    last = at + token.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

/** Short, real code with a copy button. No line numbers: these are snippets. */
export function Code({
  code,
  file,
  className,
}: {
  code: string;
  file: string;
  className?: string;
}) {
  return (
    <figure
      className={cn("min-w-0 overflow-hidden rounded-[var(--radius)] border border-rule bg-sheet", className)}
    >
      <figcaption className="flex items-center justify-between gap-3 border-b border-rule py-1 pl-3.5 pr-1">
        <span className="t-small text-ink-2">{file}</span>
        <CopyButton text={code} />
      </figcaption>
      <pre
        tabIndex={0}
        aria-label={`${file} source`}
        className="overflow-x-auto px-3.5 py-3 font-mono text-[0.8125rem] leading-[1.7] text-ink"
      >
        <code>
          {code.split("\n").map((line, i) => (
            <span key={i} className="block min-h-[1.7em] whitespace-pre">
              {highlight(line)}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}
