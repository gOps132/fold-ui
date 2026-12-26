import type { Metadata } from "next";
import AvatarDemo from "@/app/_landing/demos/avatar";
import BadgeDemo from "@/app/_landing/demos/badge";
import ChartDemo from "@/app/_landing/demos/chart";
import CodeBlockDemo from "@/app/_landing/demos/code-block";
import CollapsibleDemo from "@/app/_landing/demos/collapsible";
import EmptyDemo from "@/app/_landing/demos/empty";
import KbdDemo from "@/app/_landing/demos/kbd";
import MarkerDemo from "@/app/_landing/demos/marker";

export const metadata: Metadata = {
  title: "Content A fixtures",
  robots: { index: false, follow: false },
};

const FIXTURES = [
  { id: "avatar", title: "fold-avatar", Demo: AvatarDemo },
  { id: "badge", title: "fold-badge", Demo: BadgeDemo },
  { id: "chart", title: "fold-chart", Demo: ChartDemo },
  { id: "code-block", title: "fold-code-block", Demo: CodeBlockDemo },
  { id: "collapsible", title: "fold-collapsible", Demo: CollapsibleDemo },
  { id: "empty", title: "fold-empty", Demo: EmptyDemo },
  { id: "kbd", title: "fold-kbd", Demo: KbdDemo },
  { id: "marker", title: "fold-marker", Demo: MarkerDemo },
] as const;

export default function ContentAFixturesPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10 sm:px-8">
      <header className="flex flex-col gap-1 border-b border-[var(--rule)] pb-4">
        <h1 className="t-name text-[var(--ink)]">content-a fixtures</h1>
        <p className="t-small text-[var(--ink-2)]">
          Eight content components rendered on plain paper for browser checks.
        </p>
      </header>

      <div className="flex flex-col gap-6">
        {FIXTURES.map(({ id, title, Demo }) => (
          <section
            key={id}
            data-fixture={id}
            aria-labelledby={`fixture-${id}`}
            className="flex flex-col gap-4 border border-[var(--rule)] bg-[var(--sheet)] p-4 sm:p-8"
          >
            <h2
              id={`fixture-${id}`}
              className="font-mono text-xs uppercase tracking-[0.08em] text-[var(--ink-2)]"
            >
              {title}
            </h2>
            <div className="flex w-full min-w-0 items-center justify-center overflow-x-clip py-2">
              <Demo />
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
