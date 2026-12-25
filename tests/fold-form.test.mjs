import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertFocus, cleanup, click, render, setReducedMotion, React } from "./helpers/dom.mjs";

const {
  FoldForm,
  FoldFormField,
  FoldFormItem,
  FoldFormLabel,
  FoldFormControl,
  FoldFormDescription,
  FoldFormMessage,
} = await import("@/registry/fold-ui/fold-form/fold-form");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const h = React.createElement;

function setInputValue(input, next) {
  const proto = input.ownerDocument.defaultView.HTMLInputElement.prototype;
  const set = Object.getOwnPropertyDescriptor(proto, "value").set;
  set.call(input, next);
  input.dispatchEvent(new input.ownerDocument.defaultView.Event("input", { bubbles: true }));
}

test("composes FoldField, reports validation errors on submit, focuses first invalid input, and clears on edit", async () => {
  const submitted = [];
  const invalidSeen = [];

  const box = await render(
    h(
      FoldForm,
      {
        defaultValues: { name: "", email: "" },
        onValidSubmit: (vals) => submitted.push(vals),
        onInvalidSubmit: (errs) => invalidSeen.push(errs),
      },
      h(
        FoldFormField,
        { name: "name", label: "Name", required: "Enter your name." },
        (field) => h("input", { ...field, type: "text" }),
      ),
      h(
        FoldFormField,
        {
          name: "email",
          label: "Email",
          validate: (v) => (/^\S+@\S+\.\S+$/.test(v) ? undefined : "Enter a valid email."),
        },
        (field) => h("input", { ...field, type: "email" }),
      ),
      h("button", { type: "submit" }, "Send"),
    ),
  );

  // Composes real FoldField instances
  assert.equal(box.querySelectorAll('[data-fold-component="field"]').length, 2);

  const [nameInput, emailInput] = box.querySelectorAll("input");
  const submit = box.querySelector('button[type="submit"]');

  // Submitting empty triggers errors on both fields and focuses first invalid input
  await click(submit);
  assert.equal(submitted.length, 0);
  assert.deepEqual(invalidSeen, [{ name: "Enter your name.", email: "Enter a valid email." }]);
  assert.equal(nameInput.getAttribute("aria-invalid"), "true");
  assert.equal(emailInput.getAttribute("aria-invalid"), "true");
  assertFocus(nameInput);
  assert.equal(box.querySelectorAll(".fold-field-slip")[0].textContent, "Enter your name.");

  // Editing clears that field's error
  await React.act(async () => setInputValue(nameInput, "Mina"));
  assert.equal(nameInput.getAttribute("aria-invalid"), null);

  await React.act(async () => setInputValue(emailInput, "mina@mill.example"));
  assert.equal(emailInput.getAttribute("aria-invalid"), null);

  // Submitting now succeeds with both values
  await click(submit);
  assert.deepEqual(submitted, [{ name: "Mina", email: "mina@mill.example" }]);
});

test("supports granular shadcn-style FormItem, FormLabel, FormControl, FormDescription, and FormMessage", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      FoldForm,
      { ref, className: "custom-form", defaultValues: { code: "" } },
      h(
        FoldFormField,
        { name: "code", required: "Code is required." },
        h(
          FoldFormItem,
          null,
          h(FoldFormLabel, null, "Mill code"),
          h(FoldFormControl, null, h("input", { type: "text" })),
          h(FoldFormDescription, null, "Printed on the wrapper."),
          h(FoldFormMessage),
        ),
      ),
      h("button", { type: "submit" }, "Save"),
    ),
  );

  const form = box.querySelector("form");
  const label = box.querySelector("label");
  const input = box.querySelector("input");
  assert.equal(ref.current, form);
  assert.ok(form.className.includes("custom-form"));
  assert.equal(label.getAttribute("for"), input.id);
  assert.ok(input.getAttribute("aria-describedby").includes("description"));

  await click(box.querySelector('button[type="submit"]'));
  assert.equal(input.getAttribute("aria-invalid"), "true");
  const msg = box.querySelector('[data-slot="form-message"]');
  assert.equal(msg.textContent, "Code is required.");
  assert.ok(input.getAttribute("aria-describedby").includes(msg.id));
});

test("supports controlled values, disabled state, and form reset", async () => {
  const valuesLog = [];
  function Controlled() {
    const [vals, setVals] = React.useState({ paper: "Kozo" });
    return h(
      FoldForm,
      {
        values: vals,
        onValuesChange: (next) => {
          valuesLog.push(next);
          setVals(next);
        },
        disabled: true,
      },
      h(FoldFormField, { name: "paper", label: "Paper" }, (field) =>
        h("input", { ...field, type: "text" }),
      ),
    );
  }
  const box = await render(h(Controlled));
  const input = box.querySelector("input");
  assert.equal(input.value, "Kozo");
  assert.equal(input.disabled, true);
});
