import type { Metadata } from "next";
import { Canvas } from "./canvas";
import "../paper.css";
import "./editor/playground.css";
import "./canvas.css";

export const metadata: Metadata = {
  title: "Playground: fold-ui",
  description: "A sheet to fill with folded paper: add words, shapes and chains, set each one and copy the code.",
};

export default function Page() {
  return <Canvas />;
}
