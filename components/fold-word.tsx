"use client";

import * as React from "react";
import { offersUnfold, type Fold } from "@/lib/fold-word";

/** The one thing a fold button will do next. Both words hold the space, so the button keeps its width. */
export function FoldWord({ read }: { read: () => Fold | undefined }) {
  const [unfolds, setUnfolds] = React.useState(false);
  const now = React.useEffectEvent(read);
  React.useEffect(() => {
    let frame = 0, offered = false, before: number | undefined;
    const look = () => {
      const fold = now();
      if (fold) {
        offered = offersUnfold(fold, before, offered);
        before = fold.progress;
        setUnfolds(offered);
      }
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <span className="inline-grid justify-items-center *:[grid-area:1/1]">
      <span className={unfolds ? "invisible" : undefined}>Fold</span>
      <span className={unfolds ? undefined : "invisible"}>Unfold</span>
    </span>
  );
}
