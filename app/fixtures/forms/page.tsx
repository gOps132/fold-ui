import type { Metadata } from "next";

import ButtonGroupDemo from "@/app/_landing/demos/button-group";
import FormDemo from "@/app/_landing/demos/form";
import InputDemo from "@/app/_landing/demos/input";
import InputGroupDemo from "@/app/_landing/demos/input-group";
import InputOtpDemo from "@/app/_landing/demos/input-otp";
import ItemDemo from "@/app/_landing/demos/item";
import LabelDemo from "@/app/_landing/demos/label";
import NativeSelectDemo from "@/app/_landing/demos/native-select";
import ToggleDemo from "@/app/_landing/demos/toggle";

export const metadata: Metadata = {
  title: "Fold Forms fixtures",
  robots: { index: false, follow: false },
};

const DEMOS = [
  { id: "label", title: "Label", Demo: LabelDemo },
  { id: "input", title: "Input", Demo: InputDemo },
  { id: "native-select", title: "Native Select", Demo: NativeSelectDemo },
  { id: "toggle", title: "Toggle", Demo: ToggleDemo },
  { id: "button-group", title: "Button Group", Demo: ButtonGroupDemo },
  { id: "input-group", title: "Input Group", Demo: InputGroupDemo },
  { id: "input-otp", title: "Input OTP", Demo: InputOtpDemo },
  { id: "item", title: "Item", Demo: ItemDemo },
  { id: "form", title: "Form", Demo: FormDemo },
] as const;

export default function FormsFixturesPage() {
  return (
    <main
      style={{
        minHeight: "100dvh",
        padding: "clamp(16px, 4vw, 48px)",
        background: "var(--paper)",
        color: "var(--ink)",
      }}
    >
      <div
        style={{
          maxWidth: 1120,
          margin: "0 auto",
          display: "grid",
          gap: 24,
        }}
      >
        <header
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 12,
            borderBottom: "1px solid var(--rule)",
            paddingBottom: 12,
          }}
        >
          <h1
            style={{
              margin: 0,
              fontSize: "1.5rem",
              fontWeight: 600,
              letterSpacing: "-0.015em",
            }}
          >
            Forms batch fixtures
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: "0.875rem",
              color: "var(--ink-2)",
            }}
          >
            9 components
          </p>
        </header>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))",
            gap: 20,
            alignItems: "start",
          }}
        >
          {DEMOS.map(({ id, title, Demo }) => (
            <section
              key={id}
              id={`fixture-${id}`}
              data-fixture={id}
              aria-labelledby={`fixture-heading-${id}`}
              style={{
                background: "var(--sheet)",
                border: "1px solid var(--rule)",
                minWidth: 0,
                display: "grid",
                gridTemplateRows: "auto 1fr",
              }}
            >
              <div
                style={{
                  padding: "10px 16px",
                  borderBottom: "1px solid var(--rule)",
                  background: "var(--stage)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <h2
                  id={`fixture-heading-${id}`}
                  style={{
                    margin: 0,
                    fontSize: "0.9375rem",
                    fontWeight: 600,
                  }}
                >
                  {title}
                </h2>
                <code
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--ink-2)",
                  }}
                >
                  fold-{id}
                </code>
              </div>
              <div
                style={{
                  padding: "clamp(16px, 3vw, 28px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: 0,
                }}
              >
                <Demo />
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
