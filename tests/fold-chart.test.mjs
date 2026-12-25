import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, focus, key, render, setReducedMotion, React } from "./helpers/dom.mjs";

const { FoldChart } = await import("@/registry/fold-ui/fold-chart/fold-chart");

afterEach(async () => {
  setReducedMotion(false);
  await cleanup();
});
const h = React.createElement;

const SAMPLE_DATA = [
  { label: "Jan", sheets: 120, proofs: 85, target: 100 },
  { label: "Feb", sheets: 180, proofs: 110, target: 140 },
  { label: "Mar", sheets: 150, proofs: 130, target: 155 },
  { label: "Apr", sheets: 210, proofs: 165, target: 180 },
];

const SAMPLE_SERIES = [
  { key: "sheets", label: "Sheets", type: "bar" },
  { key: "proofs", label: "Proofs", type: "bar" },
  { key: "target", label: "Target", type: "line" },
];

test("renders bars, folded SVG line, and a real accessible data table with ref and className", async () => {
  const ref = React.createRef();
  const box = await render(
    h(FoldChart, {
      ref,
      title: "Monthly output",
      data: SAMPLE_DATA,
      series: SAMPLE_SERIES,
      className: "custom-chart",
    }),
  );

  const root = box.querySelector('[data-slot="chart"]');
  assert.equal(ref.current, root);
  assert.ok(root.classList.contains("fold-chart"));
  assert.ok(root.classList.contains("custom-chart"));

  // Bars rendered for both bar series across 4 categories.
  const bars = box.querySelectorAll('[data-slot="chart-bar"]');
  assert.equal(bars.length, 8);

  // Line rendered in SVG without external chart libraries.
  const line = box.querySelector('svg [data-slot="chart-line"]');
  assert.ok(line);
  const points = box.querySelectorAll('svg [data-slot="chart-point"]');
  assert.equal(points.length, 4);

  // Real semantic data table for screen readers.
  const table = box.querySelector("table");
  assert.ok(table);
  assert.equal(table.querySelector("caption").textContent, "Monthly output");
  const headers = [...table.querySelectorAll("thead th")].map((th) => th.textContent);
  assert.deepEqual(headers, ["Category", "Sheets", "Proofs", "Target"]);
  const rows = table.querySelectorAll("tbody tr");
  assert.equal(rows.length, 4);
  assert.equal(rows[0].querySelector('th[scope="row"]').textContent, "Jan");
  assert.deepEqual(
    [...rows[0].querySelectorAll("td")].map((td) => td.textContent),
    ["120", "85", "100"],
  );
});

test("supports keyboard navigation across columns and updates the active readout", async () => {
  const selected = [];
  const box = await render(
    h(FoldChart, {
      title: "Press runs",
      data: SAMPLE_DATA,
      series: SAMPLE_SERIES,
      defaultActiveIndex: 0,
      onActiveIndexChange: (i) => selected.push(i),
    }),
  );

  const triggers = [...box.querySelectorAll('button[data-slot="chart-column"]')];
  assert.equal(triggers.length, 4);
  assert.equal(triggers[0].getAttribute("aria-pressed"), "true");
  assert.equal(triggers[0].tabIndex, 0);
  assert.equal(triggers[1].tabIndex, -1);

  await focus(triggers[0]);
  await key(triggers[0], "ArrowRight");
  assert.equal(triggers[1].getAttribute("aria-pressed"), "true");
  assert.equal(document.activeElement, triggers[1]);

  await key(triggers[1], "End");
  assert.equal(triggers[3].getAttribute("aria-pressed"), "true");
  assert.equal(document.activeElement, triggers[3]);

  await key(triggers[3], "Home");
  assert.equal(triggers[0].getAttribute("aria-pressed"), "true");
  assert.equal(document.activeElement, triggers[0]);

  assert.deepEqual(selected, [1, 3, 0]);
  const readout = box.querySelector('[data-slot="chart-readout"]');
  assert.ok(readout.textContent.includes("Jan"));
  assert.ok(readout.textContent.includes("120"));
});

test("legend buttons fold series down and back up, and disabled locks interaction", async () => {
  const hiddenChanges = [];
  const box = await render(
    h(FoldChart, {
      title: "Output",
      data: SAMPLE_DATA,
      series: SAMPLE_SERIES,
      onHiddenSeriesChange: (next) => hiddenChanges.push(next),
    }),
  );

  const legendButtons = [...box.querySelectorAll('button[data-slot="chart-legend-item"]')];
  assert.equal(legendButtons.length, 3);
  assert.equal(legendButtons[0].getAttribute("aria-pressed"), "true");

  await click(legendButtons[0]);
  assert.equal(legendButtons[0].getAttribute("aria-pressed"), "false");
  assert.deepEqual(hiddenChanges, [["sheets"]]);

  const sheetsBar = box.querySelector('[data-slot="chart-bar"][data-series="sheets"]');
  assert.equal(sheetsBar.getAttribute("data-hidden"), "true");

  await click(legendButtons[0]);
  assert.equal(legendButtons[0].getAttribute("aria-pressed"), "true");
  assert.equal(sheetsBar.getAttribute("data-hidden"), "false");

  await cleanup();

  // Disabled state and reduced motion
  setReducedMotion(true);
  const disabledChanges = [];
  const disabledBox = await render(
    h(FoldChart, {
      title: "Locked",
      data: SAMPLE_DATA,
      series: SAMPLE_SERIES,
      disabled: true,
      onHiddenSeriesChange: (next) => disabledChanges.push(next),
      onActiveIndexChange: (i) => disabledChanges.push(i),
    }),
  );
  const lockedBtn = disabledBox.querySelector('button[data-slot="chart-legend-item"]');
  assert.equal(lockedBtn.disabled, true);
  await click(lockedBtn);
  assert.deepEqual(disabledChanges, []);
});
