import type { Metadata } from "next";
import "./concept.css";

export const metadata: Metadata = {
  title: "ORIHON — Uncut-Sheet Field Maps",
  description:
    "Pocket architectural and topographic field maps folded from one uncut sheet of two-sided kōzo paper. Kyoto · Basel.",
};

export default function ConceptLayout({ children }: { children: React.ReactNode }) {
  return (
    <div id="top" className="orihon-root">
      {children}
    </div>
  );
}
