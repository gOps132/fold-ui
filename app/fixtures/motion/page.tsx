import type { Metadata } from "next";
import { DrawerDemo, StackDemo, SvgDemo, UnfoldDemo } from "./demos";

// Test-only route for scripts/e2e.mjs. Not linked from any navigation, not indexed.
export const metadata: Metadata = {
  title: "Fold motion test fixtures",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: 16, display: "grid", gap: 96 }}>
      <h1>Fold motion test fixtures</h1>
      <article id="fold-drawer"><h2>FoldDrawer</h2><h3>Demo</h3><DrawerDemo /></article>
      <article id="scroll-fold-stack"><h2>ScrollFoldStack</h2><h3>Demo</h3><StackDemo /></article>
      <article id="viewport-unfold"><h2>ViewportUnfold</h2><h3>Demo</h3><UnfoldDemo /></article>
      <article id="origami-svg"><h2>OrigamiSvg</h2><h3>Demo</h3><SvgDemo /></article>
      {/* Room to scroll the last sheet out of view and back, and for the page to take over. */}
      <div style={{ height: "100vh" }} />
    </main>
  );
}
