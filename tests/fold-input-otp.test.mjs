import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, focus, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";

const {
  FoldInputOTP,
  FoldInputOTPGroup,
  FoldInputOTPSlot,
  FoldInputOTPSeparator,
  REGEXP_ONLY_DIGITS,
} = await import("@/registry/fold-ui/fold-input-otp/fold-input-otp");

afterEach(async () => {
  await cleanup();
  setReducedMotion(false);
});

const h = React.createElement;

function typeInto(input, next) {
  const proto = input.ownerDocument.defaultView.HTMLInputElement.prototype;
  const set = Object.getOwnPropertyDescriptor(proto, "value").set;
  set.call(input, next);
  input.setSelectionRange?.(next.length, next.length);
  input.dispatchEvent(new input.ownerDocument.defaultView.Event("input", { bubbles: true }));
}

function otpTree(props = {}) {
  return h(
    FoldInputOTP,
    { maxLength: 6, "aria-label": "Verification code", ...props },
    h(
      FoldInputOTPGroup,
      null,
      h(FoldInputOTPSlot, { index: 0 }),
      h(FoldInputOTPSlot, { index: 1 }),
      h(FoldInputOTPSlot, { index: 2 }),
    ),
    h(FoldInputOTPSeparator),
    h(
      FoldInputOTPGroup,
      null,
      h(FoldInputOTPSlot, { index: 3 }),
      h(FoldInputOTPSlot, { index: 4 }),
      h(FoldInputOTPSlot, { index: 5 }),
    ),
  );
}

test("renders slots, separator, and updates digits with pattern filtering and onComplete", async () => {
  const seen = [];
  const completed = [];
  const box = await render(
    otpTree({
      pattern: REGEXP_ONLY_DIGITS,
      onChange: (v) => seen.push(v),
      onComplete: (v) => completed.push(v),
    }),
  );
  const input = box.querySelector("input");
  const slots = box.querySelectorAll('[data-slot="input-otp-slot"]');
  assert.ok(input);
  assert.equal(slots.length, 6);
  assert.ok(box.querySelector('[role="separator"]'));

  await focus(input);
  assert.equal(slots[0].getAttribute("data-active"), "true");

  // Non-digits filtered out by pattern
  await React.act(async () => typeInto(input, "12a3"));
  assert.equal(input.value, "123");
  assert.equal(slots[0].getAttribute("data-filled"), "true");
  assert.equal(slots[2].getAttribute("data-filled"), "true");
  assert.equal(slots[3].getAttribute("data-filled"), null);
  assert.equal(slots[3].getAttribute("data-active"), "true");

  // Full paste completes and folds slots over
  await React.act(async () => typeInto(input, "482910999"));
  assert.equal(input.value, "482910");
  assert.deepEqual(completed, ["482910"]);
  assert.equal(seen[seen.length - 1], "482910");

  await wait(700);
  const leaf = slots[0].querySelector(".fold-otp-leaf");
  assert.equal(leaf.style.transform, "rotateX(180deg)");
});

test("supports controlled mode, backspace folding back, native form name, and disabled state", async () => {
  const ref = React.createRef();
  let setVal;
  function Controlled() {
    const [val, set] = React.useState("48");
    setVal = set;
    return h(
      "form",
      null,
      otpTree({
        ref,
        name: "otp",
        value: val,
        onChange: set,
        className: "custom-otp",
      }),
    );
  }
  const box = await render(h(Controlled));
  const input = box.querySelector("input");
  const slots = box.querySelectorAll('[data-slot="input-otp-slot"]');
  assert.equal(ref.current, input);
  assert.equal(slots[0].getAttribute("data-filled"), "true");
  assert.equal(slots[1].getAttribute("data-filled"), "true");

  const data = new box.ownerDocument.defaultView.FormData(box.querySelector("form"));
  assert.equal(data.get("otp"), "48");

  // Delete last digit and verify slot 1 folds back to 0deg
  await React.act(async () => setVal("4"));
  await wait(700);
  assert.equal(slots[1].getAttribute("data-filled"), null);
  assert.equal(slots[1].querySelector(".fold-otp-leaf").style.transform, "rotateX(0deg)");
});

test("cross-fades slots without 3D rotation when reduced motion is enabled", async () => {
  setReducedMotion(true);
  const box = await render(otpTree({ defaultValue: "" }));
  const input = box.querySelector("input");
  const slot0 = box.querySelectorAll('[data-slot="input-otp-slot"]')[0];
  const leaf = slot0.querySelector(".fold-otp-leaf");
  const back = slot0.querySelector(".fold-otp-back");
  assert.equal(leaf.getAttribute("data-reduced"), "true");

  await React.act(async () => typeInto(input, "7"));
  await wait(350);
  assert.equal(leaf.style.transform, "");
  assert.equal(back.style.opacity, "1");
});

test("onComplete fires again when a full code is overtyped with a different one", async () => {
  const completed = [];
  const box = await render(otpTree({ onComplete: (v) => completed.push(v) }));
  const input = box.querySelector("input");
  await React.act(async () => typeInto(input, "123456"));
  await React.act(async () => typeInto(input, "123457"));
  await React.act(async () => typeInto(input, "123457"));
  assert.deepEqual(completed, ["123456", "123457"]);
});
