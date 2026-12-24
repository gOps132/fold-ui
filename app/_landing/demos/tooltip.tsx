"use client";

import { FoldTooltip } from "@/registry/fold-ui/fold-tooltip/fold-tooltip";

function Word({ children, title, detail, art }: { children: string; title: string; detail: string; art: React.ReactElement }) {
  return (
    <FoldTooltip
      art={art}
      content={
        <>
          <b className="d-m block">{title}</b>
          <span className="block">{detail}</span>
        </>
      }
    >
      <button type="button" className="d-word">
        {children}
      </button>
    </FoldTooltip>
  );
}

export default function Demo() {
  return (
    <p className="d-sentence d-m">
      A{" "}
      <Word title="Grams per square metre" detail="Office paper is 80." art={<svg viewBox="0 0 200 60"><path d="M10 18h68" stroke="var(--accent)" strokeWidth="8" /><path d="M10 42h180" stroke="var(--ink)" strokeWidth="8" /></svg>}>
        30 gsm
      </Word>{" "}
      sheet with a{" "}
      <Word title="An uneven edge" detail="Left by the mould." art={<svg viewBox="0 0 200 60"><path d="M0 60V26l9-5 8 4 11-7 10 5 7-3 12 6 9-8 13 4 8-3 10 7 12-5 9 3 11-6 8 5 12-3 10 6 9-5 12 4 11-6 9 7V60z" fill="var(--fold-back)" stroke="var(--ink)" /></svg>}>
        deckle
      </Word>{" "}
      on all four sides.
    </p>
  );
}
