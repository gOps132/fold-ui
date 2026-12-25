import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, click, React, render } from "./helpers/dom.mjs";
import {
  FoldDirection,
  FoldDirectionProvider,
  useDirection,
  useFoldDirection,
  useFoldDirectionControl,
} from "../registry/fold-ui/fold-direction/fold-direction.tsx";

test.afterEach(cleanup);

function Probe({ label = "dir" }) {
  const dir = useDirection();
  const foldDir = useFoldDirection();
  return React.createElement("output", { "data-probe": label }, `${dir}:${foldDir}`);
}

test("FoldDirection defaults to ltr and exposes direction via useDirection and useFoldDirection", async () => {
  const container = await render(
    React.createElement(FoldDirection, null, React.createElement(Probe)),
  );
  const root = container.querySelector('[data-fold-component="direction"]');
  assert.ok(root);
  assert.equal(root.getAttribute("dir"), "ltr");
  assert.equal(root.getAttribute("data-dir"), "ltr");
  assert.equal(container.querySelector("output")?.textContent, "ltr:ltr");
});

test("FoldDirection supports rtl via dir and direction props and nests cleanly", async () => {
  const container = await render(
    React.createElement(
      FoldDirectionProvider,
      { dir: "rtl" },
      React.createElement(Probe, { label: "outer" }),
      React.createElement(
        FoldDirection,
        { direction: "ltr" },
        React.createElement(Probe, { label: "inner" }),
      ),
    ),
  );
  assert.equal(container.querySelector('[data-probe="outer"]')?.textContent, "rtl:rtl");
  assert.equal(container.querySelector('[data-probe="inner"]')?.textContent, "ltr:ltr");
});

test("FoldDirection supports uncontrolled toggling and controlled onDirChange", async () => {
  function Uncontrolled() {
    const { dir, toggleDir } = useFoldDirectionControl();
    return React.createElement(
      "button",
      { type: "button", onClick: toggleDir },
      dir,
    );
  }

  const container = await render(
    React.createElement(FoldDirection, { defaultDir: "ltr" }, React.createElement(Uncontrolled)),
  );
  const btn = container.querySelector("button");
  assert.equal(btn.textContent, "ltr");
  await click(btn);
  assert.equal(btn.textContent, "rtl");
  assert.equal(
    container.querySelector('[data-fold-component="direction"]')?.getAttribute("dir"),
    "rtl",
  );

  // Controlled
  const seen = [];
  function Controlled() {
    const [dir, setDir] = React.useState("rtl");
    return React.createElement(
      FoldDirection,
      {
        dir,
        onDirChange: (next) => {
          seen.push(next);
          setDir(next);
        },
      },
      React.createElement(Uncontrolled),
    );
  }
  const second = await render(React.createElement(Controlled));
  const btn2 = second.querySelector("button");
  assert.equal(btn2.textContent, "rtl");
  await click(btn2);
  assert.deepEqual(seen, ["ltr"]);
  assert.equal(btn2.textContent, "ltr");
});

test("FoldDirection disabled blocks direction changes and passes className and ref through", async () => {
  const ref = React.createRef();
  function Toggle() {
    const { dir, toggleDir } = useFoldDirectionControl();
    return React.createElement("button", { type: "button", onClick: toggleDir }, dir);
  }

  const container = await render(
    React.createElement(
      FoldDirection,
      { ref, defaultDir: "rtl", disabled: true, className: "custom-dir" },
      React.createElement(Toggle),
    ),
  );
  assert.ok(ref.current instanceof HTMLElement);
  assert.ok(ref.current.classList.contains("custom-dir"));
  assert.equal(ref.current.getAttribute("data-disabled"), "true");
  await click(container.querySelector("button"));
  assert.equal(ref.current.getAttribute("dir"), "rtl");
});
