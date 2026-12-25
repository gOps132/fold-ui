"use client";

import * as React from "react";
import { FoldAccordion } from "@/registry/fold-ui/fold-accordion/fold-accordion";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";
import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";
import { FoldNav } from "@/registry/fold-ui/fold-nav/fold-nav";
import { FoldSelect } from "@/registry/fold-ui/fold-select/fold-select";
import { FoldTabs, type FoldTabItem } from "@/registry/fold-ui/fold-tabs/fold-tabs";
import { FoldToast } from "@/registry/fold-ui/fold-toast/fold-toast";
import { FoldTooltip } from "@/registry/fold-ui/fold-tooltip/fold-tooltip";

const MENU_ITEMS = [
  { id: "one", label: "First action", onSelect: () => {} },
  { id: "two", label: "Second action", onSelect: () => {} },
];

const TAB_ITEMS: FoldTabItem[] = [
  { id: "a", label: "Alpha", panel: <p>Alpha panel</p> },
  { id: "b", label: "Beta", panel: <p>Beta panel</p> },
  { id: "c", label: "Gamma", panel: <p>Gamma panel</p> },
];

function ControlledCard() {
  const [flipped, setFlipped] = React.useState(false);
  return (
    <div>
      <button type="button" id="fx-card-ctl-outside" onClick={() => setFlipped((f) => !f)}>
        Outside flip
      </button>
      <FoldCard
        title="Controlled"
        flipped={flipped}
        onFlippedChange={setFlipped}
        front={<p>Controlled front</p>}
        back={<p>Controlled back</p>}
      />
    </div>
  );
}

function TabsFixture() {
  const [items, setItems] = React.useState<FoldTabItem[]>([]);
  return (
    <div>
      <button type="button" id="fx-tabs-load" onClick={() => setItems(TAB_ITEMS)}>
        Load tabs
      </button>
      <button type="button" id="fx-tabs-drop-first" onClick={() => setItems((i) => i.slice(1))}>
        Drop first
      </button>
      <button type="button" id="fx-tabs-clear" onClick={() => setItems([])}>
        Clear
      </button>
      <FoldTabs label="Fixture tabs" items={items} />
    </div>
  );
}

function SiblingDialogs() {
  const [a, setA] = React.useState(false);
  const [b, setB] = React.useState(false);
  return (
    <div>
      <button
        type="button"
        id="fx-sib-trigger"
        onClick={() => {
          setB(true);
          setTimeout(() => setA(true), 60);
        }}
      >
        Open B then A
      </button>
      <FoldDialog open={a} onOpenChange={setA} title="Sibling A">
        <input id="fx-sib-a-input" aria-label="Sibling A field" />
      </FoldDialog>
      <FoldDialog open={b} onOpenChange={setB} title="Sibling B">
        <input id="fx-sib-b-input" aria-label="Sibling B field" />
      </FoldDialog>
    </div>
  );
}

// Tooltip, chosen option and toast are inverted paper: checked for contrast in dark.
function InvertedPaper() {
  const [toast, setToast] = React.useState(false);
  return (
    <div>
      <FoldTooltip content="Fixture tooltip">
        <button type="button" id="fx-tip-trigger">
          Tip
        </button>
      </FoldTooltip>
      <FoldSelect label="Fixture paper" defaultValue="a" options={[{ value: "a", label: "Washi" }, { value: "b", label: "Kraft" }]} />
      <button type="button" id="fx-toast-trigger" onClick={() => setToast(true)}>
        Show toast
      </button>
      <FoldToast open={toast} onOpenChange={setToast} duration={60000}>
        Fixture toast
      </FoldToast>
    </div>
  );
}

export function Fixtures() {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  return (
    <main style={{ padding: 16, display: "grid", gap: 32 }}>
      <FoldNav
        sticky={false}
        brand="Fixture"
        items={[{ href: "#x", label: "X" }]}
        drawerLabel="Index"
        drawerContent={
          <div>
            <p>Drawer content</p>
            <FoldDialog
              trigger={<FoldButton id="fx-drawer-dlg-trigger">Open drawer dialog</FoldButton>}
              title="Drawer dialog"
            >
              <input id="fx-drawer-dlg-input" aria-label="Drawer dialog field" />
            </FoldDialog>
          </div>
        }
      />

      <section data-fx="accordion-dialog">
        <FoldAccordion
          defaultOpenId="p"
          items={[
            {
              id: "p",
              title: "Panel with a dialog",
              content: (
                <div>
                  <FoldDialog
                    trigger={<FoldButton id="fx-nested-trigger">Open nested dialog</FoldButton>}
                    title="Nested dialog"
                  >
                    <p id="fx-nested-body">Nested dialog body</p>
                  </FoldDialog>
                  <div id="fx-nested-menu">
                    <FoldMenu label="Nested actions" items={MENU_ITEMS} />
                  </div>
                </div>
              ),
            },
          ]}
        />
      </section>

      <section data-fx="dialog-menu">
        <FoldButton id="fx-dm-trigger" onClick={() => setDialogOpen(true)}>
          Open dialog with menu
        </FoldButton>
        <FoldDialog open={dialogOpen} onOpenChange={setDialogOpen} title="Dialog with menu">
          <FoldMenu label="Actions" items={MENU_ITEMS} />
        </FoldDialog>
        <FoldDialog
          trigger={<FoldButton id="fx-plain-trigger">Open plain dialog</FoldButton>}
          title="Plain dialog"
        >
          <p>Plain</p>
        </FoldDialog>
      </section>

      <section data-fx="stacked-dialogs">
        <FoldDialog
          trigger={<FoldButton id="fx-outer-trigger">Open outer dialog</FoldButton>}
          title="Outer dialog"
        >
          <input id="fx-outer-input" aria-label="Outer field" />
          <FoldDialog
            trigger={<FoldButton id="fx-inner-trigger">Open inner dialog</FoldButton>}
            title="Inner dialog"
          >
            <input id="fx-inner-input" aria-label="Inner field" />
          </FoldDialog>
        </FoldDialog>
        <SiblingDialogs />
      </section>

      <section data-fx="cards">
        <FoldCard
          title="Uncontrolled"
          front={<p>Uncontrolled front</p>}
          back={<p>Uncontrolled back</p>}
        />
        <ControlledCard />
      </section>

      <section data-fx="buttons">
        <FoldButton id="fx-sm" size="sm">
          Small
        </FoldButton>
      </section>

      <section data-fx="inverted">
        <InvertedPaper />
      </section>

      <section data-fx="tabs">
        <TabsFixture />
      </section>
    </main>
  );
}
