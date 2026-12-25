"use client";

import * as React from "react";
import {
  FoldBreadcrumb,
  FoldBreadcrumbEllipsis,
  FoldBreadcrumbItem,
  FoldBreadcrumbLink,
  FoldBreadcrumbList,
  FoldBreadcrumbPage,
  FoldBreadcrumbSeparator,
} from "@/registry/fold-ui/fold-breadcrumb/fold-breadcrumb";

export function BreadcrumbDemo() {
  const [current, setCurrent] = React.useState("Breadcrumb");

  return (
    <div className="mx-auto grid max-w-lg justify-items-center gap-4">
      <div className="w-full border border-[var(--fold-ink)] bg-[var(--fold-surface)] px-4 py-2">
        <FoldBreadcrumb>
          <FoldBreadcrumbList>
            <FoldBreadcrumbItem>
              <FoldBreadcrumbLink
                href="#library"
                onClick={(e) => {
                  e.preventDefault();
                  setCurrent("Library");
                }}
              >
                Library
              </FoldBreadcrumbLink>
            </FoldBreadcrumbItem>
            <FoldBreadcrumbSeparator />
            <FoldBreadcrumbItem>
              <FoldBreadcrumbEllipsis
                items={[
                  { label: "Paper stock", href: "#stock", onSelect: () => setCurrent("Paper stock") },
                  { label: "Components", href: "#components", onSelect: () => setCurrent("Components") },
                  { label: "Menus", href: "#menus", onSelect: () => setCurrent("Menus") },
                ]}
              />
            </FoldBreadcrumbItem>
            <FoldBreadcrumbSeparator />
            <FoldBreadcrumbItem>
              <FoldBreadcrumbLink
                href="#navigation"
                onClick={(e) => {
                  e.preventDefault();
                  setCurrent("Navigation");
                }}
              >
                Navigation
              </FoldBreadcrumbLink>
            </FoldBreadcrumbItem>
            <FoldBreadcrumbSeparator />
            <FoldBreadcrumbItem>
              <FoldBreadcrumbPage>{current}</FoldBreadcrumbPage>
            </FoldBreadcrumbItem>
          </FoldBreadcrumbList>
        </FoldBreadcrumb>
      </div>
      <p className="text-sm text-[var(--fold-ink-muted)]">
        Current page: <span className="font-medium text-[var(--fold-ink)]">{current}</span>
      </p>
    </div>
  );
}

export default BreadcrumbDemo;
