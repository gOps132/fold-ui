"use client";

import * as React from "react";
import { Check, CornerUpRight, Send } from "lucide-react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";
import { FoldSection } from "@/registry/fold-ui/fold-section/fold-section";
import { Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { COMPONENT_SPECS } from "./data";
import {
  ReferencePanel,
  ReferenceToggle,
  useReferenceDrawer,
} from "./reference-drawer";

export type ScenesCProps = {
  speed: number;
};

/**
 * Scenes 07 to 09, each on its own contrasting full-frame ground:
 * - Scene 07 (FoldField): leaf-1 dyed ground with ONE large slip and ONE field
 * - Scene 08 (FoldButton): leaf-3 dyed ground with ONE monumental button and a quiet variant row
 * - Scene 09 (FoldSection): leaf-2 dyed ground where the entire block tilts and settles on scroll
 */
export function ScenesC({ speed }: ScenesCProps) {
  // Scene 07: FoldField single-field slip state
  const [email, setEmail] = React.useState("");
  const [emailError, setEmailError] = React.useState<string | undefined>(undefined);
  const [submitted, setSubmitted] = React.useState(false);

  // Scene 08: FoldButton tactile press state
  const [pressCount, setPressCount] = React.useState(0);
  const [lastButtonLabel, setLastButtonLabel] = React.useState("None yet");
  const [isPressed, setIsPressed] = React.useState(false);

  // Scene 09: FoldSection live arrival angle
  const [sectionAngle, setSectionAngle] = React.useState(0);

  const fieldSpec = COMPONENT_SPECS["fold-field"];
  const buttonSpec = COMPONENT_SPECS["fold-button"];
  const sectionSpec = COMPONENT_SPECS["fold-section"];

  const fieldRef = useReferenceDrawer(fieldSpec.id);
  const buttonRef = useReferenceDrawer(buttonSpec.id);
  const sectionRef = useReferenceDrawer(sectionSpec.id);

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
      {/* SCENE 07: FoldField — Full-frame dyed block with ONE large slip and ONE field */}
      <section id="fold-field" aria-labelledby="fold-field-title" className="frame scroll-mt-20">
        <div className="leaf leaf-1 flex min-w-0 flex-col justify-between gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[82svh] lg:px-14 lg:py-14">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[46ch] space-y-2">
              <h2
                id="fold-field-title"
                className="font-semibold tracking-[-0.035em]"
                style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
              >
                {fieldSpec.name}
              </h2>
              <p className="text-base opacity-85 sm:text-lg">{fieldSpec.summary}</p>
            </div>
            <ReferenceToggle
              specId={fieldSpec.id}
              open={fieldRef.open}
              panelId={fieldRef.panelId}
              onToggle={fieldRef.toggle}
            />
          </div>

          {/* Dominant object: ONE large washi paper slip with ONE field */}
          <div
            data-demo-box="fold-field"
            className="mx-auto w-full max-w-[48rem] py-2 lg:w-[66%]"
          >
            <Sheet tone="surface" className="w-full p-6 sm:p-10 lg:p-12">
              <form onSubmit={handleDispatchSubmit} noValidate className="space-y-6">
                <div className="space-y-1.5">
                  <p className="text-2xl font-semibold tracking-[-0.025em] text-ink sm:text-3xl">
                    Request a sample quire
                  </p>
                  <p className="text-base text-ink-2">
                    Submit an empty or malformed address to unfold the contrasting error edge.
                  </p>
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
                      className="min-h-14 w-full border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-4 text-base text-[var(--fold-ink)]"
                    />
                  )}
                </FoldField>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <FoldButton
                      type="submit"
                      variant="primary"
                      data-testid="field-submit-btn"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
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
                      className="text-sm"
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
                      className="text-sm"
                    >
                      Fill valid
                    </FoldButton>
                  </div>

                  {submitted && (
                    <span
                      role="status"
                      data-testid="field-submitted-status"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--fold-accent)]"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Slip queued</span>
                    </span>
                  )}
                </div>
              </form>
            </Sheet>
          </div>

          <ReferencePanel
            spec={fieldSpec}
            open={fieldRef.open}
            hashId={fieldRef.hashId}
            panelId={fieldRef.panelId}
            anchorRef={fieldRef.anchorRef}
            onOpen={() => fieldRef.setOpen(true)}
            speed={speed}
          />
        </div>
      </section>

      {/* SCENE 08: FoldButton — Full-frame dyed block with ONE monumental button + quiet variant row */}
      <section id="fold-button" aria-labelledby="fold-button-title" className="frame scroll-mt-20">
        <div className="leaf leaf-3 flex min-w-0 flex-col justify-between gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[82svh] lg:px-14 lg:py-14">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[46ch] space-y-2">
              <h2
                id="fold-button-title"
                className="font-semibold tracking-[-0.035em]"
                style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
              >
                {buttonSpec.name}
              </h2>
              <p className="text-base opacity-90 sm:text-lg">{buttonSpec.summary}</p>
            </div>
            <ReferenceToggle
              specId={buttonSpec.id}
              open={buttonRef.open}
              panelId={buttonRef.panelId}
              onToggle={buttonRef.toggle}
            />
          </div>

          {/* One monumental button dominating the block, quiet variant row directly below */}
          <div
            data-demo-box="fold-button"
            className="mx-auto flex w-full max-w-[54rem] flex-col items-center gap-10 py-6"
          >
            <FoldButton
              variant="primary"
              size="lg"
              onPointerDown={() => setIsPressed(true)}
              onPointerUp={() => setIsPressed(false)}
              onPointerLeave={() => setIsPressed(false)}
              onClick={() => recordPress("Primary stamp")}
              data-testid="study-primary-button"
              className="min-h-20 w-full max-w-[26rem] justify-between px-10 text-xl sm:min-h-24 sm:text-2xl"
            >
              <span>Stamp paper</span>
              <CornerUpRight className="h-6 w-6 shrink-0" aria-hidden="true" />
            </FoldButton>

            <div className="flex flex-wrap items-center justify-center gap-3 border-t border-current/20 pt-8">
              <FoldButton variant="ink" onClick={() => recordPress("Ink")}>
                Ink
              </FoldButton>
              <FoldButton variant="secondary" onClick={() => recordPress("Secondary")}>
                Secondary
              </FoldButton>
              <FoldButton variant="ghost" onClick={() => recordPress("Ghost")}>
                Ghost
              </FoldButton>
              <FoldButton variant="secondary" size="sm" onClick={() => recordPress("Small")}>
                Small
              </FoldButton>
              <FoldButton variant="secondary" disabled>
                Disabled
              </FoldButton>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 text-sm opacity-85">
              <span>
                Last action:{" "}
                <strong data-testid="button-last-pressed" className="font-semibold">
                  {lastButtonLabel}
                </strong>
              </span>
              <span>
                Presses:{" "}
                <strong data-testid="button-press-count" className="font-semibold">
                  {pressCount} ({isPressed ? "down" : "rest"})
                </strong>
              </span>
            </div>
          </div>

          <ReferencePanel
            spec={buttonSpec}
            open={buttonRef.open}
            hashId={buttonRef.hashId}
            panelId={buttonRef.panelId}
            anchorRef={buttonRef.anchorRef}
            onOpen={() => buttonRef.setOpen(true)}
            speed={speed}
          />
        </div>
      </section>

      {/* SCENE 09: FoldSection — The entire dyed block tilts as it enters and settles flat */}
      <FoldSection
        id="fold-section"
        ariaLabelledBy="fold-section-title"
        maxAngle={10}
        speed={speed}
        onAngleChange={setSectionAngle}
        className="scroll-mt-20"
      >
        <div className="frame">
          <div
            data-demo-box="fold-section"
            className="leaf leaf-2 flex min-w-0 flex-col justify-between gap-10 px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[82svh] lg:px-14 lg:py-14"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-[46ch] space-y-2">
                <h2
                  id="fold-section-title"
                  className="font-semibold tracking-[-0.035em]"
                  style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
                >
                  {sectionSpec.name}
                </h2>
                <p className="text-base opacity-90 sm:text-lg">{sectionSpec.summary}</p>
              </div>
              <ReferenceToggle
                specId={sectionSpec.id}
                open={sectionRef.open}
                panelId={sectionRef.panelId}
                onToggle={sectionRef.toggle}
              />
            </div>

            <div className="my-auto max-w-4xl py-6">
              <p
                className="max-w-[22ch] font-semibold tracking-[-0.035em] text-balance"
                style={{ fontSize: "clamp(2rem, 4.4vw, 3.75rem)", lineHeight: 1.04 }}
              >
                Enters at ten degrees, settles flat on the page, and drops its transform at rest.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-current/25 pt-5 text-sm">
              <span className="opacity-85">Native scroll speed, flat under reduced motion.</span>
              <span className="font-mono font-medium tabular-nums">
                Tilt: <strong data-testid="section-angle-readout">{sectionAngle.toFixed(1)} deg</strong>
              </span>
            </div>

            <ReferencePanel
              spec={sectionSpec}
              open={sectionRef.open}
              hashId={sectionRef.hashId}
              panelId={sectionRef.panelId}
              anchorRef={sectionRef.anchorRef}
              onOpen={() => sectionRef.setOpen(true)}
              speed={speed}
            />
          </div>
        </div>
      </FoldSection>
    </>
  );
}
