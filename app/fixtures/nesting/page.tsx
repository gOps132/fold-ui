import type { Metadata } from "next";
import { Suspense } from "react";

import { Nesting } from "./nesting";

export const metadata: Metadata = {
  title: "Fold nesting fixtures",
  robots: { index: false, follow: false },
};

type Search = Promise<{ outer?: string; inner?: string }>;

async function Chosen({ searchParams }: { searchParams: Search }) {
  const { outer = "dialog", inner = "popover" } = await searchParams;
  return <Nesting outer={outer} inner={inner} />;
}

/** One inner overlay inside one outer layer, chosen by ?outer=&inner=. */
export default function NestingFixturesPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense>
      <Chosen searchParams={searchParams} />
    </Suspense>
  );
}
