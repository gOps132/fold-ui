"use client";

import * as React from "react";
import { BookOpen, FileText, Layers, Scissors } from "lucide-react";
import {
  FoldSidebar,
  FoldSidebarContent,
  FoldSidebarFooter,
  FoldSidebarGroup,
  FoldSidebarGroupContent,
  FoldSidebarGroupLabel,
  FoldSidebarHeader,
  FoldSidebarInset,
  FoldSidebarMenu,
  FoldSidebarMenuBadge,
  FoldSidebarMenuButton,
  FoldSidebarMenuItem,
  FoldSidebarProvider,
  FoldSidebarRail,
  FoldSidebarTrigger,
} from "@/registry/fold-ui/fold-sidebar/fold-sidebar";

const ITEMS = [
  { id: "sheets", label: "Sheets", count: "6", icon: FileText, detail: "Stock weights and grain direction." },
  { id: "creases", label: "Creases", count: "12", icon: Scissors, detail: "Valley, mountain, and pleated hinges." },
  { id: "layers", label: "Layers", count: "3", icon: Layers, detail: "Two-sided faces and z-order stacking." },
  { id: "notes", label: "Notes", count: "", icon: BookOpen, detail: "Print tolerances and cutting margins." },
];

export function SidebarDemo() {
  const [active, setActive] = React.useState("sheets");
  const current = ITEMS.find((item) => item.id === active) ?? ITEMS[0];

  return (
    <div className="mx-auto w-full max-w-2xl">
      <FoldSidebarProvider defaultOpen className="min-h-[23rem]">
        <FoldSidebar collapsible="offcanvas">
          <FoldSidebarHeader>
            <span className="text-sm font-semibold tracking-tight">Paper binder</span>
          </FoldSidebarHeader>
          <FoldSidebarContent>
            <FoldSidebarGroup>
              <FoldSidebarGroupLabel>Index</FoldSidebarGroupLabel>
              <FoldSidebarGroupContent>
                <FoldSidebarMenu>
                  {ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <FoldSidebarMenuItem key={item.id}>
                        <FoldSidebarMenuButton
                          isActive={active === item.id}
                          onClick={() => setActive(item.id)}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{item.label}</span>
                        </FoldSidebarMenuButton>
                        {item.count && <FoldSidebarMenuBadge>{item.count}</FoldSidebarMenuBadge>}
                      </FoldSidebarMenuItem>
                    );
                  })}
                </FoldSidebarMenu>
              </FoldSidebarGroupContent>
            </FoldSidebarGroup>
          </FoldSidebarContent>
          <FoldSidebarFooter>Press ⌘B to fold</FoldSidebarFooter>
          <FoldSidebarRail />
        </FoldSidebar>

        <FoldSidebarInset>
          <div className="flex items-center gap-3 border-b border-[var(--fold-rule)] px-4 py-3">
            <FoldSidebarTrigger />
            <span className="text-sm font-semibold">{current.label}</span>
          </div>
          <div className="grid gap-2 p-5">
            <p className="text-sm text-[var(--fold-ink)]">{current.detail}</p>
            <p className="text-xs text-[var(--fold-ink-muted)]">
              Toggle the rail button or press Cmd/Ctrl+B to fold the sidebar along its outer crease.
            </p>
          </div>
        </FoldSidebarInset>
      </FoldSidebarProvider>
    </div>
  );
}

export default SidebarDemo;
