import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { Canvas } from "./canvas";

export const metadata: Metadata = {
  title: "Playground: fold-ui",
  description: "A sheet to fill with folded paper: add text, shapes and sequences, set each one and copy the code.",
};

export default function Page() {
  return (
    <div className="d p-shell">
      <SiteHeader page="playground" />
      <main className="p-shell-main">
        <h1 className="sr-only">Playground</h1>
        <Canvas />
      </main>
    </div>
  );
}
