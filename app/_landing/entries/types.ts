import type * as React from "react";
import type { Fold } from "@/registry/fold-ui/lib/fold-ui/fold-swap";

export type Side = "front" | "back";

export type DemoProps = {
  side: Side;
  settled: boolean;
};

export type DemoComponent = React.ComponentType<DemoProps>;

export type ShowcaseEntry = {
  id: string;
  name: string;
  /** Common everyday names developers also search for. */
  aliases?: readonly string[];
  line: string;
  fold: Fold;
  /** Synchronous demo for the default first entry so initial paint has no flash. */
  initial?: DemoComponent;
  /** Dynamic loader invoked only when this entry is picked or preloaded on intent. */
  load: () => Promise<{ default: DemoComponent }>;
};

export type ShowcaseGroup = {
  id: string;
  name: string;
  tint: string;
  entries: ShowcaseEntry[];
};

export type IndexedEntry = ShowcaseEntry & {
  tint: string;
  groupId: string;
  groupName: string;
  index: number;
};

export type FilteredGroup = {
  id: string;
  name: string;
  tint: string;
  totalCount: number;
  entries: IndexedEntry[];
};
