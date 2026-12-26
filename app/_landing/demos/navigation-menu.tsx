"use client";

import * as React from "react";
import {
  FoldNavigationMenu,
  FoldNavigationMenuContent,
  FoldNavigationMenuIndicator,
  FoldNavigationMenuItem,
  FoldNavigationMenuLink,
  FoldNavigationMenuList,
  FoldNavigationMenuTrigger,
  foldNavigationMenuTriggerStyle,
} from "@/registry/fold-ui/fold-navigation-menu/fold-navigation-menu";

const STOCKS = [
  { id: "kozo", title: "Kozo 30 gsm", note: "Long mulberry fibres for tight creases." },
  { id: "cotton", title: "Cotton 120 gsm", note: "Crisp fold memory with matte finish." },
  { id: "kraft", title: "Kraft 80 gsm", note: "High tear strength for tall pleats." },
];

const GUIDES = [
  { id: "valley", title: "Valley and mountain", note: "How angles map to crease depth." },
  { id: "motion", title: "Reduced motion", note: "Cross-fade rules for static preference." },
];

export function NavigationMenuDemo() {
  const [selected, setSelected] = React.useState("Menus");

  return (
    <div className="grid justify-items-center gap-4">
      <FoldNavigationMenu aria-label="Library sections">
        <FoldNavigationMenuList>
          <FoldNavigationMenuItem value="stocks">
            <FoldNavigationMenuTrigger>Paper</FoldNavigationMenuTrigger>
            <FoldNavigationMenuContent>
              <div className="grid gap-1 sm:grid-cols-2">
                {STOCKS.map((stock) => (
                  <FoldNavigationMenuLink
                    key={stock.id}
                    href={`#${stock.id}`}
                    active={selected === stock.title}
                    onClick={(e) => {
                      e.preventDefault();
                      setSelected(stock.title);
                    }}
                  >
                    <span className="font-[family-name:var(--d-serif)] text-xl">{stock.title}</span>
                    <span className="text-sm text-[var(--fold-ink-muted)]">{stock.note}</span>
                  </FoldNavigationMenuLink>
                ))}
              </div>
            </FoldNavigationMenuContent>
          </FoldNavigationMenuItem>

          <FoldNavigationMenuItem value="guides">
            <FoldNavigationMenuTrigger>Guides</FoldNavigationMenuTrigger>
            <FoldNavigationMenuContent>
              <div className="grid gap-1">
                {GUIDES.map((guide) => (
                  <FoldNavigationMenuLink
                    key={guide.id}
                    href={`#${guide.id}`}
                    active={selected === guide.title}
                    onClick={(e) => {
                      e.preventDefault();
                      setSelected(guide.title);
                    }}
                  >
                    <span className="font-[family-name:var(--d-serif)] text-xl">{guide.title}</span>
                    <span className="text-sm text-[var(--fold-ink-muted)]">{guide.note}</span>
                  </FoldNavigationMenuLink>
                ))}
              </div>
            </FoldNavigationMenuContent>
          </FoldNavigationMenuItem>

          <FoldNavigationMenuItem value="docs">
            <FoldNavigationMenuLink
              href="#docs"
              active={selected === "Docs"}
              className={foldNavigationMenuTriggerStyle()}
              onClick={(e) => {
                e.preventDefault();
                setSelected("Docs");
              }}
            >
              Docs
            </FoldNavigationMenuLink>
          </FoldNavigationMenuItem>

          <FoldNavigationMenuIndicator />
        </FoldNavigationMenuList>
      </FoldNavigationMenu>

      <p className="text-center text-sm text-[var(--fold-ink-muted)]" role="status">
        Viewing {selected}
      </p>
    </div>
  );
}

export default NavigationMenuDemo;
