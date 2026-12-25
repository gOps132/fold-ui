"use client";

import * as React from "react";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  filterFn_includesString,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type RowSelectionState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  FoldTable,
  FoldTableBody,
  FoldTableCell,
  FoldTableHead,
  FoldTableHeader,
  FoldTableRow,
  type FoldTableAlign,
} from "@/registry/fold-ui/fold-table/fold-table";
import { FoldCheckbox } from "@/registry/fold-ui/fold-checkbox/fold-checkbox";
import { FoldInput } from "@/registry/fold-ui/fold-input/fold-input";
import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";
import {
  FoldPagination,
  FoldPaginationContent,
  FoldPaginationEllipsis,
  FoldPaginationItem,
  FoldPaginationLink,
  FoldPaginationNext,
  FoldPaginationPrevious,
} from "@/registry/fold-ui/fold-pagination/fold-pagination";

export type FoldDataTableColumnMeta = {
  /** Name in the Columns menu, when the header is not plain text. */
  label?: string;
  /** Horizontal alignment of the header and its cells. */
  align?: FoldTableAlign;
};

// The checkbox is drawn at form size; a table row needs a smaller sheet in the same 44px target.
const CHECK = "justify-center [&>span]:h-7 [&>span]:w-7 [&_svg]:h-4 [&_svg]:w-4";

export const foldDataTableFeatures = tableFeatures({
  rowSelectionFeature,
  columnFilteringFeature,
  columnVisibilityFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, datetime: sortFn_datetime, text: sortFn_text },
  columnMeta: {} as FoldDataTableColumnMeta,
});

export type FoldDataTableColumn<TData extends RowData> = ColumnDef<typeof foldDataTableFeatures, TData>;

/** Page indexes to show, with null for a gap: first, last and the current page's neighbours. */
function pageWindow(page: number, pages: number): (number | null)[] {
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i);
  const from = page < 3 ? 1 : page > pages - 4 ? pages - 4 : page - 1;
  const to = page < 3 ? 3 : page > pages - 4 ? pages - 2 : page + 1;
  const middle = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return [0, ...(from > 1 ? [null] : []), ...middle, ...(to < pages - 2 ? [null] : []), pages - 1];
}

/** Typed column builder bound to the features this table runs. */
export function createFoldColumnHelper<TData extends RowData>() {
  return createColumnHelper<typeof foldDataTableFeatures, TData>();
}

export type FoldDataTableProps<TData extends RowData> = {
  /** Accessible name of the table. */
  label: string;
  columns: FoldDataTableColumn<TData>[];
  data: TData[];
  getRowId?: (row: TData, index: number) => string;
  /** Names a row for its checkbox. */
  rowLabel?: (row: TData) => string;
  /** Adds the checkbox column and the selected count. */
  selectable?: boolean;
  /** Called with the selected rows, including ones a filter hides. */
  onSelectionChange?: (rows: TData[]) => void;
  /** Heading of the column visibility menu. */
  columnsLabel?: string;
  /** Column id the text filter searches. Without it there is no filter. */
  filterColumn?: string;
  filterLabel?: string;
  pageSize?: number;
  emptyText?: React.ReactNode;
  className?: string;
};

export function FoldDataTable<TData extends RowData>({
  label,
  columns,
  data,
  getRowId,
  rowLabel,
  selectable = true,
  onSelectionChange,
  filterColumn,
  filterLabel = "Filter rows",
  pageSize = 5,
  columnsLabel = "Columns",
  emptyText = "No results.",
  className,
}: FoldDataTableProps<TData>) {
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const table = useTable({
    features: foldDataTableFeatures,
    data,
    columns,
    getRowId,
    defaultColumn: { filterFn: "includesString" },
    initialState: { pagination: { pageIndex: 0, pageSize } },
    state: { rowSelection },
    onRowSelectionChange: setRowSelection,
  });
  // initialState is read once, so pass a later pageSize prop on to the table.
  const sizeRef = React.useRef(pageSize);
  React.useEffect(() => {
    if (sizeRef.current === pageSize) return;
    sizeRef.current = pageSize;
    table.setPageSize(pageSize);
  }, [pageSize, table]);
  // Previous and Next disable at the ends, which would drop keyboard focus.
  const pagerRef = React.useRef<HTMLElement>(null);
  const refocus = React.useRef(false);
  const step = (by: 1 | -1) => {
    const target = table.state.pagination.pageIndex + by;
    refocus.current = target === 0 || target === table.getPageCount() - 1;
    table.setPageIndex(target);
  };
  React.useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    pagerRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
  });
  // Report after the table has the new selection, never on mount.
  const reported = React.useRef(rowSelection);
  React.useEffect(() => {
    if (reported.current === rowSelection) return;
    reported.current = rowSelection;
    onSelectionChange?.(table.getSelectedRowModel().rows.map((row) => row.original));
  });
  const page = table.state.pagination.pageIndex;
  const pages = table.getPageCount();
  const shown = table.getVisibleLeafColumns().length + (selectable ? 1 : 0);
  const toggles = table
    .getAllLeafColumns()
    .filter((column) => column.getCanHide())
    .map((column) => {
      const { header, meta } = column.columnDef;
      const name = meta?.label ?? (typeof header === "string" ? header : column.id);
      const visible = column.getIsVisible();
      return {
        id: column.id,
        label: `${visible ? "Hide" : "Show"} ${name}`,
        onSelect: () => column.toggleVisibility(!visible),
      };
    });

  return (
    <div data-fold-component="data-table" className={cn("fold-data-table", className)}>
      <div className="fold-data-table-bar">
        {filterColumn ? (
          <FoldInput
            type="search"
            aria-label={filterLabel}
            placeholder={filterLabel}
            value={String(table.getColumn(filterColumn)?.getFilterValue() ?? "")}
            onChange={(e) => table.getColumn(filterColumn)?.setFilterValue(e.target.value)}
          />
        ) : null}
        {toggles.length ? <FoldMenu label={columnsLabel} items={toggles} align="right" /> : null}
      </div>
      <FoldTable label={label}>
        <FoldTableHeader>
          {table.getHeaderGroups().map((group) => (
            <FoldTableRow key={group.id}>
              {selectable ? (
                <FoldTableHead className="fold-data-table-check">
                  <FoldCheckbox
                    className={CHECK}
                    ref={(el) => {
                      if (el) el.indeterminate = !table.getIsAllPageRowsSelected() && table.getIsSomePageRowsSelected();
                    }}
                    aria-label="Select all rows on this page"
                    checked={table.getIsAllPageRowsSelected()}
                    onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked)}
                  />
                </FoldTableHead>
              ) : null}
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const Arrow = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
                return (
                  <FoldTableHead
                    key={header.id}
                    align={header.column.columnDef.meta?.align}
                    aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined}
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        className="fold-data-table-sort"
                        onClick={() => header.column.toggleSorting(header.column.getIsSorted() === "asc")}
                      >
                        <table.FlexRender header={header} />
                        <Arrow aria-hidden="true" />
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </FoldTableHead>
                );
              })}
            </FoldTableRow>
          ))}
        </FoldTableHeader>
        <FoldTableBody>
          {table.getRowModel().rows.length === 0 ? (
            <FoldTableRow>
              <FoldTableCell colSpan={shown} align="center">
                {emptyText}
              </FoldTableCell>
            </FoldTableRow>
          ) : null}
          {table.getRowModel().rows.map((row) => (
            <FoldTableRow key={row.id} selected={row.getIsSelected()}>
              {selectable ? (
                <FoldTableCell className="fold-data-table-check">
                  <FoldCheckbox
                    className={CHECK}
                    aria-label={`Select ${rowLabel ? rowLabel(row.original) : `row ${row.index + 1}`}`}
                    checked={row.getIsSelected()}
                    onCheckedChange={(checked) => row.toggleSelected(checked)}
                  />
                </FoldTableCell>
              ) : null}
              {row.getVisibleCells().map((cell) => (
                <FoldTableCell key={cell.id} align={cell.column.columnDef.meta?.align}>
                  <table.FlexRender cell={cell} />
                </FoldTableCell>
              ))}
            </FoldTableRow>
          ))}
        </FoldTableBody>
      </FoldTable>
      {selectable ? (
        <p className="fold-data-table-status" aria-live="polite">
          {table.getFilteredSelectedRowModel().rows.length} of {table.getFilteredRowModel().rows.length} rows selected.
        </p>
      ) : null}
      <FoldPagination ref={pagerRef}>
        <FoldPaginationContent>
          <FoldPaginationItem>
            <FoldPaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => step(-1)} />
          </FoldPaginationItem>
          {pageWindow(page, pages).map((i, at) => (
            <FoldPaginationItem key={i ?? `gap-${at}`}>
              {i === null ? (
                <FoldPaginationEllipsis />
              ) : (
                <FoldPaginationLink isActive={i === page} aria-label={`Page ${i + 1}`} onClick={() => table.setPageIndex(i)}>
                  {i + 1}
                </FoldPaginationLink>
              )}
            </FoldPaginationItem>
          ))}
          <FoldPaginationItem>
            <FoldPaginationNext disabled={!table.getCanNextPage()} onClick={() => step(1)} />
          </FoldPaginationItem>
        </FoldPaginationContent>
      </FoldPagination>
    </div>
  );
}
