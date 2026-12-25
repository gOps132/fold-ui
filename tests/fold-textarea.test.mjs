import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { blur, cleanup, focus, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";
const { FoldTextarea } = await import("@/registry/fold-ui/fold-textarea/fold-textarea");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

test("a textarea renders a native textarea with label, hint, error, ref and className", async () => {
  const ref = React.createRef();
  const box = await render(
    h(FoldTextarea, {
      ref,
      label: "Packing note",
      hint: "Keep it brief",
      error: "Note is required.",
      required: true,
      name: "note",
      className: "custom-ta",
      defaultValue: "Ship flat",
    }),
  );
  const ta = box.querySelector("textarea");
  assert.ok(ta);
  assert.equal(ref.current, ta);
  assert.ok(ta.className.includes("custom-ta"));
  assert.equal(ta.name, "note");
  assert.equal(ta.value, "Ship flat");
  assert.equal(ta.getAttribute("aria-invalid"), "true");
  const label = box.querySelector(`label[for="${ta.id}"]`);
  assert.ok(label);
  assert.ok(label.textContent.includes("Packing note"));
  const described = ta.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id).textContent);
  assert.deepEqual(described, ["Keep it brief", "Note is required."]);
  assert.equal(box.querySelector('[role="status"]').textContent, "Note is required.");
  const slip = box.querySelector(".fold-textarea-slip");
  assert.equal(slip.getAttribute("aria-hidden"), "true");
});

test("controlled and uncontrolled textarea values work and submit in a form", async () => {
  const seen = [];
  function Controlled() {
    const [val, setVal] = React.useState("Initial");
    return h(
      "form",
      null,
      h(FoldTextarea, {
        name: "msg",
        value: val,
        onChange: (e) => {
          seen.push(e.target.value);
          setVal(e.target.value);
        },
      }),
    );
  }
  const box = await render(h(Controlled));
  const form = box.querySelector("form");
  const ta = box.querySelector("textarea");
  assert.equal(new window.FormData(form).get("msg"), "Initial");
  await React.act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
    setter.call(ta, "Updated note");
    ta.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  assert.equal(ta.value, "Updated note");
  assert.equal(new window.FormData(form).get("msg"), "Updated note");
  assert.deepEqual(seen, ["Updated note"]);
});

test("disabled textarea disables the native control", async () => {
  const box = await render(h(FoldTextarea, { disabled: true, defaultValue: "Locked" }));
  const ta = box.querySelector("textarea");
  assert.equal(ta.disabled, true);
});

test("the focus dog-ear turns on focus and cross-fades under reduced motion", async () => {
  const box = await render(h(FoldTextarea, { "aria-label": "Notes" }));
  const ta = box.querySelector("textarea");
  const ear = box.querySelector("[data-fold-paper]");
  assert.ok(ear.closest('[aria-hidden="true"]'));
  await focus(ta);
  await wait(400);
  assert.match(ear.style.transform, /rotateY\(/);
  await blur(ta);
  await cleanup();

  setReducedMotion(true);
  const reduced = await render(h(FoldTextarea, { "aria-label": "Notes", error: "Too short" }));
  const reducedTa = reduced.querySelector("textarea");
  await focus(reducedTa);
  await wait(50);
  const reducedEar = reduced.querySelector("[data-fold-paper]");
  assert.equal(reducedEar.style.transform, "");
});
