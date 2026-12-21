"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Copy `text`, then say so for a moment. Screen readers hear the result. */
export function CopyButton({
  text,
  label = "Copy",
  className,
  onBlock = false,
}: {
  text: string;
  label?: string;
  className?: string;
  /** On a colour block: take the block's text colour and tint, not the paper's. */
  onBlock?: boolean;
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
        "press target inline-flex min-h-8 shrink-0 items-center px-2.5 t-small font-medium",
        onBlock
          ? "text-ink hover:bg-[color-mix(in_srgb,var(--ink)_20%,transparent)]"
          : "text-ink-2 hover:bg-paper hover:text-ink",
        className,
      )}
    >
      <span aria-live="polite">
        {state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : label}
      </span>
    </button>
  );
}

/** A shell command that wraps instead of scrolling, so the whole URL stays visible. */
export function Command({
  command,
  className,
  onBlock = false,
}: {
  command: string;
  className?: string;
  onBlock?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-start gap-2 border py-1 pl-3.5 pr-1",
        onBlock ? "border-ink" : "border-rule bg-stage",
        className,
      )}
    >
      <code className={cn(
          "min-w-0 flex-1 py-1.5 font-mono leading-[1.6] text-ink break-words",
          onBlock ? "text-base" : "t-code",
        )}>
        {command}
      </code>
      <CopyButton text={command} onBlock={onBlock} />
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
      className={cn("min-w-0 overflow-hidden border border-rule bg-stage", className)}
    >
      <figcaption className="flex items-center justify-between gap-3 border-b border-rule py-1 pl-3.5 pr-1">
        <span className="t-small text-ink-2">{file}</span>
        <CopyButton text={code} />
      </figcaption>
      <pre
        tabIndex={0}
        aria-label={`${file} source`}
        className="overflow-x-auto px-3.5 py-3 font-mono t-code leading-[1.7] text-ink"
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
