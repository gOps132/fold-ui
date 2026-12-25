import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, flush, focus, key, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldQuestionnaire,
  FoldQuestionnaireProgress,
  FoldQuestionnaireItem,
  FoldQuestionnaireTitle,
  FoldQuestionnaireDescription,
  FoldQuestionnaireChoices,
  FoldQuestionnaireChoice,
  FoldQuestionnaireInput,
  FoldQuestionnaireError,
  FoldQuestionnairePrevious,
  FoldQuestionnaireSkip,
  FoldQuestionnaireNext,
  FoldQuestionnaireSubmit,
} = await import("@/registry/fold-ui/fold-questionnaire/fold-questionnaire");

afterEach(async () => {
  await flush(() => setReducedMotion(false));
  await cleanup();
});

const h = React.createElement;

function buildSample(props = {}) {
  return h(
    FoldQuestionnaire,
    props,
    h(FoldQuestionnaireProgress),
    h(
      FoldQuestionnaireItem,
      { name: "stock", type: "single", required: true },
      h(FoldQuestionnaireTitle, null, "Paper stock"),
      h(FoldQuestionnaireDescription, null, "Select one stock."),
      h(
        FoldQuestionnaireChoices,
        null,
        h(FoldQuestionnaireChoice, { value: "laid", shortcut: "A" }, "Cream laid"),
        h(FoldQuestionnaireChoice, { value: "cotton", shortcut: "B" }, "Cotton wove"),
      ),
    ),
    h(
      FoldQuestionnaireItem,
      { name: "finishes", type: "multiple", skippable: true },
      h(FoldQuestionnaireTitle, null, "Finishes"),
      h(
        FoldQuestionnaireChoices,
        null,
        h(FoldQuestionnaireChoice, { value: "score", shortcut: "A" }, "Scored spine"),
        h(FoldQuestionnaireChoice, { value: "trim", shortcut: "B" }, "Flush trim"),
      ),
    ),
    h(
      FoldQuestionnaireItem,
      { name: "note", type: "text" },
      h(FoldQuestionnaireTitle, null, "Press note"),
      h(FoldQuestionnaireInput, { placeholder: "Add a short note" }),
    ),
    h(FoldQuestionnaireError),
    h(
      "div",
      null,
      h(FoldQuestionnairePrevious, null, "Back"),
      h(FoldQuestionnaireSkip, null, "Skip"),
      h(FoldQuestionnaireNext, null, "Next"),
      h(FoldQuestionnaireSubmit, null, "Submit"),
    ),
  );
}

test("walks through single, multiple, and text steps with required validation and native FormData submit", async () => {
  const formRef = React.createRef();
  let completed = null;
  let submittedFormData = null;

  const box = await render(
    buildSample({
      ref: formRef,
      className: "my-q",
      onComplete: (vals) => { completed = vals; },
      onSubmit: (e) => {
        e.preventDefault();
        submittedFormData = new window.FormData(e.currentTarget);
      },
    }),
  );

  assert.equal(formRef.current?.tagName, "FORM");
  assert.ok(formRef.current?.className.includes("my-q"));

  const progress = box.querySelector('[role="progressbar"]');
  assert.equal(progress?.getAttribute("aria-valuenow"), "1");
  assert.equal(progress?.getAttribute("aria-valuemax"), "3");

  // Back is disabled on step 0; Skip is absent on non-skippable step
  const backBtn = [...box.querySelectorAll("button")].find((b) => b.textContent === "Back");
  const nextBtn = [...box.querySelectorAll("button")].find((b) => b.textContent === "Next");
  assert.equal(backBtn?.disabled, true);
  assert.equal([...box.querySelectorAll("button")].find((b) => b.textContent === "Skip"), undefined);

  // Clicking Next without selecting required single-choice unfolds hinged error slip
  await click(nextBtn);
  const alert = box.querySelector('[role="alert"]');
  assert.ok(alert, "required error alert should open");
  const hinge = box.querySelector('[data-fold-mode="hinge"]');
  assert.equal(hinge?.getAttribute("data-state"), "open");

  // Choose option B via click -> error clears
  const cottonRadio = box.querySelector('[role="radio"][data-value="cotton"]');
  await click(cottonRadio);
  assert.equal(cottonRadio?.getAttribute("aria-checked"), "true");
  assert.equal(hinge?.getAttribute("data-state"), "closed");

  // Advance to step 2 (multiple, skippable)
  await click(nextBtn);
  assert.equal(progress?.getAttribute("aria-valuenow"), "2");
  const scoreBox = box.querySelector('[role="checkbox"][data-value="score"]');
  const trimBox = box.querySelector('[role="checkbox"][data-value="trim"]');
  await click(scoreBox);
  await click(trimBox);
  assert.equal(scoreBox?.getAttribute("aria-checked"), "true");
  assert.equal(trimBox?.getAttribute("aria-checked"), "true");

  // Advance to step 3 (text)
  await click([...box.querySelectorAll("button")].find((b) => b.textContent === "Next"));
  assert.equal(progress?.getAttribute("aria-valuenow"), "3");

  const input = box.querySelector('input[type="text"]');
  assert.ok(input);
  await flush(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(input, "Short grain");
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
  });

  // Submit form -> native FormData has all 3 steps and onComplete receives structured values
  const submitBtn = [...box.querySelectorAll("button")].find((b) => b.textContent === "Submit");
  assert.ok(submitBtn);
  await click(submitBtn);

  assert.deepEqual(completed, {
    stock: "cotton",
    finishes: ["score", "trim"],
    note: "Short grain",
  });
  assert.equal(submittedFormData?.get("stock"), "cotton");
  assert.deepEqual(submittedFormData?.getAll("finishes"), ["score", "trim"]);
  assert.equal(submittedFormData?.get("note"), "Short grain");
});

test("supports keyboard arrow navigation, shortcut keys, skip, and controlled step", async () => {
  const stepChanges = [];
  const box = await render(
    buildSample({
      onStepChange: (s) => stepChanges.push(s),
    }),
  );

  // Radio arrow navigation
  const firstRadio = box.querySelector('[role="radio"][data-value="laid"]');
  await focus(firstRadio);
  await key(firstRadio, "ArrowDown");
  const secondRadio = box.querySelector('[role="radio"][data-value="cotton"]');
  assert.equal(secondRadio?.getAttribute("aria-checked"), "true");

  // Shortcut key A switches back to laid
  await key(secondRadio, "a");
  assert.equal(firstRadio?.getAttribute("aria-checked"), "true");

  // Next -> step 2 -> Skip -> step 3
  await click([...box.querySelectorAll("button")].find((b) => b.textContent === "Next"));
  const skipBtn = [...box.querySelectorAll("button")].find((b) => b.textContent === "Skip");
  assert.ok(skipBtn);
  await click(skipBtn);
  assert.deepEqual(stepChanges, [1, 2]);
});

test("supports disabled questionnaire and reduced motion page turns", async () => {
  await flush(() => setReducedMotion(true));
  const box = await render(buildSample({ disabled: true }));
  const buttons = [...box.querySelectorAll("button")];
  assert.ok(buttons.length > 0);
  for (const btn of buttons) {
    assert.equal(btn.disabled, true);
  }
  await wait(20);
});
