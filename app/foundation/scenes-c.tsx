"use client";

import * as React from "react";
import { Check, CornerUpRight, Send } from "lucide-react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";
import { FoldSection } from "@/registry/fold-ui/fold-section/fold-section";
import { Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { COMPONENT_SPECS } from "./data";
import { ReferenceDrawer } from "./reference-drawer";

export type ScenesCProps = {
  speed: number;
};

/**
 * Scenes 07 to 09:
 * - Scene 07 (FoldField): 7 left dispatch form slip / 5 right warm ochre-tone caption
 * - Scene 08 (FoldButton): 5 left tactile telemetry caption / 7 right dark lacquer press bench
 * - Scene 09 (FoldSection): Full-width 12-col scroll-arrival architectural panel with live angle readout
 */
export function ScenesC({ speed }: ScenesCProps) {
  // Scene 07: FoldField dispatch slip state
  const [email, setEmail] = React.useState("");
  const [edition, setEdition] = React.useState("24");
  const [emailError, setEmailError] = React.useState<string | undefined>(undefined);
  const [submitted, setSubmitted] = React.useState(false);

  // Scene 08: FoldButton tactile press study state
  const [pressCount, setPressCount] = React.useState(0);
  const [lastButtonLabel, setLastButtonLabel] = React.useState("None yet");
  const [isPressed, setIsPressed] = React.useState(false);

  // Scene 09: FoldSection live arrival angle
  const [sectionAngle, setSectionAngle] = React.useState(0);

  const fieldSpec = COMPONENT_SPECS["fold-field"];
  const buttonSpec = COMPONENT_SPECS["fold-button"];
  const sectionSpec = COMPONENT_SPECS["fold-section"];

  const validateEmail = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return "Enter a studio address before dispatching the proof slip.";
    if (!trimmed.includes("@") || !trimmed.includes(".")) {
      return "Use a complete address such as bindery@shikokupress.jp.";
    }
    return undefined;
  };

  const handleDispatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateEmail(email);
    setEmailError(err);
    setSubmitted(!err);
  };

  const recordPress = (label: string) => {
    setPressCount((n) => n + 1);
    setLastButtonLabel(label);
  };

  return (
    <>
      {/* SCENE 07: FoldField — 7 left dispatch form slip / 5 right secondary paper caption */}
      <section
        id="fold-field"
        aria-labelledby="fold-field-title"
        className="frame scroll-mt-20 lg:grid-cols-12"
      >
        {/* 7-col interactive dispatch form slip (~60% width) */}
        <div className="leaf grid min-w-0 content-start gap-4 bg-[var(--stage)] p-3.5 sm:gap-5 sm:p-[var(--pad)] lg:col-span-7">
          <form
            onSubmit={handleDispatchSubmit}
            noValidate
            data-demo-box="fold-field"
            className="grid min-w-0 gap-3.5 border border-[var(--rule-strong)] bg-[var(--sheet)] p-3.5 sm:gap-5 sm:p-7"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--rule)] pb-3">
              <div>
                <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] text-ink-2">
                  PRINT-SHOP DISPATCH SLIP · NO. 204
                </p>
                <p className="mt-1 text-lg font-semibold tracking-[-0.02em] text-ink">
                  Request folded sample quire
                </p>
              </div>
              <span className="font-mono text-[0.68rem] uppercase text-ink-2">
                Required edge check
              </span>
            </div>

            <FoldField
              label="Bindery email"
              hint="Proof notice arrives here"
              required
              error={emailError}
              speed={speed}
            >
              {(aria) => (
                <input
                  {...aria}
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(validateEmail(e.target.value));
                    if (submitted) setSubmitted(false);
                  }}
                  onBlur={() => {
                    if (email.length > 0) setEmailError(validateEmail(email));
                  }}
                  placeholder="bindery@shikokupress.jp"
                  data-testid="field-email-input"
                  className="min-h-11 w-full border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-3 text-sm text-[var(--fold-ink)]"
                />
              )}
            </FoldField>

            <FoldField
              label="Sheet quantity"
              hint="Multiples of 12 sheets"
              speed={speed}
            >
              {(aria) => (
                <input
                  {...aria}
                  type="number"
                  min={12}
                  max={240}
                  step={12}
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                  className="min-h-11 w-full border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-3 font-mono text-sm text-[var(--fold-ink)]"
                />
              )}
            </FoldField>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <FoldButton
                  type="submit"
                  variant="primary"
                  data-testid="field-submit-btn"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dispatch slip</span>
                </FoldButton>
                <FoldButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEmail("not-an-address");
                    setEmailError(validateEmail("not-an-address"));
                    setSubmitted(false);
                  }}
                  data-testid="field-trigger-error"
                  className="text-xs"
                >
                  Unfold error edge
                </FoldButton>
                <FoldButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEmail("bindery@shikokupress.jp");
                    setEmailError(undefined);
                    setSubmitted(false);
                  }}
                  data-testid="field-fill-valid"
                  className="text-xs"
                >
                  Fill valid
                </FoldButton>
              </div>

              {submitted && (
                <span
                  role="status"
                  data-testid="field-submitted-status"
                  className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--fold-accent)]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Slip queued ({edition} sheets)</span>
                </span>
              )}
            </div>
          </form>
        </div>

        {/* 5-col secondary tone caption */}
        <div className="leaf leaf-2 flex min-w-0 flex-col justify-between gap-4 p-4 sm:gap-6 sm:p-[var(--pad)] lg:col-span-5">
          <div className="space-y-2 sm:space-y-3">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] opacity-80">
              {fieldSpec.number} · {fieldSpec.verb}
            </p>
            <h2 id="fold-field-title" className="t-title">
              {fieldSpec.name}
            </h2>
            <p className="opacity-90">{fieldSpec.summary}</p>
          </div>

          <div className="hidden space-y-2 border-t border-current/25 pt-4 t-small opacity-90 sm:block">
            <p>
              The input stays completely flat. Only the validation slip hinges down from the lower
              edge on opaque accent paper, carrying <code>aria-invalid</code> and{" "}
              <code>aria-describedby</code> automatically.
            </p>
          </div>
        </div>

        <div className="leaf lg:col-span-12">
          <ReferenceDrawer spec={fieldSpec} speed={speed} />
        </div>
      </section>

      {/* SCENE 08: FoldButton — 5 left tactile telemetry / 7 right dark lacquer press study */}
      <section
        id="fold-button"
        aria-labelledby="fold-button-title"
        className="frame scroll-mt-20 lg:grid-cols-12"
      >
        <div className="leaf flex min-w-0 flex-col justify-between gap-4 p-4 sm:gap-6 sm:p-[var(--pad)] lg:col-span-5">
          <div className="space-y-2 sm:space-y-3">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
              {buttonSpec.number} · {buttonSpec.verb}
            </p>
            <h2 id="fold-button-title" className="t-title">
              {buttonSpec.name}
            </h2>
            <p className="text-ink-2">{buttonSpec.summary}</p>
          </div>

          <dl className="grid grid-cols-2 gap-3 border-t border-[var(--rule)] pt-4 font-mono text-xs">
            <div>
              <dt className="text-[0.65rem] uppercase text-ink-2">Last action</dt>
              <dd data-testid="button-last-pressed" className="mt-0.5 font-semibold text-ink">
                {lastButtonLabel}
              </dd>
            </div>
            <div>
              <dt className="text-[0.65rem] uppercase text-ink-2">Total presses</dt>
              <dd data-testid="button-press-count" className="mt-0.5 font-semibold text-ink">
                {pressCount} ({isPressed ? "down" : "rest"})
              </dd>
            </div>
          </dl>
        </div>

        {/* 7-col dark lacquer tactile study bench (~58-60% width) */}
        <div className="leaf leaf-1 grid min-w-0 content-between gap-4 p-4 sm:gap-6 sm:p-[var(--pad)] lg:col-span-7">
          <div data-demo-box="fold-button" className="grid min-w-0 gap-3.5 sm:gap-5">
            {/* Large tactile press study target */}
            <div className="flex flex-wrap items-center justify-between gap-3 border border-current/25 p-3.5 sm:gap-4 sm:p-6">
              <div>
                <p className="font-mono text-[0.68rem] uppercase tracking-[0.06em] opacity-75">
                  Tactile corner-fold study
                </p>
                <p className="mt-1 text-base font-semibold">
                  Hover, focus, or hold to inspect the cut dog-ear.
                </p>
              </div>
              <FoldButton
                variant="primary"
                onPointerDown={() => setIsPressed(true)}
                onPointerUp={() => setIsPressed(false)}
                onPointerLeave={() => setIsPressed(false)}
                onClick={() => recordPress("Primary stamp")}
                data-testid="study-primary-button"
                className="min-h-12 px-6 text-sm"
              >
                <span>Stamp paper</span>
                <CornerUpRight className="h-4 w-4" aria-hidden="true" />
              </FoldButton>
            </div>

            {/* Variant & size strip on a light paper Sheet so every contrast pair reads clearly */}
            <Sheet
              tone="surface"
              className="border border-[var(--rule-strong)] p-3.5 sm:p-5"
            >
              <p className="font-mono text-[0.68rem] uppercase tracking-[0.05em] text-[var(--sheet-muted)]">
                Variants & sizes on light sheet stock
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2.5 sm:gap-3">
                <FoldButton
                  variant="primary"
                  onClick={() => recordPress("Primary (md)")}
                >
                  Primary
                </FoldButton>
                <FoldButton
                  variant="ink"
                  onClick={() => recordPress("Ink (md)")}
                >
                  Ink
                </FoldButton>
                <FoldButton
                  variant="secondary"
                  onClick={() => recordPress("Secondary (md)")}
                >
                  Secondary
                </FoldButton>
                <FoldButton
                  variant="ghost"
                  onClick={() => recordPress("Ghost (md)")}
                >
                  Ghost
                </FoldButton>
                <FoldButton
                  variant="secondary"
                  size="sm"
                  onClick={() => recordPress("Compact (sm)")}
                >
                  Small
                </FoldButton>
                <FoldButton variant="secondary" disabled>
                  Disabled
                </FoldButton>
              </div>
            </Sheet>
          </div>
        </div>

        <div className="leaf lg:col-span-12">
          <ReferenceDrawer spec={buttonSpec} speed={speed} />
        </div>
      </section>

      {/* SCENE 09: FoldSection — Full-width 12-col scroll-arrival architectural panel */}
      <FoldSection
        id="fold-section"
        ariaLabelledBy="fold-section-title"
        maxAngle={10}
        speed={speed}
        onAngleChange={setSectionAngle}
        className="scroll-mt-20"
      >
        <div className="frame">
          <div className="leaf grid min-w-0 gap-3.5 p-4 sm:gap-5 sm:p-[var(--pad)]">
            <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
              <div className="max-w-[56ch]">
                <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
                  {sectionSpec.number} · {sectionSpec.verb}
                </p>
                <h2 id="fold-section-title" className="t-title mt-1">
                  {sectionSpec.name}
                </h2>
                <p className="mt-2 text-ink-2">{sectionSpec.summary}</p>
              </div>

              <div className="border border-[var(--rule-strong)] bg-[var(--stage)] px-3.5 py-2 font-mono text-xs">
                <span className="text-ink-2">Arrival angle: </span>
                <strong data-testid="section-angle-readout" className="text-ink">
                  {sectionAngle.toFixed(1)} deg
                </strong>
              </div>
            </div>

            <div
              data-demo-box="fold-section"
              className="grid gap-3.5 border border-[var(--rule-strong)] bg-[var(--stage)] p-3.5 sm:grid-cols-12 sm:gap-4 sm:p-8"
            >
              <div className="space-y-2 sm:col-span-8 sm:space-y-3">
                <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] text-ink-2">
                  This entire band is wrapped in a live FoldSection
                </p>
                <p
                  className="font-semibold tracking-[-0.03em] text-ink text-balance"
                  style={{ fontSize: "clamp(1.2rem, 1.05rem + 1.2vw, 2.1rem)", lineHeight: 1.12 }}
                >
                  Enters at ten degrees, settles flat on the page, then clears its 3D transform so
                  text stays subpixel-sharp.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 border-t border-[var(--rule)] pt-3 font-mono text-[0.7rem] sm:col-span-4 sm:flex sm:flex-col sm:justify-between sm:gap-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-xs">
                <div>
                  <span className="block text-[0.65rem] uppercase text-ink-2">Max entry tilt</span>
                  <strong className="text-ink">10.0 deg</strong>
                </div>
                <div>
                  <span className="block text-[0.65rem] uppercase text-ink-2">Reduced motion</span>
                  <strong className="text-ink">Always 0.0 deg flat</strong>
                </div>
                <div>
                  <span className="block text-[0.65rem] uppercase text-ink-2">Scroll speed</span>
                  <strong className="text-ink">Native 1:1, no hijack</strong>
                </div>
              </div>
            </div>

            <ReferenceDrawer spec={sectionSpec} speed={speed} />
          </div>
        </div>
      </FoldSection>
    </>
  );
}
