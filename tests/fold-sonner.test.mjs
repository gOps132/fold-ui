import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  cleanup,
  click,
  flush,
  focus,
  key,
  pointer,
  render,
  setReducedMotion,
  wait,
  React,
} from "./helpers/dom.mjs";

const { FoldSonner, FoldToaster, toast } = await import(
  "@/registry/fold-ui/fold-sonner/fold-sonner"
);

afterEach(async () => {
  await cleanup();
  toast.clear();
  setReducedMotion(false);
});

const h = React.createElement;

test("renders imperative toast(), variants, description, and exposes FoldToaster alias", async () => {
  assert.equal(FoldToaster, FoldSonner);

  const ref = React.createRef();
  const box = await render(
    h(FoldSonner, { ref, className: "custom-sonner", position: "bottom-right", duration: Infinity }),
  );

  const region = box.querySelector('section[aria-label="Notifications"]');
  assert.ok(region);
  assert.equal(ref.current, region);
  assert.ok(region.classList.contains("custom-sonner"));
  assert.equal(region.getAttribute("data-position"), "bottom-right");

  let id1;
  let id2;
  await flush(() => {
    id1 = toast("Sheet saved", { description: "Kozo 30 gsm added to binder." });
    id2 = toast.error("Crease failed", { description: "Margin is too narrow." });
  });

  assert.equal(typeof id1, "string");
  assert.equal(typeof id2, "string");

  const items = region.querySelectorAll('[data-slot="sonner-toast"]');
  assert.equal(items.length, 2);

  // Latest toast is at front of stack
  const statusNodes = region.querySelectorAll('[role="status"]');
  const alertNodes = region.querySelectorAll('[role="alert"]');
  assert.equal(statusNodes.length, 1);
  assert.equal(alertNodes.length, 1);
  assert.ok(region.textContent.includes("Sheet saved"));
  assert.ok(region.textContent.includes("Kozo 30 gsm added to binder."));
  assert.ok(region.textContent.includes("Crease failed"));

  await flush(() => {
    toast.dismiss(id1);
  });
  await wait(30);
  // Closing toast transitions to closed state before unmount
  const remaining = Array.from(region.querySelectorAll('[data-slot="sonner-toast"]')).filter(
    (el) => el.getAttribute("data-state") === "open",
  );
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].getAttribute("data-variant"), "error");
});

test("supports hinged action, cancel, closeButton, Escape dismiss, and visibleToasts limit", async () => {
  const onAction = mock.fn();
  const onDismiss = mock.fn();

  const box = await render(
    h(FoldSonner, { visibleToasts: 2, closeButton: true, duration: Infinity }),
  );

  await flush(() => {
    toast("First note");
    toast("Second note");
    toast("Third note", {
      action: { label: "Undo", onClick: onAction },
      cancel: { label: "Keep" },
      onDismiss,
    });
  });

  const openSlips = box.querySelectorAll('[data-slot="sonner-toast"][data-state="open"]');
  assert.equal(openSlips.length, 2);
  assert.ok(box.textContent.includes("Third note"));
  assert.ok(box.textContent.includes("Second note"));
  assert.ok(!box.textContent.includes("First note"));

  const actionBtn = Array.from(box.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === "Undo",
  );
  assert.ok(actionBtn);
  await click(actionBtn);
  assert.equal(onAction.mock.calls.length, 1);
  assert.equal(onDismiss.mock.calls.length, 1);

  // Focus remaining open toast ("Second note") and press Escape to dismiss it
  const secondSlip = Array.from(
    box.querySelectorAll('[data-slot="sonner-toast"][data-state="open"]'),
  ).find((el) => el.textContent?.includes("Second note"));
  assert.ok(secondSlip);
  const closeBtn = secondSlip.querySelector('button[data-slot="sonner-close"]');
  assert.ok(closeBtn);
  await focus(closeBtn);
  await key(closeBtn, "Escape");
  assert.equal(secondSlip.getAttribute("data-state"), "closed");

  // Dismiss all remaining queued toasts
  await flush(() => {
    toast.dismiss();
  });
  const openAfterDismissAll = box.querySelectorAll('[data-slot="sonner-toast"][data-state="open"]');
  assert.equal(openAfterDismissAll.length, 0);
});

test("toast.promise updates loading toast to success or error without unhandled rejections", async () => {
  const box = await render(h(FoldSonner, { duration: Infinity }));

  let resolveOk;
  const okPromise = new Promise((res) => {
    resolveOk = res;
  });

  await flush(() => {
    toast.promise(okPromise, {
      loading: "Trimming sheets...",
      success: (val) => `Trimmed ${val} sheets`,
      error: "Trim failed",
    });
  });

  assert.ok(box.textContent.includes("Trimming sheets..."));
  const loadingSlip = box.querySelector('[data-slot="sonner-toast"]');
  assert.equal(loadingSlip?.getAttribute("data-variant"), "loading");

  await flush(async () => {
    resolveOk(12);
    await okPromise;
  });
  await wait(20);

  assert.ok(box.textContent.includes("Trimmed 12 sheets"));
  const okSlip = box.querySelector('[data-slot="sonner-toast"][data-state="open"]');
  assert.equal(okSlip?.getAttribute("data-variant"), "success");

  let rejectErr;
  const errPromise = new Promise((_, rej) => {
    rejectErr = rej;
  });

  await flush(() => {
    toast.promise(errPromise, {
      loading: "Binding...",
      success: "Bound",
      error: (err) => `Error: ${err.message}`,
    });
  });

  await flush(async () => {
    rejectErr(new Error("out of glue"));
    await errPromise.catch(() => {});
  });
  await wait(20);

  assert.ok(box.textContent.includes("Error: out of glue"));
});

test("auto-dismisses after duration, pauses on hover, respects disabled and reduced motion", async () => {
  setReducedMotion(true);
  const onAutoClose = mock.fn();

  const box = await render(h(FoldSonner, { duration: 120 }));
  await flush(() => {
    toast("Quick slip", { onAutoClose });
  });

  const slip = box.querySelector('[data-slot="sonner-toast"]');
  assert.ok(slip);
  assert.ok(slip.style.transition.includes("180ms"));

  // Hover pauses auto-dismiss
  await pointer(slip, "pointerover");
  await wait(160);
  assert.equal(onAutoClose.mock.calls.length, 0);

  // Leave resumes and auto-dismisses
  await pointer(slip, "pointerout");
  await wait(220);
  assert.equal(onAutoClose.mock.calls.length, 1);

  // Disabled toaster renders no toasts
  await cleanup();
  const disabledBox = await render(h(FoldSonner, { disabled: true, duration: Infinity }));
  await flush(() => {
    toast("Blocked note");
  });
  assert.equal(disabledBox.querySelectorAll('[data-slot="sonner-toast"]').length, 0);
});
