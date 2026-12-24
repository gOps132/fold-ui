"use client";

import { FoldAccordion } from "@/registry/fold-ui/fold-accordion/fold-accordion";

export default function Demo() {
  return (
    <FoldAccordion
      className="w-full max-w-md"
      defaultOpenId="grain"
      items={[
        { id: "grain", title: "Does grain matter?", content: <p>Yes. Paper folds cleanly along the grain.</p> },
        { id: "weight", title: "Which weight folds best?", content: <p>Thin and long fibred, about 30 gsm.</p> },
        { id: "storage", title: "How should I store it?", content: <p>Flat, dry and out of the sun.</p> },
      ]}
    />
  );
}
