"use client";

import * as React from "react";
import {
  FoldRadioGroup,
  FoldRadioGroupItem,
} from "@/registry/fold-ui/fold-radio-group/fold-radio-group";

export default function Demo() {
  const [fibre, setFibre] = React.useState("kozo");
  return (
    <div className="w-full max-w-md">
      <FoldRadioGroup
        name="fibre"
        aria-label="Paper fibre"
        value={fibre}
        onValueChange={setFibre}
        grain={0}
      >
        <FoldRadioGroupItem
          value="kozo"
          label="Kozo"
          detail="Long mulberry fibre, strong folds"
        />
        <FoldRadioGroupItem
          value="gampi"
          label="Gampi"
          detail="Smooth surface, crisp creases"
        />
        <FoldRadioGroupItem
          value="mitsumata"
          label="Mitsumata"
          detail="Warm tone, soft edge"
        />
      </FoldRadioGroup>
    </div>
  );
}
