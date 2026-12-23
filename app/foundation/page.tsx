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
[data-opening-face="back"] {
  visibility: visible !important;
  transform: none !important;
  position: static !important;
  opacity: 1 !important;
  margin-top: 0.75rem;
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
