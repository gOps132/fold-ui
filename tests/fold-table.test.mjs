import assert from "node:assert/strict";
import test from "node:test";
import { cleanup, React, render } from "./helpers/dom.mjs";
import { FoldDirection } from "../registry/fold-ui/fold-direction/fold-direction.tsx";
import {
  FoldTable,
  FoldTableBody,
  FoldTableCaption,
  FoldTableCell,
  FoldTableFooter,
  FoldTableHead,
  FoldTableHeader,
  FoldTableRow,
} from "../registry/fold-ui/fold-table/fold-table.tsx";

test.afterEach(cleanup);

test("FoldTable renders semantic table structure with header, body, footer, and caption", async () => {
  const container = await render(
    React.createElement(
      FoldTable,
      { label: "Paper weights" },
      React.createElement(FoldTableCaption, null, "Studio paper inventory."),
      React.createElement(
        FoldTableHeader,
        null,
        React.createElement(
          FoldTableRow,
          null,
          React.createElement(FoldTableHead, null, "Paper"),
          React.createElement(FoldTableHead, { align: "end" }, "Weight"),
        ),
      ),
      React.createElement(
        FoldTableBody,
        null,
        React.createElement(
          FoldTableRow,
          { selected: true },
          React.createElement(FoldTableCell, null, "Kozo"),
          React.createElement(FoldTableCell, { align: "end" }, "30 gsm"),
        ),
      ),
      React.createElement(
        FoldTableFooter,
        null,
        React.createElement(
          FoldTableRow,
          null,
          React.createElement(FoldTableCell, null, "Total"),
          React.createElement(FoldTableCell, { align: "end" }, "1 sheet"),
        ),
      ),
    ),
  );

  const region = container.querySelector('[data-fold-component="table"]');
  assert.ok(region);
  assert.equal(region.getAttribute("role"), "region");
  assert.equal(region.getAttribute("aria-label"), "Paper weights");
  assert.equal(region.getAttribute("tabindex"), "0");

  const table = region.querySelector("table");
  assert.ok(table);
  assert.ok(table.querySelector("thead"));
  assert.ok(table.querySelector("tbody"));
  assert.ok(table.querySelector("tfoot"));
  assert.equal(table.querySelector("caption")?.textContent, "Studio paper inventory.");

  const ths = table.querySelectorAll("th");
  assert.equal(ths.length, 2);
  assert.equal(ths[0].getAttribute("scope"), "col");
  assert.equal(ths[1].getAttribute("data-align"), "end");

  const selectedRow = table.querySelector('tbody tr[data-state="selected"]');
  assert.ok(selectedRow);
});

test("FoldTable passes refs, className, disabled states, and respects RTL FoldDirection", async () => {
  const tableRef = React.createRef();
  const rowRef = React.createRef();

  const container = await render(
    React.createElement(
      FoldDirection,
      { dir: "rtl" },
      React.createElement(
        FoldTable,
        { ref: tableRef, disabled: true, className: "ledger-table" },
        React.createElement(
          FoldTableBody,
          null,
          React.createElement(
            FoldTableRow,
            { ref: rowRef, disabled: true },
            React.createElement(FoldTableCell, null, "ورق"),
          ),
        ),
      ),
    ),
  );

  assert.ok(tableRef.current instanceof HTMLElement);
  assert.equal(tableRef.current.tagName, "TABLE");
  assert.ok(tableRef.current.classList.contains("ledger-table"));
  assert.equal(
    container.querySelector('[data-fold-component="table"]')?.getAttribute("data-disabled"),
    "true",
  );
  assert.equal(rowRef.current?.getAttribute("data-disabled"), "true");
  assert.equal(
    container.querySelector('[data-fold-component="direction"]')?.getAttribute("dir"),
    "rtl",
  );
});
