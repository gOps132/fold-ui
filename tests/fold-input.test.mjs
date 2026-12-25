import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const { FoldInput } = await import("@/registry/fold-ui/fold-input/fold-input");

afterEach(async () => {
  await cleanup();
});

const h = React.createElement;

function setInputValue(input, next) {
  const proto = input.ownerDocument.defaultView.HTMLInputElement.prototype;
  const set = Object.getOwnPropertyDescriptor(proto, "value").set;
  set.call(input, next);
  input.dispatchEvent(new input.ownerDocument.defaultView.Event("input", { bubbles: true }));
}

test("renders a plain native input without a label wrapper", async () => {
  const box = await render(
    h(FoldInput, { name: "paper", type: "text", placeholder: "Kozo 30 gsm", "aria-label": "Paper" }),
  );
  assert.equal(box.querySelector("label"), null);
  const input = box.querySelector("input");
  assert.ok(input);
  assert.equal(input.tagName, "INPUT");
  assert.equal(input.getAttribute("data-slot"), "input");
  assert.equal(input.name, "paper");
  assert.equal(input.placeholder, "Kozo 30 gsm");
});

test("supports controlled and uncontrolled value updates", async () => {
  const seen = [];
  function Controlled() {
    const [val, setVal] = React.useState("Gampi");
    return h(FoldInput, {
      "aria-label": "Controlled",
      value: val,
      onChange: (e) => {
        seen.push(e.target.value);
        setVal(e.target.value);
      },
    });
  }
  const box = await render(
    h("div", null, h(Controlled), h(FoldInput, { "aria-label": "Uncontrolled", defaultValue: "Kozo" })),
  );
  const [ctrl, unctrl] = box.querySelectorAll("input");
  assert.equal(ctrl.value, "Gampi");
  assert.equal(unctrl.value, "Kozo");

  await React.act(async () => {
    setInputValue(ctrl, "Mitsumata");
    setInputValue(unctrl, "Washi");
  });
  assert.equal(ctrl.value, "Mitsumata");
  assert.deepEqual(seen, ["Mitsumata"]);
  assert.equal(unctrl.value, "Washi");
});

test("forwards ref, className, disabled, aria-invalid, and submits in native form data", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      "form",
      null,
      h(FoldInput, {
        ref,
        name: "code",
        defaultValue: "KZ-10",
        className: "extra-input",
        "aria-invalid": true,
        "aria-label": "Code",
      }),
      h(FoldInput, { name: "locked", defaultValue: "No", disabled: true, "aria-label": "Locked" }),
    ),
  );
  const [first, second] = box.querySelectorAll("input");
  assert.equal(ref.current, first);
  assert.ok(first.className.includes("fold-input"));
  assert.ok(first.className.includes("extra-input"));
  assert.equal(first.getAttribute("aria-invalid"), "true");
  assert.equal(second.disabled, true);

  const form = box.querySelector("form");
  const data = new box.ownerDocument.defaultView.FormData(form);
  assert.equal(data.get("code"), "KZ-10");
  assert.equal(data.get("locked"), null);
});
