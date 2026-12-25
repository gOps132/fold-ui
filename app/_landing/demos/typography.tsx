"use client";

import {
  FoldBlockquote,
  FoldH1,
  FoldH2,
  FoldH3,
  FoldH4,
  FoldInlineCode,
  FoldLarge,
  FoldLead,
  FoldList,
  FoldMuted,
  FoldP,
  FoldSmall,
} from "@/registry/fold-ui/fold-typography/fold-typography";

export default function Demo() {
  return (
    <div className="grid w-full min-w-0 max-w-xl gap-4 text-left">
      <FoldH1>A sheet, folded</FoldH1>
      <FoldLead>Notes on paper, creases and the order they are made in.</FoldLead>
      <FoldH2>Choosing stock</FoldH2>
      <FoldP>
        Thin paper takes many layers. Thick paper holds a shape. Test one crease with <FoldInlineCode>30 gsm</FoldInlineCode> before you cut the rest.
      </FoldP>
      <FoldBlockquote>Score first, then fold. The sheet remembers the first line.</FoldBlockquote>
      <FoldH3>On the bench</FoldH3>
      <FoldList>
        <li>Bone folder</li>
        <li>Steel rule</li>
        <li>Cutting mat</li>
      </FoldList>
      <FoldH4>Grain direction</FoldH4>
      <FoldLarge>Fold along the grain.</FoldLarge>
      <FoldSmall>Studio notes, third printing.</FoldSmall>
      <FoldMuted>Grain runs the long way on most sheets.</FoldMuted>
    </div>
  );
}
