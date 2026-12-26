"use client";

import * as React from "react";
import {
  FoldPagination,
  FoldPaginationContent,
  FoldPaginationEllipsis,
  FoldPaginationItem,
  FoldPaginationLink,
  FoldPaginationNext,
  FoldPaginationPrevious,
} from "@/registry/fold-ui/fold-pagination/fold-pagination";

const PAGES = [1, 2, 3, 4];

export default function Demo() {
  const [page, setPage] = React.useState(2);

  return (
    <FoldPagination grain={0}>
      <FoldPaginationContent>
        <FoldPaginationItem>
          <FoldPaginationPrevious
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          />
        </FoldPaginationItem>
        {PAGES.map((n) => (
          <FoldPaginationItem key={n}>
            <FoldPaginationLink
              isActive={page === n}
              onClick={() => setPage(n)}
            >
              {n}
            </FoldPaginationLink>
          </FoldPaginationItem>
        ))}
        <FoldPaginationItem>
          <FoldPaginationEllipsis />
        </FoldPaginationItem>
        <FoldPaginationItem>
          <FoldPaginationNext
            disabled={page >= PAGES.length}
            onClick={() => setPage((p) => Math.min(PAGES.length, p + 1))}
          />
        </FoldPaginationItem>
      </FoldPaginationContent>
    </FoldPagination>
  );
}
