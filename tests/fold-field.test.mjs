import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";
const { FoldField } = await import("@/registry/fold-ui/fold-field/fold-field");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;
const field = (props) => h(FoldField, { label: "Email", ...props, children: (aria) => h("input", aria) });

test("a field labels its input and describes it with the hint and the error", async () => {
  const box = await render(field({ hint: "Once", error: "Enter an email.", required: true }));
  const input = box.querySelector("input");
  const byId = (id) => box.ownerDocument.getElementById(id);
  assert.equal(box.querySelector(`label[for="${input.id}"]`).textContent.replace("*", ""), "Email");
  assert.equal(input.getAttribute("aria-invalid"), "true");
  assert.deepEqual(input.getAttribute("aria-describedby").split(" ").map((id) => byId(id).textContent), ["Once", "Enter an email."]);
});

test("the error is announced once, and the paper slip is for the eyes only", async () => {
  const box = await render(field({ error: "Enter an email." }));
  assert.equal(box.querySelector('[role="status"]').textContent, "Enter an email.");
  const slip = box.querySelector(".fold-field-slip");
  assert.equal(slip.getAttribute("aria-hidden"), "true");
  assert.equal(slip.textContent, "Enter an email.");
});

test("the slip keeps its words while it folds away", async () => {
  let set;
  function Form() {
    const [error, setError] = React.useState("Enter an email.");
    set = setError;
    return field({ error });
  }
  const box = await render(h(Form));
  await React.act(async () => set(undefined));
  assert.equal(box.querySelector('[role="status"]').textContent, "");
  assert.equal(box.querySelector(".fold-field-slip").textContent, "Enter an email.");
});

test("the end of the strip turns as the answer fills in, and only when asked for", async () => {
  const plain = await render(field({}));
  assert.equal(plain.querySelector(".fold-field-tail"), null);
  await cleanup();
  const box = await render(field({ progress: 1 }));
  const tail = box.querySelector(".fold-field-tail");
  assert.ok(tail.closest('[aria-hidden="true"]'));
  await wait(900);
  assert.equal(tail.style.transform, "rotateY(-180deg)");
});
