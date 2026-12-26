import type { Metadata } from "next";
import { Suspense } from "react";
import { StartsFixture } from "./starts";

export const metadata: Metadata = {
  title: "Starts export fixtures",
  robots: { index: false, follow: false },
};

type Search = Promise<{ mode?: string }>;

async function Chosen({ searchParams }: { searchParams: Search }) {
  const { mode = "press" } = await searchParams;
  return <StartsFixture mode={mode === "load" || mode === "scroll" ? mode : "press"} />;
}

/** Runs the exported code patterns for press, load, and scroll in a real page. */
export default function StartsFixturePage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense>
      <Chosen searchParams={searchParams} />
    </Suspense>
  );
}
