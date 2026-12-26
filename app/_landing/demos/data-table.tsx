"use client";

import { createFoldColumnHelper, FoldDataTable } from "@/registry/fold-ui/fold-data-table/fold-data-table";

type Stock = { code: string; paper: string; weight: number; sheets: number };

const STOCK: Stock[] = [
  { code: "KZ-30", paper: "Kozo mulberry", weight: 30, sheets: 24 },
  { code: "MT-35", paper: "Mitsumata", weight: 35, sheets: 18 },
  { code: "GP-22", paper: "Gampi tissue", weight: 22, sheets: 40 },
  { code: "KR-60", paper: "Kraft backing", weight: 60, sheets: 12 },
  { code: "WS-45", paper: "Printing washi", weight: 45, sheets: 96 },
  { code: "TN-80", paper: "Tant colour", weight: 80, sheets: 50 },
  { code: "GL-28", paper: "Glassine", weight: 28, sheets: 33 },
  { code: "EL-90", paper: "Elephant hide", weight: 90, sheets: 7 },
  { code: "UN-26", paper: "Unryu cloud", weight: 26, sheets: 15 },
  { code: "BK-70", paper: "Bookbinding", weight: 70, sheets: 21 },
  { code: "SK-18", paper: "Sekishu tissue", weight: 18, sheets: 60 },
  { code: "HS-55", paper: "Hosho print", weight: 55, sheets: 28 },
];

const column = createFoldColumnHelper<Stock>();
const COLUMNS = column.columns([
  column.accessor("paper", { header: "Paper" }),
  column.accessor("code", { header: "Code" }),
  column.accessor("weight", { header: "Weight", cell: (c) => `${c.getValue()} gsm`, meta: { align: "end" } }),
  column.accessor("sheets", { header: "Sheets", meta: { align: "end" } }),
]);

export default function Demo() {
  return (
    <div className="w-full min-w-0 max-w-xl">
      <FoldDataTable
        label="Paper stock"
        columns={COLUMNS}
        data={STOCK}
        getRowId={(row) => row.code}
        rowLabel={(row) => row.paper}
        filterColumn="paper"
        filterLabel="Filter papers"
        pageSize={4}
      />
    </div>
  );
}
