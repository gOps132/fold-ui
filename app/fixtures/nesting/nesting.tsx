"use client";

import * as React from "react";

import { FoldBreadcrumb, FoldBreadcrumbEllipsis, FoldBreadcrumbItem, FoldBreadcrumbList } from "@/registry/fold-ui/fold-breadcrumb/fold-breadcrumb";
import { FoldAlertDialog, FoldAlertDialogContent, FoldAlertDialogTitle, FoldAlertDialogTrigger } from "@/registry/fold-ui/fold-alert-dialog/fold-alert-dialog";
import { FoldCombobox } from "@/registry/fold-ui/fold-combobox/fold-combobox";
import { FoldCommandDialog } from "@/registry/fold-ui/fold-command/fold-command";
import { FoldContextMenu, FoldContextMenuContent, FoldContextMenuItem, FoldContextMenuTrigger } from "@/registry/fold-ui/fold-context-menu/fold-context-menu";
import { FoldDatePicker } from "@/registry/fold-ui/fold-date-picker/fold-date-picker";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";
import { FoldHoverCard, FoldHoverCardContent, FoldHoverCardTrigger } from "@/registry/fold-ui/fold-hover-card/fold-hover-card";
import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";
import { FoldMenubar, FoldMenubarContent, FoldMenubarItem, FoldMenubarMenu, FoldMenubarTrigger } from "@/registry/fold-ui/fold-menubar/fold-menubar";
import {
  FoldNavigationMenu,
  FoldNavigationMenuContent,
  FoldNavigationMenuItem,
  FoldNavigationMenuLink,
  FoldNavigationMenuList,
  FoldNavigationMenuTrigger,
} from "@/registry/fold-ui/fold-navigation-menu/fold-navigation-menu";
import { FoldPopover, FoldPopoverContent, FoldPopoverTrigger } from "@/registry/fold-ui/fold-popover/fold-popover";
import { FoldSelect } from "@/registry/fold-ui/fold-select/fold-select";
import { FoldSheet, FoldSheetContent, FoldSheetTitle, FoldSheetTrigger } from "@/registry/fold-ui/fold-sheet/fold-sheet";
import { FoldSidebar, FoldSidebarContent, FoldSidebarProvider, FoldSidebarTrigger } from "@/registry/fold-ui/fold-sidebar/fold-sidebar";
import { FoldTooltip } from "@/registry/fold-ui/fold-tooltip/fold-tooltip";

const OPTIONS = [
  { value: "kozo", label: "Kozo" },
  { value: "gampi", label: "Gampi" },
];

// What the last pick was, for a test to read.
const picked = (value: string) => {
  const main = document.querySelector("main");
  if (main) main.dataset.picked = value;
};

function Inner({ kind }: { kind: string }) {
  switch (kind) {
    case "popover":
      return (
        <FoldPopover>
          <FoldPopoverTrigger data-inner-trigger="">Open popover</FoldPopoverTrigger>
          <FoldPopoverContent aria-label="Inner popover">
            <button type="button">Inside popover</button>
          </FoldPopoverContent>
        </FoldPopover>
      );
    case "select-in-popover":
      return (
        <FoldPopover>
          <FoldPopoverTrigger data-inner-trigger="">Open popover</FoldPopoverTrigger>
          <FoldPopoverContent aria-label="Inner popover">
            <FoldSelect label="Deep select" options={OPTIONS} defaultValue="kozo" />
          </FoldPopoverContent>
        </FoldPopover>
      );
    case "date-picker":
      return <FoldDatePicker label="Inner date" today={new Date(2026, 4, 14)} />;
    case "menu":
      return <FoldMenu label="Open menu" items={[{ id: "a", label: "Duplicate", onSelect: () => picked("menu") }]} />;
    case "context-menu":
      return (
        <FoldContextMenu>
          <FoldContextMenuTrigger data-inner-trigger="">Context area</FoldContextMenuTrigger>
          <FoldContextMenuContent>
            <FoldContextMenuItem onSelect={() => picked("context-menu")}>Duplicate</FoldContextMenuItem>
          </FoldContextMenuContent>
        </FoldContextMenu>
      );
    case "menubar":
      return (
        <FoldMenubar>
          <FoldMenubarMenu value="file">
            <FoldMenubarTrigger>File</FoldMenubarTrigger>
            <FoldMenubarContent>
              <FoldMenubarItem onSelect={() => picked("menubar")}>New sheet</FoldMenubarItem>
            </FoldMenubarContent>
          </FoldMenubarMenu>
        </FoldMenubar>
      );
    case "navigation-menu":
      return (
        <FoldNavigationMenu>
          <FoldNavigationMenuList>
            <FoldNavigationMenuItem value="docs">
              <FoldNavigationMenuTrigger>Docs</FoldNavigationMenuTrigger>
              <FoldNavigationMenuContent>
                <FoldNavigationMenuLink href="#guide">Guide</FoldNavigationMenuLink>
              </FoldNavigationMenuContent>
            </FoldNavigationMenuItem>
          </FoldNavigationMenuList>
        </FoldNavigationMenu>
      );
    case "select":
      return <FoldSelect label="Inner select" options={OPTIONS} defaultValue="kozo" />;
    case "combobox":
      return <FoldCombobox label="Inner combobox" options={OPTIONS} />;
    case "hover-card":
      return (
        <FoldHoverCard openDelay={0}>
          <FoldHoverCardTrigger data-inner-trigger="">Card trigger</FoldHoverCardTrigger>
          <FoldHoverCardContent>About this sheet</FoldHoverCardContent>
        </FoldHoverCard>
      );
    case "breadcrumb":
      return (
        <FoldBreadcrumb>
          <FoldBreadcrumbList>
            <FoldBreadcrumbItem>
              <FoldBreadcrumbEllipsis items={[{ label: "Archive", onSelect: () => picked("breadcrumb") }]} />
            </FoldBreadcrumbItem>
          </FoldBreadcrumbList>
        </FoldBreadcrumb>
      );
    case "tooltip":
      return (
        <FoldTooltip content="A short note">
          <button type="button" data-inner-trigger="">Tip trigger</button>
        </FoldTooltip>
      );
    default:
      return null;
  }
}

function Body({ inner }: { inner: string }) {
  return (
    <div className="grid gap-4 p-4">
      <label className="grid gap-1">
        Note
        <input data-outer-field="" className="min-h-11 border px-2" />
      </label>
      <div data-inner="">
        <Inner kind={inner} />
      </div>
    </div>
  );
}

function CommandOuter({ inner }: { inner: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <button type="button" data-outer-trigger="" onClick={() => setOpen(true)}>Open command dialog</button>
      <FoldCommandDialog open={open} onOpenChange={setOpen} title="Commands">
        <Body inner={inner} />
      </FoldCommandDialog>
    </>
  );
}

function ControlledOuter({ inner }: { inner: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <FoldDialog
      open={open}
      onOpenChange={setOpen}
      title="Controlled dialog"
      trigger={<button type="button" data-outer-trigger="">Open controlled dialog</button>}
    >
      <Body inner={inner} />
    </FoldDialog>
  );
}

function Outer({ outer, inner }: { outer: string; inner: string }) {
  const [drawer, setDrawer] = React.useState(false);
  switch (outer) {
    case "dialog":
      return (
        <FoldDialog title="Outer dialog" trigger={<button type="button" data-outer-trigger="">Open dialog</button>}>
          <Body inner={inner} />
        </FoldDialog>
      );
    case "controlled-dialog":
      return <ControlledOuter inner={inner} />;
    case "sheet":
      return (
        <FoldSheet>
          <FoldSheetTrigger data-outer-trigger="">Open sheet</FoldSheetTrigger>
          <FoldSheetContent>
            <FoldSheetTitle>Outer sheet</FoldSheetTitle>
            <Body inner={inner} />
          </FoldSheetContent>
        </FoldSheet>
      );
    case "drawer":
      return (
        <>
          <button type="button" data-outer-trigger="" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>Open drawer</button>
          <FoldDrawer open={drawer}>
            <Body inner={inner} />
          </FoldDrawer>
        </>
      );
    // The grip that drags a drawer only comes with pleats.
    case "drawer-pull":
      return (
        <>
          <button type="button" data-outer-trigger="" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>Open drawer</button>
          <FoldDrawer open={drawer} onOpenChange={setDrawer} pleats pull>
            <Body inner={inner} />
          </FoldDrawer>
        </>
      );
    case "alert-dialog":
      return (
        <FoldAlertDialog>
          <FoldAlertDialogTrigger data-outer-trigger="">Open alert dialog</FoldAlertDialogTrigger>
          <FoldAlertDialogContent>
            <FoldAlertDialogTitle>Outer alert</FoldAlertDialogTitle>
            <Body inner={inner} />
          </FoldAlertDialogContent>
        </FoldAlertDialog>
      );
    case "popover":
      return (
        <FoldPopover>
          <FoldPopoverTrigger data-outer-trigger="">Open popover</FoldPopoverTrigger>
          <FoldPopoverContent aria-label="Outer popover">
            <Body inner={inner} />
          </FoldPopoverContent>
        </FoldPopover>
      );
    // A popover that already sits above its dialog: the inner panel has to clear it too.
    case "popover-in-alert-dialog":
      return (
        <FoldAlertDialog>
          <FoldAlertDialogTrigger data-outer-trigger="">Open alert dialog</FoldAlertDialogTrigger>
          <FoldAlertDialogContent>
            <FoldAlertDialogTitle>Outer alert</FoldAlertDialogTitle>
            <FoldPopover>
              <FoldPopoverTrigger data-middle-trigger="">Open popover</FoldPopoverTrigger>
              <FoldPopoverContent aria-label="Middle popover">
                <Body inner={inner} />
              </FoldPopoverContent>
            </FoldPopover>
          </FoldAlertDialogContent>
        </FoldAlertDialog>
      );
    case "command-dialog":
      return <CommandOuter inner={inner} />;
    case "sidebar":
      return (
        <FoldSidebarProvider>
          <FoldSidebarTrigger data-outer-trigger="" />
          <FoldSidebar>
            <FoldSidebarContent>
              <Body inner={inner} />
            </FoldSidebarContent>
          </FoldSidebar>
        </FoldSidebarProvider>
      );
    default:
      return null;
  }
}

export function Nesting({ outer, inner }: { outer: string; inner: string }) {
  // Set once the page answers to events, so a test does not press keys before hydration.
  const ready = React.useSyncExternalStore(() => () => {}, () => true, () => false);
  return (
    <main data-ready={ready || undefined} style={{ minHeight: "100dvh", padding: 24, background: "var(--paper)", color: "var(--ink)" }}>
      <h1>{`${inner} inside ${outer}`}</h1>
      <Outer outer={outer} inner={inner} />
    </main>
  );
}
