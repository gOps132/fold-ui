"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { FoldTabs } from "@/registry/fold-ui/fold-tabs/fold-tabs";

export type PlaygroundTab = "canvas" | "editor";

export const PLAYGROUND_TABS = [
  { id: "canvas", label: "Canvas" },
  { id: "editor", label: "Single fold" },
] as const;

export function tabFromPath(pathname: string | null | undefined): PlaygroundTab {
  return pathname === "/playground/editor" || pathname?.startsWith("/playground/editor/")
    ? "editor"
    : "canvas";
}

export function pathForTab(tab: PlaygroundTab): string {
  return tab === "editor" ? "/playground/editor" : "/playground";
}

const LazyCanvas = dynamic(() => import("./canvas").then((m) => m.Canvas), {
  loading: () => <div className="p-loading t-small text-ink-2" role="status">Loading canvas…</div>,
});

const LazyEditor = dynamic(() => import("./editor/playground").then((m) => m.Playground), {
  loading: () => <div className="p-loading t-small text-ink-2" role="status">Loading single fold editor…</div>,
});

export type PlaygroundViewProps = { active?: boolean };

export function PlaygroundShellView({
  pathname,
  CanvasComponent,
  EditorComponent,
}: {
  pathname: string | null | undefined;
  CanvasComponent: React.ComponentType<PlaygroundViewProps>;
  EditorComponent: React.ComponentType<PlaygroundViewProps>;
}) {
  const routeTab = tabFromPath(pathname);
  const [tab, setTab] = React.useState<PlaygroundTab>(routeTab);
  const [opened, setOpened] = React.useState<{ canvas: boolean; editor: boolean }>(() => ({
    canvas: routeTab === "canvas",
    editor: routeTab === "editor",
  }));
  const prevRoute = React.useRef<PlaygroundTab>(routeTab);

  // Sync when Next.js navigation changes the pathname (e.g. clicking Playground in the header).
  React.useEffect(() => {
    if (routeTab === prevRoute.current) return;
    prevRoute.current = routeTab;
    setTab(routeTab);
    setOpened((prev) => (prev[routeTab] ? prev : { ...prev, [routeTab]: true }));
  }, [routeTab]);

  // Sync on browser Back/Forward for pushState tab transitions.
  React.useEffect(() => {
    const onPop = () => {
      const next = tabFromPath(window.location.pathname);
      prevRoute.current = next;
      setTab(next);
      setOpened((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const switchTab = React.useCallback(
    (id: string) => {
      const next: PlaygroundTab = id === "editor" ? "editor" : "canvas";
      if (next === tab) return;
      prevRoute.current = next;
      setTab(next);
      setOpened((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
      const target = pathForTab(next);
      if (typeof window !== "undefined" && window.location.pathname !== target) {
        window.history.pushState(null, "", target);
      }
    },
    [tab],
  );

  const canvasActive = tab === "canvas";
  const editorActive = tab === "editor";

  return (
    <div className="d p-shell" data-view={tab}>
      <SiteHeader page="playground" />
      <main className="p-shell-main">
        <h1 className="sr-only">Playground</h1>
        <div className="p-tabs-bar">
          <div className="d-wrap">
            <FoldTabs
              id="playground-tabs"
              label="Playground views"
              size="compact"
              value={tab}
              onValueChange={switchTab}
              items={PLAYGROUND_TABS}
            />
          </div>
        </div>
        <div
          id="playground-tabs-panel-canvas"
          role="tabpanel"
          aria-labelledby="playground-tabs-tab-canvas"
          className="p-panel-canvas"
          hidden={!canvasActive}
          inert={!canvasActive}
          aria-hidden={!canvasActive || undefined}
        >
          {opened.canvas ? <CanvasComponent active={canvasActive} /> : null}
        </div>
        <div
          id="playground-tabs-panel-editor"
          role="tabpanel"
          aria-labelledby="playground-tabs-tab-editor"
          className="p-panel-editor"
          hidden={!editorActive}
          inert={!editorActive}
          aria-hidden={!editorActive || undefined}
        >
          {opened.editor ? <EditorComponent active={editorActive} /> : null}
        </div>
      </main>
    </div>
  );
}

export function PlaygroundShell() {
  const pathname = usePathname();
  return (
    <PlaygroundShellView
      pathname={pathname}
      CanvasComponent={LazyCanvas}
      EditorComponent={LazyEditor}
    />
  );
}
