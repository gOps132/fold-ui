import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanup,
  focus,
  key,
  pointer,
  React,
  render,
  setReducedMotion,
  wait,
} from "./helpers/dom.mjs";
import { FoldDirection } from "../registry/fold-ui/fold-direction/fold-direction.tsx";
import {
  FoldResizable,
  FoldResizableHandle,
  FoldResizablePanel,
  FoldResizablePanelGroup,
} from "../registry/fold-ui/fold-resizable/fold-resizable.tsx";

test.afterEach(() => {
  setReducedMotion(false);
  return cleanup();
});

test("FoldResizable exposes WAI-ARIA window splitter semantics and keyboard resizing", async () => {
  const seen = [];
  const container = await render(
    React.createElement(
      FoldResizablePanelGroup,
      { defaultLayout: [40, 60], onLayoutChange: (next) => seen.push(next) },
      React.createElement(FoldResizablePanel, { minSize: 20, maxSize: 80 }, "Left pane"),
      React.createElement(FoldResizableHandle, { label: "Resize panes" }),
      React.createElement(FoldResizablePanel, { minSize: 20, maxSize: 80 }, "Right pane"),
    ),
  );

  const handle = container.querySelector('[role="separator"]');
  assert.ok(handle);
  assert.equal(handle.getAttribute("aria-orientation"), "vertical");
  assert.equal(handle.getAttribute("aria-label"), "Resize panes");
  assert.equal(handle.getAttribute("aria-valuenow"), "40");
  assert.equal(handle.getAttribute("aria-valuemin"), "20");
  assert.equal(handle.getAttribute("aria-valuemax"), "80");
  const controlsId = handle.getAttribute("aria-controls");
  assert.ok(controlsId && document.getElementById(controlsId));

  await focus(handle);
  await key(handle, "ArrowRight");
  assert.equal(handle.getAttribute("aria-valuenow"), "45");

  await key(handle, "ArrowRight", { shiftKey: true });
  assert.equal(handle.getAttribute("aria-valuenow"), "60");

  await key(handle, "Home");
  assert.equal(handle.getAttribute("aria-valuenow"), "20");

  await key(handle, "End");
  assert.equal(handle.getAttribute("aria-valuenow"), "80");

  // Enter collapses to minSize then restores previous size
  await key(handle, "Enter");
  assert.equal(handle.getAttribute("aria-valuenow"), "20");
  await key(handle, "Enter");
  assert.equal(handle.getAttribute("aria-valuenow"), "80");
  assert.ok(seen.length >= 5);
});

test("FoldResizable supports 1:1 pointer drag in LTR and reverses horizontal axis in RTL", async () => {
  // LTR drag
  const ltr = await render(
    React.createElement(
      FoldDirection,
      { dir: "ltr" },
      React.createElement(
        FoldResizable,
        { defaultLayout: [50, 50] },
        React.createElement(FoldResizablePanel, { minSize: 15, maxSize: 85 }, "Start"),
        React.createElement(FoldResizableHandle),
        React.createElement(FoldResizablePanel, { minSize: 15, maxSize: 85 }, "End"),
      ),
    ),
  );
  const ltrGroup = ltr.querySelector('[data-fold-component="resizable"]');
  ltrGroup.dataset.testWidth = "400";
  const ltrHandle = ltr.querySelector('[role="separator"]');
  await pointer(ltrHandle, "pointerdown", { clientX: 200, pointerId: 1 });
  await pointer(window, "pointermove", { clientX: 280, pointerId: 1 });
  await pointer(window, "pointerup", { clientX: 280, pointerId: 1 });
  // +80px on 400px width => +20% => 70%
  assert.equal(ltrHandle.getAttribute("aria-valuenow"), "70");

  // RTL drag and keyboard
  const rtl = await render(
    React.createElement(
      FoldDirection,
      { dir: "rtl" },
      React.createElement(
        FoldResizable,
        { defaultLayout: [50, 50] },
        React.createElement(FoldResizablePanel, { minSize: 15, maxSize: 85 }, "البداية"),
        React.createElement(FoldResizableHandle),
        React.createElement(FoldResizablePanel, { minSize: 15, maxSize: 85 }, "النهاية"),
      ),
    ),
  );
  const rtlGroup = rtl.querySelector('[data-fold-component="resizable"]');
  rtlGroup.dataset.testWidth = "400";
  const rtlHandle = rtl.querySelector('[role="separator"]');
  // Dragging left (-80px) in RTL expands the inline-start (right) panel to 70%
  await pointer(rtlHandle, "pointerdown", { clientX: 200, pointerId: 2 });
  await pointer(window, "pointermove", { clientX: 120, pointerId: 2 });
  await pointer(window, "pointerup", { clientX: 120, pointerId: 2 });
  assert.equal(rtlHandle.getAttribute("aria-valuenow"), "70");

  // ArrowLeft in RTL grows the inline-start panel further
  await focus(rtlHandle);
  await key(rtlHandle, "ArrowLeft");
  assert.equal(rtlHandle.getAttribute("aria-valuenow"), "75");
});

test("FoldResizable supports vertical orientation, controlled layout, disabled state, reduced motion, and refs", async () => {
  setReducedMotion(true);
  const groupRef = React.createRef();
  const panelRef = React.createRef();
  const handleRef = React.createRef();

  function Controlled() {
    const [layout, setLayout] = React.useState([30, 70]);
    return React.createElement(
      FoldResizable,
      {
        ref: groupRef,
        orientation: "vertical",
        layout,
        onLayoutChange: setLayout,
        className: "custom-resize",
      },
      React.createElement(FoldResizablePanel, { ref: panelRef, minSize: 20 }, "Top"),
      React.createElement(FoldResizableHandle, { ref: handleRef }),
      React.createElement(FoldResizablePanel, { minSize: 20 }, "Bottom"),
    );
  }

  await render(React.createElement(Controlled));
  assert.ok(groupRef.current instanceof HTMLElement);
  assert.ok(panelRef.current instanceof HTMLElement);
  assert.ok(handleRef.current instanceof HTMLElement);
  assert.ok(groupRef.current.classList.contains("custom-resize"));
  assert.equal(handleRef.current.getAttribute("aria-orientation"), "horizontal");

  await focus(handleRef.current);
  await key(handleRef.current, "ArrowDown");
  assert.equal(handleRef.current.getAttribute("aria-valuenow"), "35");
  await wait(40);
  const seam = handleRef.current.querySelector(".fold-resize-seam");
  assert.equal(seam.style.transform, "");

  // Disabled blocks changes
  const disabledContainer = await render(
    React.createElement(
      FoldResizable,
      { disabled: true, defaultLayout: [50, 50] },
      React.createElement(FoldResizablePanel, null, "A"),
      React.createElement(FoldResizableHandle),
      React.createElement(FoldResizablePanel, null, "B"),
    ),
  );
  const disabledHandle = disabledContainer.querySelector('[role="separator"]');
  assert.equal(disabledHandle.getAttribute("aria-disabled"), "true");
  assert.equal(disabledHandle.getAttribute("tabindex"), "-1");
  await key(disabledHandle, "ArrowRight");
  assert.equal(disabledHandle.getAttribute("aria-valuenow"), "50");
});

test("FoldResizable stops following the pointer when it unmounts mid-drag", async () => {
  const seen = [];
  const container = await render(
    React.createElement(
      FoldResizablePanelGroup,
      { defaultLayout: [50, 50], onLayoutChange: (next) => seen.push(next) },
      React.createElement(FoldResizablePanel, null, "Left"),
      React.createElement(FoldResizableHandle, { label: "Resize" }),
      React.createElement(FoldResizablePanel, null, "Right"),
    ),
  );
  await pointer(container.querySelector('[role="separator"]'), "pointerdown", { clientX: 200, pointerId: 3 });
  await cleanup();
  await pointer(window, "pointermove", { clientX: 260, pointerId: 3 });
  assert.equal(seen.length, 0);
});
