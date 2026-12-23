import type { Metadata } from "next";
import { FoundationClient } from "./foundation-client";

export const metadata: Metadata = {
  title: "Fold Foundation: fold-ui",
  description:
    "Plain HTML on two-sided paper that folds along creases: four primitives and nine installable CSS 3D components with zero origami solver overhead.",
};

const NOSCRIPT_CSS = `
[data-reference-drawer] [data-fold-primitive="crease"] {
  height: auto !important;
  visibility: visible !important;
  overflow: visible !important;
}
[data-reference-drawer] [data-fold-primitive="crease"] > div {
  transform: none !important;
}
[data-opening-live="true"] {
  visibility: visible !important;
  opacity: 1 !important;
  pointer-events: auto !important;
}
[data-opening-rig] {
  display: none !important;
}
`;

export default function FoundationPage() {
  return (
    <>
      <noscript>
        <style>{NOSCRIPT_CSS}</style>
      </noscript>
      <FoundationClient />
    </>
  );
}
