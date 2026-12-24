import test, { afterEach } from "node:test";
import { assertFocus, cleanup, click, focus, key, render, wait, React } from "./helpers/dom.mjs";
const { FoldDialog } = await import("@/registry/fold-ui/fold-dialog/fold-dialog");

afterEach(cleanup);
const h = React.createElement;

/** A dialog whose form swaps to a thank-you, moving initial focus elsewhere. */
function Order() {
  const [sent, setSent] = React.useState(false);
  const field = React.useRef(null);
  return h(
    FoldDialog,
    { title: "Order samples", trigger: h("button", { id: "open" }, "Open"), initialFocusRef: sent ? undefined : field },
    sent
      ? h("p", null, "Sent")
      : h("form", { onSubmit: (e) => { e.preventDefault(); setSent(true); } }, h("input", { ref: field }), h("button", { id: "send" }, "Send")),
  );
}

test("submitting a form inside the dialog then pressing Escape returns focus to the trigger", async () => {
  await render(h(Order));
  const trigger = document.getElementById("open");
  await focus(trigger);
  await click(trigger);
  await wait(40);
  await focus(document.getElementById("send"));
  await click(document.getElementById("send"));
  await wait(40);
  await key(document.activeElement, "Escape");
  await wait(40);
  assertFocus(trigger);
});
