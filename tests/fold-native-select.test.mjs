import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const {
  FoldNativeSelect,
  FoldNativeSelectOption,
  FoldNativeSelectOptGroup,
} = await import("@/registry/fold-ui/fold-native-select/fold-native-select");

afterEach(async () => {
  await cleanup();
});

const h = React.createElement;

function changeSelect(select, next) {
  select.value = next;
  select.dispatchEvent(new select.ownerDocument.defaultView.Event("change", { bubbles: true }));
}

test("renders a real native select with options and optgroups", async () => {
  const box = await render(
    h(
      FoldNativeSelect,
      { name: "fibre", defaultValue: "gampi", "aria-label": "Paper fibre" },
      h(
        FoldNativeSelectOptGroup,
        { label: "Bast fibres" },
        h(FoldNativeSelectOption, { value: "kozo" }, "Kozo"),
        h(FoldNativeSelectOption, { value: "gampi" }, "Gampi"),
        h(FoldNativeSelectOption, { value: "mitsumata" }, "Mitsumata"),
      ),
    ),
  );
  const select = box.querySelector("select");
  assert.ok(select, "renders a native <select>");
  assert.equal(select.value, "gampi");
  assert.equal(select.getAttribute("data-slot"), "native-select");
  assert.equal(box.querySelectorAll("optgroup").length, 1);
  assert.equal(box.querySelectorAll("option").length, 3);
  const icon = box.querySelector(".fold-native-select-icon");
  assert.ok(icon);
  assert.equal(icon.getAttribute("aria-hidden"), "true");
});

test("supports controlled and uncontrolled value changes", async () => {
  const seen = [];
  function Controlled() {
    const [val, setVal] = React.useState("kozo");
    return h(
      FoldNativeSelect,
      {
        "aria-label": "Controlled fibre",
        value: val,
        onChange: (e) => {
          seen.push(e.target.value);
          setVal(e.target.value);
        },
      },
      h(FoldNativeSelectOption, { value: "kozo" }, "Kozo"),
      h(FoldNativeSelectOption, { value: "gampi" }, "Gampi"),
    );
  }
  const box = await render(
    h(
      "div",
      null,
      h(Controlled),
      h(
        FoldNativeSelect,
        { "aria-label": "Uncontrolled fibre", defaultValue: "kozo" },
        h(FoldNativeSelectOption, { value: "kozo" }, "Kozo"),
        h(FoldNativeSelectOption, { value: "mitsumata" }, "Mitsumata"),
      ),
    ),
  );
  const [ctrl, unctrl] = box.querySelectorAll("select");
  assert.equal(ctrl.value, "kozo");
  assert.equal(unctrl.value, "kozo");

  await React.act(async () => {
    changeSelect(ctrl, "gampi");
    changeSelect(unctrl, "mitsumata");
  });
  assert.equal(ctrl.value, "gampi");
  assert.deepEqual(seen, ["gampi"]);
  assert.equal(unctrl.value, "mitsumata");
});

test("forwards ref, className, disabled, aria-invalid, size, and submits in native form data", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      "form",
      null,
      h(
        FoldNativeSelect,
        {
          ref,
          name: "weight",
          defaultValue: "30",
          size: "sm",
          className: "custom-select",
          "aria-invalid": true,
          "aria-label": "Weight",
        },
        h(FoldNativeSelectOption, { value: "30" }, "30 gsm"),
        h(FoldNativeSelectOption, { value: "60" }, "60 gsm"),
      ),
      h(
        FoldNativeSelect,
        { name: "locked", defaultValue: "a", disabled: true, "aria-label": "Locked" },
        h(FoldNativeSelectOption, { value: "a" }, "A"),
      ),
    ),
  );
  const [first, second] = box.querySelectorAll("select");
  assert.equal(ref.current, first);
  assert.ok(first.className.includes("custom-select"));
  assert.equal(first.getAttribute("data-size"), "sm");
  assert.equal(first.getAttribute("aria-invalid"), "true");
  assert.equal(second.disabled, true);

  const data = new box.ownerDocument.defaultView.FormData(box.querySelector("form"));
  assert.equal(data.get("weight"), "30");
  assert.equal(data.get("locked"), null);
});
