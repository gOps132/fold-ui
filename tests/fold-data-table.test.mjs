import assert from "node:assert/strict";
import test from "node:test";
import { assertFocus, cleanup, click, flush, React, render, window } from "./helpers/dom.mjs";

const { FoldDataTable } = await import("../registry/fold-ui/fold-data-table/fold-data-table.tsx");

test.afterEach(cleanup);
const h = React.createElement;

const SHEETS = [
  { id: "kozo", paper: "Kozo", sheets: 24 },
  { id: "gampi", paper: "Gampi", sheets: 40 },
  { id: "mitsumata", paper: "Mitsumata", sheets: 9 },
  { id: "kraft", paper: "Kraft", sheets: 12 },
  { id: "washi", paper: "Washi", sheets: 100 },
];
const COLUMNS = [
  { accessorKey: "paper", header: "Paper" },
  { accessorKey: "sheets", header: "Sheets", meta: { align: "end" } },
];
const mount = (props) =>
  render(
    h(FoldDataTable, {
      label: "Paper stock",
      columns: COLUMNS,
      data: SHEETS,
      getRowId: (row) => row.id,
      rowLabel: (row) => row.paper,
      filterColumn: "paper",
      filterLabel: "Filter papers",
      pageSize: 3,
      ...props,
    }),
  );

const papers = (box) => [...box.querySelectorAll("tbody tr")].map((tr) => (tr.querySelector("td:nth-child(2)") ?? tr.querySelector("td"))?.textContent);
const button = (box, name) =>
  [...box.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);

test("data table shows one page of rows and turns to the next and back", async () => {
  const box = await mount();
  assert.deepEqual(papers(box), ["Kozo", "Gampi", "Mitsumata"]);
  assert.equal(button(box, "Go to previous page").disabled, true);
  await click(button(box, "Go to next page"));
  assert.deepEqual(papers(box), ["Kraft", "Washi"]);
  assert.equal(button(box, "Page 2").getAttribute("aria-current"), "page");
  await click(button(box, "Page 1"));
  assert.deepEqual(papers(box), ["Kozo", "Gampi", "Mitsumata"]);
});

test("a column header button sorts ascending, then descending, and says so", async () => {
  const box = await mount();
  const header = () => [...box.querySelectorAll("th")].find((th) => th.textContent === "Sheets");
  assert.equal(header().getAttribute("aria-sort"), null);
  await click(header().querySelector("button"));
  assert.deepEqual(papers(box), ["Mitsumata", "Kraft", "Kozo"]);
  assert.equal(header().getAttribute("aria-sort"), "ascending");
  await click(header().querySelector("button"));
  assert.deepEqual(papers(box), ["Washi", "Gampi", "Kozo"]);
  assert.equal(header().getAttribute("aria-sort"), "descending");
});

const type = (input, value) =>
  flush(() => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });

test("the text filter narrows the rows from page one and says when nothing matches", async () => {
  const box = await mount();
  const input = box.querySelector('input[aria-label="Filter papers"]');
  await click(button(box, "Go to next page"));
  await type(input, "KO");
  assert.deepEqual(papers(box), ["Kozo"]);
  await type(input, "vellum");
  assert.deepEqual(papers(box), ["No results."]);
});

test("rows can be selected one at a time or a page at a time, and the count follows", async () => {
  const seen = [];
  const box = await mount({ onSelectionChange: (rows) => seen.push(rows.map((r) => r.id)) });
  const check = (name) => box.querySelector(`input[aria-label="${name}"]`);
  const status = () => box.querySelector('[aria-live="polite"]').textContent;
  const all = check("Select all rows on this page");
  assert.equal(status(), "0 of 5 rows selected.");
  await click(check("Select Gampi"));
  assert.equal(status(), "1 of 5 rows selected.");
  assert.equal(all.indeterminate, true);
  assert.equal(check("Select Gampi").closest("tr").dataset.state, "selected");
  await click(all);
  assert.equal(status(), "3 of 5 rows selected.");
  assert.equal(all.indeterminate, false);
  assert.equal(all.checked, true);
  assert.deepEqual(seen.at(-1), ["kozo", "gampi", "mitsumata"]);
});

test("selectable={false} leaves out the checkboxes", async () => {
  const box = await mount({ selectable: false });
  assert.equal(box.querySelector('input[type="checkbox"]'), null);
  assert.equal(box.querySelector('[aria-live="polite"]'), null);
});

test("the Columns menu hides a column and shows it again", async () => {
  const box = await mount();
  const headers = () => [...box.querySelectorAll("th")].map((th) => th.textContent).filter(Boolean);
  const trigger = [...box.querySelectorAll("button")].find((b) => b.textContent === "Columns");
  const item = (name) => [...box.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent === name);
  await click(trigger);
  await click(item("Hide Sheets"));
  assert.deepEqual(headers(), ["Paper"]);
  assert.equal(box.querySelectorAll("tbody tr:first-child td").length, 2);
  await click(trigger);
  await click(item("Show Sheets"));
  assert.deepEqual(headers(), ["Paper", "Sheets"]);
});

test("a column that cannot hide is not offered", async () => {
  const box = await mount({ columns: [{ ...COLUMNS[0], enableHiding: false }, COLUMNS[1]] });
  assert.deepEqual([...box.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent), ["Hide Sheets"]);
});

test("many pages keep the first, last and neighbouring page numbers", async () => {
  const data = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, paper: `Sheet ${i}`, sheets: i }));
  const box = await mount({ data, pageSize: 1 });
  const shown = () =>
    [...box.querySelectorAll('[data-slot="pagination-item"]')]
      .map((li) => (li.querySelector('[data-slot="pagination-ellipsis"]') ? "…" : li.textContent))
      .slice(1, -1);
  assert.deepEqual(shown(), ["1", "2", "3", "4", "…", "12"]);
  await click(button(box, "Page 4"));
  assert.deepEqual(shown(), ["1", "…", "3", "4", "5", "…", "12"]);
  await click(button(box, "Page 12"));
  assert.deepEqual(shown(), ["1", "…", "9", "10", "11", "12"]);
});

test("focus moves to the current page when Next or Previous runs out", async () => {
  const box = await mount();
  const next = button(box, "Go to next page");
  next.focus();
  await click(next);
  assertFocus(button(box, "Page 2"));
  const previous = button(box, "Go to previous page");
  previous.focus();
  await click(previous);
  assertFocus(button(box, "Page 1"));
});

test("data table follows a later pageSize change", async () => {
  function Sized() {
    const [size, setSize] = React.useState(3);
    return h(
      "div",
      null,
      h("button", { type: "button", onClick: () => setSize(5) }, "More rows"),
      h(FoldDataTable, {
        label: "Paper stock",
        columns: COLUMNS,
        data: SHEETS,
        getRowId: (row) => row.id,
        rowLabel: (row) => row.paper,
        pageSize: size,
      }),
    );
  }
  const box = await render(h(Sized));
  assert.equal(papers(box).length, 3);
  await click(button(box, "More rows"));
  assert.equal(papers(box).length, 5);
});
