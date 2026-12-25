"use client";

import * as React from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { Word } from "../canvases";

export default function Demo({ ready }: { ready: boolean }) {
  const [text, setText] = React.useState("unfold");
  const [draft, setDraft] = React.useState("");
  return (
    <div className="grid w-full gap-6">
      <div className="h-72 w-full">{ready && <Word text={text} />}</div>
      <form
        className="k-own"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) setText(draft.trim());
        }}
      >
        <input aria-label="Your word" placeholder="Your word" maxLength={8} autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <FoldButton type="submit" variant="ink">Fold it</FoldButton>
      </form>
    </div>
  );
}
