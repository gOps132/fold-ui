"use client";

import { FoldTooltip } from "@/registry/fold-ui/fold-tooltip/fold-tooltip";

export default function Demo() {
  const word = "underline decoration-dotted underline-offset-4";
  return (
    <p className="max-w-[30ch] text-center text-lg leading-loose">
      A{" "}
      <FoldTooltip content="Grams per square metre">
        <button type="button" className={word}>
          30 gsm
        </button>
      </FoldTooltip>{" "}
      sheet with a{" "}
      <FoldTooltip content="The uneven edge left by the mould">
        <button type="button" className={word}>
          deckle
        </button>
      </FoldTooltip>{" "}
      on all four sides.
    </p>
  );
}
