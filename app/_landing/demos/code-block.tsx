"use client";

import {
  FoldCodeBlock,
  FoldCodeBlockActions,
  FoldCodeBlockContent,
  FoldCodeBlockCopyButton,
  FoldCodeBlockFooter,
  FoldCodeBlockHeader,
  FoldCodeBlockLine,
  FoldCodeBlockTitle,
} from "@/registry/fold-ui/fold-code-block/fold-code-block";

const SNIPPET = [
  'import { FoldCollapsible } from "@/components/ui/fold-collapsible";',
  "",
  "export function SheetNote() {",
  "  return <FoldCollapsible defaultOpen>...</FoldCollapsible>;",
  "}",
].join("\n");

export default function Demo() {
  return (
    <FoldCodeBlock className="max-w-lg">
      <FoldCodeBlockHeader>
        <FoldCodeBlockTitle>sheet-note.tsx</FoldCodeBlockTitle>
        <FoldCodeBlockActions>
          <FoldCodeBlockCopyButton value={SNIPPET} />
        </FoldCodeBlockActions>
      </FoldCodeBlockHeader>
      <FoldCodeBlockContent showLineNumbers>
        <FoldCodeBlockLine lineNumber={1}>
          {'import { FoldCollapsible } from "@/components/ui/fold-collapsible";'}
        </FoldCodeBlockLine>
        <FoldCodeBlockLine lineNumber={2}> </FoldCodeBlockLine>
        <FoldCodeBlockLine lineNumber={3}>{"export function SheetNote() {"}</FoldCodeBlockLine>
        <FoldCodeBlockLine lineNumber={4} variant="removed">
          {"  return <FoldCollapsible>...</FoldCollapsible>;"}
        </FoldCodeBlockLine>
        <FoldCodeBlockLine lineNumber={5} variant="added">
          {"  return <FoldCollapsible defaultOpen>...</FoldCollapsible>;"}
        </FoldCodeBlockLine>
        <FoldCodeBlockLine lineNumber={6}>{"}"}</FoldCodeBlockLine>
      </FoldCodeBlockContent>
      <FoldCodeBlockFooter>
        <span>TSX</span>
        <span>6 lines</span>
      </FoldCodeBlockFooter>
    </FoldCodeBlock>
  );
}
