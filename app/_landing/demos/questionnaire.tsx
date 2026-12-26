"use client";

import * as React from "react";
import {
  FoldQuestionnaire,
  FoldQuestionnaireChoice,
  FoldQuestionnaireChoices,
  FoldQuestionnaireDescription,
  FoldQuestionnaireError,
  FoldQuestionnaireInput,
  FoldQuestionnaireItem,
  FoldQuestionnaireNext,
  FoldQuestionnairePrevious,
  FoldQuestionnaireProgress,
  FoldQuestionnaireSkip,
  FoldQuestionnaireSubmit,
  FoldQuestionnaireTitle,
  type FoldQuestionnaireValues,
} from "@/registry/fold-ui/fold-questionnaire/fold-questionnaire";

export default function Demo() {
  const [result, setResult] = React.useState<FoldQuestionnaireValues | null>(null);
  const [step, setStep] = React.useState(0);
  const [values, setValues] = React.useState<FoldQuestionnaireValues>({});

  const reset = () => {
    setResult(null);
    setValues({});
    setStep(0);
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3">
      <FoldQuestionnaire
        step={step}
        onStepChange={setStep}
        values={values}
        onValuesChange={setValues}
        onComplete={(vals) => setResult(vals)}
        onSubmit={(e) => e.preventDefault()}
      >
        <FoldQuestionnaireProgress />

        <FoldQuestionnaireItem name="stock" type="single" required>
          <FoldQuestionnaireTitle>Which paper stock?</FoldQuestionnaireTitle>
          <FoldQuestionnaireDescription>
            Press A, B, or C, or use the arrow keys.
          </FoldQuestionnaireDescription>
          <FoldQuestionnaireChoices>
            <FoldQuestionnaireChoice value="90gsm-laid" shortcut="A">
              90 gsm cream laid
            </FoldQuestionnaireChoice>
            <FoldQuestionnaireChoice value="115gsm-cotton" shortcut="B">
              115 gsm cotton wove
            </FoldQuestionnaireChoice>
            <FoldQuestionnaireChoice value="130gsm-natural" shortcut="C">
              130 gsm uncoated natural
            </FoldQuestionnaireChoice>
          </FoldQuestionnaireChoices>
        </FoldQuestionnaireItem>

        <FoldQuestionnaireItem name="finishes" type="multiple" skippable>
          <FoldQuestionnaireTitle>Add finishing steps?</FoldQuestionnaireTitle>
          <FoldQuestionnaireDescription>
            Select any combination or skip this step.
          </FoldQuestionnaireDescription>
          <FoldQuestionnaireChoices>
            <FoldQuestionnaireChoice value="score" shortcut="A">
              Score spine before fold
            </FoldQuestionnaireChoice>
            <FoldQuestionnaireChoice value="trim" shortcut="B">
              Flush three-edge trim
            </FoldQuestionnaireChoice>
          </FoldQuestionnaireChoices>
        </FoldQuestionnaireItem>

        <FoldQuestionnaireItem name="note" type="text">
          <FoldQuestionnaireTitle>Press note</FoldQuestionnaireTitle>
          <FoldQuestionnaireDescription>
            Short instruction for the bindery.
          </FoldQuestionnaireDescription>
          <FoldQuestionnaireInput placeholder="Short-grain A5, flat pack" />
        </FoldQuestionnaireItem>

        <FoldQuestionnaireError />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--fold-rule)] pt-3">
          <FoldQuestionnairePrevious>Back</FoldQuestionnairePrevious>
          <div className="flex items-center gap-2">
            <FoldQuestionnaireSkip>Skip</FoldQuestionnaireSkip>
            <FoldQuestionnaireNext>Next</FoldQuestionnaireNext>
            <FoldQuestionnaireSubmit>Send</FoldQuestionnaireSubmit>
          </div>
        </div>
      </FoldQuestionnaire>

      {result && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border border-[var(--fold-ink)] bg-[var(--fold-stage)] px-3.5 py-2.5 text-[0.9375rem] text-[var(--fold-ink)]"
        >
          <span>
            Recorded: {String(result.stock ?? "none")}
            {Array.isArray(result.finishes) && result.finishes.length > 0
              ? ` · ${result.finishes.join(", ")}`
              : ""}
            {result.note ? ` · ${String(result.note)}` : ""}
          </span>
          <button
            type="button"
            onClick={reset}
            className="min-h-11 px-2 font-medium underline underline-offset-4"
          >
            Start over
          </button>
        </div>
      )}
    </div>
  );
}
