"use client";

import * as React from "react";
import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import {
  FoldToggleGroup,
  FoldToggleGroupItem,
} from "@/registry/fold-ui/fold-toggle-group/fold-toggle-group";

export default function Demo() {
  const [align, setAlign] = React.useState("left");
  const [finish, setFinish] = React.useState<string[]>(["deckle"]);

  return (
    <div className="grid justify-items-center gap-4">
      <FoldToggleGroup
        type="single"
        value={align}
        onValueChange={setAlign}
        aria-label="Text alignment"
        grain={0}
      >
        <FoldToggleGroupItem value="left" aria-label="Align left">
          <AlignLeft className="size-4" aria-hidden="true" />
        </FoldToggleGroupItem>
        <FoldToggleGroupItem value="center" aria-label="Align center">
          <AlignCenter className="size-4" aria-hidden="true" />
        </FoldToggleGroupItem>
        <FoldToggleGroupItem value="right" aria-label="Align right">
          <AlignRight className="size-4" aria-hidden="true" />
        </FoldToggleGroupItem>
      </FoldToggleGroup>

      <FoldToggleGroup
        type="multiple"
        value={finish}
        onValueChange={setFinish}
        aria-label="Sheet finish"
        grain={0}
      >
        <FoldToggleGroupItem value="deckle">Deckle</FoldToggleGroupItem>
        <FoldToggleGroupItem value="sized">Sized</FoldToggleGroupItem>
        <FoldToggleGroupItem value="scored">Scored</FoldToggleGroupItem>
      </FoldToggleGroup>
    </div>
  );
}
