"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldTableAlign = "start" | "center" | "end";

export type FoldTableProps = React.TableHTMLAttributes<HTMLTableElement> & {
  /** Accessible name for the scrollable table region (enables keyboard horizontal scrolling). */
  label?: string;
  /** Mutes the table visually. */
  disabled?: boolean;
  /** Classes applied to the outer horizontal-scroll wrapper. */
  containerClassName?: string;
};

/**
 * Semantic paper ledger table inside a horizontally scrollable container so
 * wide data never pushes a narrow viewport sideways.
 */
export const FoldTable = React.forwardRef<HTMLTableElement, FoldTableProps>(
  function FoldTable(
    { label, disabled = false, containerClassName, className, ...rest },
    ref,
  ) {
    return (
      <div
        data-fold-component="table"
        data-disabled={disabled ? "true" : undefined}
        role={label ? "region" : undefined}
        aria-label={label}
        tabIndex={label ? 0 : undefined}
        className={cn("fold-table-wrap", containerClassName)}
      >
        <table
          ref={ref}
          className={cn("fold-table", className)}
          {...rest}
        />
      </div>
    );
  },
);

export type FoldTableHeaderProps = React.HTMLAttributes<HTMLTableSectionElement>;
export const FoldTableHeader = React.forwardRef<HTMLTableSectionElement, FoldTableHeaderProps>(
  function FoldTableHeader({ className, ...rest }, ref) {
    return <thead ref={ref} className={cn("fold-table-head", className)} {...rest} />;
  },
);

export type FoldTableBodyProps = React.HTMLAttributes<HTMLTableSectionElement>;
export const FoldTableBody = React.forwardRef<HTMLTableSectionElement, FoldTableBodyProps>(
  function FoldTableBody({ className, ...rest }, ref) {
    return <tbody ref={ref} className={cn("fold-table-body", className)} {...rest} />;
  },
);

export type FoldTableFooterProps = React.HTMLAttributes<HTMLTableSectionElement>;
export const FoldTableFooter = React.forwardRef<HTMLTableSectionElement, FoldTableFooterProps>(
  function FoldTableFooter({ className, ...rest }, ref) {
    return <tfoot ref={ref} className={cn("fold-table-foot", className)} {...rest} />;
  },
);

export type FoldTableRowProps = React.HTMLAttributes<HTMLTableRowElement> & {
  /** Marks the row as selected. */
  selected?: boolean;
  /** Mutes the row visually. */
  disabled?: boolean;
};

export const FoldTableRow = React.forwardRef<HTMLTableRowElement, FoldTableRowProps>(
  function FoldTableRow({ selected, disabled, className, ...rest }, ref) {
    return (
      <tr
        ref={ref}
        data-state={selected ? "selected" : undefined}
        data-disabled={disabled ? "true" : undefined}
        className={cn("fold-table-row", className)}
        {...rest}
      />
    );
  },
);

export type FoldTableHeadProps = Omit<React.ThHTMLAttributes<HTMLTableCellElement>, "align"> & {
  /** Logical horizontal alignment (respects RTL). */
  align?: FoldTableAlign;
};

export const FoldTableHead = React.forwardRef<HTMLTableCellElement, FoldTableHeadProps>(
  function FoldTableHead({ align = "start", scope = "col", className, ...rest }, ref) {
    return (
      <th
        ref={ref}
        scope={scope}
        data-align={align}
        className={cn("fold-table-th", className)}
        {...rest}
      />
    );
  },
);

export type FoldTableCellProps = Omit<React.TdHTMLAttributes<HTMLTableCellElement>, "align"> & {
  /** Logical horizontal alignment (respects RTL). */
  align?: FoldTableAlign;
};

export const FoldTableCell = React.forwardRef<HTMLTableCellElement, FoldTableCellProps>(
  function FoldTableCell({ align = "start", className, ...rest }, ref) {
    return (
      <td
        ref={ref}
        data-align={align}
        className={cn("fold-table-td", className)}
        {...rest}
      />
    );
  },
);

export type FoldTableCaptionProps = React.HTMLAttributes<HTMLTableCaptionElement>;
export const FoldTableCaption = React.forwardRef<HTMLTableCaptionElement, FoldTableCaptionProps>(
  function FoldTableCaption({ className, ...rest }, ref) {
    return <caption ref={ref} className={cn("fold-table-caption", className)} {...rest} />;
  },
);
