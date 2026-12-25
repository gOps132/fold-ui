"use client";

import * as React from "react";
import { FoldSlider } from "@/registry/fold-ui/fold-slider/fold-slider";

export default function Demo() {
  const [weight, setWeight] = React.useState([65]);
  const [range, setRange] = React.useState([30, 80]);

  return (
    <div className="grid w-full max-w-sm gap-6">
      <FoldSlider
        label="Paper weight"
        name="weight"
        min={20}
        max={160}
        step={5}
        value={weight}
        onValueChange={setWeight}
        formatValue={(v) => `${v} gsm`}
        grain={0}
      />
      <FoldSlider
        label="Sheet trim range"
        min={10}
        max={100}
        step={5}
        value={range}
        onValueChange={setRange}
        formatValue={(v) => `${v} cm`}
        grain={0}
      />
    </div>
  );
}
