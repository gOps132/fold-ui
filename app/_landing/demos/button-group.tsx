"use client";

import { useState } from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import {
  FoldButtonGroup,
  FoldButtonGroupSeparator,
  FoldButtonGroupText,
} from "@/registry/fold-ui/fold-button-group/fold-button-group";

const SIZES = ["A5", "A4", "B4"] as const;

export default function Demo() {
  const [size, setSize] = useState<(typeof SIZES)[number]>("A4");
  const [count, setCount] = useState(10);
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <FoldButtonGroup aria-label="Sheet size">
        <FoldButtonGroupText>Size</FoldButtonGroupText>
        {SIZES.map((item) => (
          <FoldButton
            key={item}
            size="sm"
            variant={size === item ? "ink" : "secondary"}
            aria-pressed={size === item}
            className="min-w-11"
            onClick={() => setSize(item)}
          >
            {item}
          </FoldButton>
        ))}
      </FoldButtonGroup>
      <FoldButtonGroup aria-label="Pack quantity">
        <FoldButton
          size="sm"
          variant="secondary"
          aria-label="Fewer sheets"
          className="min-w-11"
          onClick={() => setCount((c) => Math.max(5, c - 5))}
        >
          -5
        </FoldButton>
        <FoldButtonGroupSeparator />
        <FoldButtonGroupText>{count} sheets</FoldButtonGroupText>
        <FoldButtonGroupSeparator />
        <FoldButton
          size="sm"
          variant="secondary"
          aria-label="More sheets"
          className="min-w-11"
          onClick={() => setCount((c) => Math.min(50, c + 5))}
        >
          +5
        </FoldButton>
      </FoldButtonGroup>
    </div>
  );
}
