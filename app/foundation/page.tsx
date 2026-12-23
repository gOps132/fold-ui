import type { Metadata } from "next";
import { ShowcaseClient } from "./showcase-client";

export const metadata: Metadata = {
  title: "fold-ui: Paper that folds",
  description:
    "Interactive origami text, uncut sheet morphing, and physical paper UI components.",
};

export default function FoundationPage() {
  return <ShowcaseClient />;
}
