"use client";

import * as React from "react";

const KEYWORDS = new Set([
  "import",
  "from",
  "export",
  "function",
  "const",
  "let",
  "return",
  "true",
  "false",
]);

function highlightLine(line: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[A-Z][A-Za-z0-9]*|\b(?:import|from|export|function|const|let|return|true|false)\b|\b\d+(?:\.\d+)?\b)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    const token = match[0];
    let className = "text-foreground";

    if (token.startsWith("//")) {
      className = "text-muted-foreground italic";
    } else if (
      token.startsWith('"') ||
      token.startsWith("'") ||
      token.startsWith("`")
    ) {
      className = "text-signal";
    } else if (token.startsWith("<")) {
      className = "text-foreground font-semibold";
    } else if (KEYWORDS.has(token)) {
      className = "text-muted-foreground font-medium";
    } else if (/^\d/.test(token)) {
      className = "text-signal";
    }

    nodes.push(
      <span key={key++} className={className}>
        {token}
      </span>
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [" "];
}

export function CodeBlock({
  code,
  filename = "example.tsx",
}: {
  code: string;
  filename?: string;
}) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const lines = React.useMemo(() => code.split("\n"), [code]);

  return (
    <div className="overflow-hidden rounded-[var(--radius)] border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2">
        <span className="font-mono text-xs text-muted-foreground">
          {filename}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="font-mono text-xs uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-signal"
        >
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>

      <pre tabIndex={0} className="max-h-[430px] overflow-auto p-5 font-mono text-xs leading-6 text-foreground">
        <code>
          {lines.map((line, i) => (
            <div key={i} className="flex gap-4">
              <span
                aria-hidden="true"
                className="w-6 shrink-0 select-none text-right text-muted-foreground tabular-nums"
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre">
                {highlightLine(line)}
              </span>
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}
