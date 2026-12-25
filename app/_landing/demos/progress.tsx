"use client";

import * as React from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldProgress } from "@/registry/fold-ui/fold-progress/fold-progress";

const PARTS = 16;

export default function Demo() {
  const [n, setN] = React.useState(6);
  const [run, setRun] = React.useState(false);
  React.useEffect(() => {
    if (!run) return;
    const t = setTimeout(() => (n >= PARTS ? setRun(false) : setN(n + 1)), n === 0 ? 700 : 200);
    return () => clearTimeout(t);
  }, [run, n]);
  return (
    <div className="k-load">
      <FoldProgress label={n === PARTS ? "Uploaded" : "Uploading artwork"} value={Math.round((n / PARTS) * 100)} showValue grain={0} />
      <div>
        <FoldButton
          size="lg"
          variant="ink"
          disabled={run}
          onClick={() => {
            if (n === PARTS) setN(0);
            setRun(true);
          }}
        >
          {n === PARTS ? "Start again" : "Continue"}
        </FoldButton>
      </div>
    </div>
  );
}
