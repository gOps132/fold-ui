import type { Metadata } from "next";

import { AspectRatioDemo } from "@/app/_landing/demos/aspect-ratio";
import DataTableDemo from "@/app/_landing/demos/data-table";
import { DirectionDemo } from "@/app/_landing/demos/direction";
import { ResizableDemo } from "@/app/_landing/demos/resizable";
import { ScrollAreaDemo } from "@/app/_landing/demos/scroll-area";
import { SeparatorDemo } from "@/app/_landing/demos/separator";
import { SkeletonDemo } from "@/app/_landing/demos/skeleton";
import { SpinnerDemo } from "@/app/_landing/demos/spinner";
import { TableDemo } from "@/app/_landing/demos/table";
import TypographyDemo from "@/app/_landing/demos/typography";

export const metadata: Metadata = {
  title: "Fold UI content-b fixtures",
  robots: { index: false, follow: false },
};

const DEMOS = [
  { id: "direction", title: "Direction", Component: DirectionDemo },
  { id: "separator", title: "Separator", Component: SeparatorDemo },
  { id: "aspect-ratio", title: "Aspect Ratio", Component: AspectRatioDemo },
  { id: "skeleton", title: "Skeleton", Component: SkeletonDemo },
  { id: "spinner", title: "Spinner", Component: SpinnerDemo },
  { id: "table", title: "Table", Component: TableDemo },
  { id: "scroll-area", title: "Scroll Area", Component: ScrollAreaDemo },
  { id: "resizable", title: "Resizable", Component: ResizableDemo },
  { id: "data-table", title: "Data Table", Component: DataTableDemo },
  { id: "typography", title: "Typography", Component: TypographyDemo },
];

export default function ContentBFixturesPage() {
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-5xl gap-8 px-4 py-10 sm:px-8">
      <header className="grid gap-1 border-b border-[var(--fold-rule)] pb-4 text-start">
        <h1 className="m-0 text-xl font-semibold text-[var(--fold-ink)]">
          Content B component fixtures
        </h1>
        <p className="m-0 text-sm text-[var(--fold-ink-muted)]">
          Direction, separator, aspect ratio, skeleton, spinner, table, scroll area, resizable, data table, and typography.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        {DEMOS.map(({ id, title, Component }) => (
          <section
            key={id}
            id={`demo-${id}`}
            aria-labelledby={`heading-${id}`}
            className="flex min-w-0 flex-col gap-4 border border-[var(--fold-rule)] bg-[var(--fold-surface)] p-5"
          >
            <h2
              id={`heading-${id}`}
              className="m-0 border-b border-[var(--fold-rule)] pb-2 text-xs font-semibold uppercase tracking-wider text-[var(--fold-ink-muted)]"
            >
              {title}
            </h2>
            <div className="flex min-w-0 flex-1 flex-col items-center justify-center">
              <Component />
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
