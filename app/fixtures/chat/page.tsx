import type { Metadata } from "next";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import AttachmentDemo from "@/app/_landing/demos/attachment";
import BubbleDemo from "@/app/_landing/demos/bubble";
import MessageDemo from "@/app/_landing/demos/message";
import MessageScrollerDemo from "@/app/_landing/demos/message-scroller";
import QuestionnaireDemo from "@/app/_landing/demos/questionnaire";
import TraceDemo from "@/app/_landing/demos/trace";

export const metadata: Metadata = {
  title: "Chat components fixture",
  robots: { index: false, follow: false },
};

const DEMOS = [
  { id: "attachment", title: "Attachment", maxWidth: "max-w-md", Component: AttachmentDemo },
  { id: "bubble", title: "Bubble", maxWidth: "max-w-md", Component: BubbleDemo },
  { id: "message", title: "Message", maxWidth: "max-w-lg", Component: MessageDemo },
  { id: "message-scroller", title: "Message Scroller", maxWidth: "max-w-lg", Component: MessageScrollerDemo },
  { id: "questionnaire", title: "Questionnaire", maxWidth: "max-w-md", Component: QuestionnaireDemo },
  { id: "trace", title: "Trace", maxWidth: "max-w-md", Component: TraceDemo },
] as const;

export default function ChatFixturesPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-4 py-8 sm:px-8">
      <header className="relative mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--fold-rule)] pb-4">
        <h1 className="t-name text-[var(--fold-ink)]">Chat components</h1>
        <ThemeSwitch />
      </header>

      <div className="flex flex-col gap-10">
        {DEMOS.map(({ id, title, maxWidth, Component }) => (
          <section
            key={id}
            data-fixture={id}
            aria-labelledby={`fixture-${id}`}
            className="flex min-w-0 flex-col items-center gap-4 border border-[var(--fold-rule)] bg-[var(--fold-stage)] px-3 py-6 sm:px-6 sm:py-8"
          >
            <h2
              id={`fixture-${id}`}
              className={`w-full ${maxWidth} text-xs font-medium tracking-wide text-[var(--fold-ink-muted)] uppercase`}
            >
              {title}
            </h2>
            <div className="flex w-full min-w-0 justify-center">
              <Component />
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
