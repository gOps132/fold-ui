"use client";

import {
  FoldTable,
  FoldTableBody,
  FoldTableCaption,
  FoldTableCell,
  FoldTableFooter,
  FoldTableHead,
  FoldTableHeader,
  FoldTableRow,
} from "@/registry/fold-ui/fold-table/fold-table";

const STOCK = [
  { code: "KZ-30", paper: "Kozo mulberry", weight: "30 gsm", sheets: 24 },
  { code: "MT-35", paper: "Unbleached Mitsumata", weight: "35 gsm", sheets: 18 },
  { code: "GP-22", paper: "Gampi tissue", weight: "22 gsm", sheets: 40 },
  { code: "KR-60", paper: "Kraft backing", weight: "60 gsm", sheets: 12 },
];

export function TableDemo() {
  const total = STOCK.reduce((sum, item) => sum + item.sheets, 0);

  return (
    <div className="w-full min-w-0 max-w-lg">
      <FoldTable label="Paper stock ledger">
        <FoldTableCaption>Studio paper stock, updated today.</FoldTableCaption>
        <FoldTableHeader>
          <FoldTableRow>
            <FoldTableHead>Code</FoldTableHead>
            <FoldTableHead>Sheet</FoldTableHead>
            <FoldTableHead align="end">Weight</FoldTableHead>
            <FoldTableHead align="end">Sheets</FoldTableHead>
          </FoldTableRow>
        </FoldTableHeader>
        <FoldTableBody>
          {STOCK.map((item, idx) => (
            <FoldTableRow key={item.code} selected={idx === 1}>
              <FoldTableCell className="whitespace-nowrap font-mono text-xs">{item.code}</FoldTableCell>
              <FoldTableCell>{item.paper}</FoldTableCell>
              <FoldTableCell align="end">{item.weight}</FoldTableCell>
              <FoldTableCell align="end">{item.sheets}</FoldTableCell>
            </FoldTableRow>
          ))}
        </FoldTableBody>
        <FoldTableFooter>
          <FoldTableRow>
            <FoldTableCell colSpan={3}>Total sheets</FoldTableCell>
            <FoldTableCell align="end">{total}</FoldTableCell>
          </FoldTableRow>
        </FoldTableFooter>
      </FoldTable>
    </div>
  );
}

export default TableDemo;
