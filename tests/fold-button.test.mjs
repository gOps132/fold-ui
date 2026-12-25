import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, render, wait, React } from "./helpers/dom.mjs";
const { FoldButton } = await import("@/registry/fold-ui/fold-button/fold-button");

afterEach(cleanup);
const h = React.createElement;

test("the other side of a button is drawn but not part of its name", async () => {
  let pressed = 0;
  const box = await render(h(FoldButton, { turned: "Ordered", onClick: () => pressed++ }, "Order samples"));
  const button = box.querySelector("button");
  const under = button.querySelector("[aria-hidden='true'].fold-btn-under");
  assert.equal(under.textContent, "Ordered");
  assert.equal(button.textContent.replace(under.textContent, ""), "Order samples");
  await click(button);
  assert.equal(pressed, 1, "under jsdom there is no layout to sweep across, so the press lands at once or after the sweep");
});

// jsdom has no layout, so say the button has a box: that is when a press turns the sheet first.
const form = async (props, fields = []) => {
  const seen = { submits: [], resets: 0, clicks: 0, outer: 0 };
  const box = await render(
    h("div", { onClick: () => seen.outer++ },
      h("form", {
        onSubmit: (e) => { e.preventDefault(); seen.submits.push([e.nativeEvent.submitter?.name, e.nativeEvent.submitter?.value]); },
        onReset: () => seen.resets++,
      },
        ...fields,
        h(FoldButton, { turned: "Sent", ...props, onClick: (e) => { seen.clicks++; props.onClick?.(e); } }, "Send"))),
  );
  const button = box.querySelector("button");
  button.getClientRects = () => [{}];
  return { box, button, seen };
};

test("a submit button with another side submits its form once, with its name and value", async () => {
  const { button, seen } = await form({ type: "submit", name: "plan", value: "pro" });
  await click(button);
  await wait(800);
  assert.deepEqual(seen.submits, [["plan", "pro"]]);
  assert.equal(seen.clicks, 1);
  assert.equal(seen.outer, 1, "the press reaches the page once");
});

test("pressing twice while the sheet turns still submits once", async () => {
  const { button, seen } = await form({ type: "submit" });
  await click(button);
  await click(button);
  await wait(800);
  assert.equal(seen.submits.length, 1);
  assert.equal(seen.clicks, 1);
});

test("an invalid form is not submitted, and says so at once", async () => {
  let invalid = 0;
  const { button, seen } = await form({ type: "submit" }, [h("input", { key: "i", required: true, onInvalid: () => invalid++ })]);
  await click(button);
  await wait(800);
  assert.equal(seen.submits.length, 0);
  assert.equal(invalid, 1);
  assert.equal(seen.clicks, 1);
});

test("preventDefault in onClick stops the submit", async () => {
  const { button, seen } = await form({ type: "submit", onClick: (e) => e.preventDefault() });
  await click(button);
  await wait(800);
  assert.equal(seen.clicks, 1);
  assert.equal(seen.submits.length, 0);
});

test("a reset button with another side resets its form once", async () => {
  const { box, button, seen } = await form({ type: "reset" }, [h("input", { key: "i", defaultValue: "a" })]);
  box.querySelector("input").value = "b";
  await click(button);
  await wait(800);
  assert.equal(seen.resets, 1);
  assert.equal(box.querySelector("input").value, "a");
});
