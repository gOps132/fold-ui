import { actionsGroup } from "./actions";
import { chatGroup } from "./chat";
import { contentGroup } from "./content";
import { formsGroup } from "./forms";
import { origamiGroup } from "./origami";
import { surfacesGroup } from "./surfaces";
import type {
  DemoComponent,
  FilteredGroup,
  IndexedEntry,
  ShowcaseEntry,
  ShowcaseGroup,
} from "./types";

export type {
  DemoComponent,
  DemoProps,
  FilteredGroup,
  IndexedEntry,
  ShowcaseEntry,
  ShowcaseGroup,
  Side,
} from "./types";

/**
 * Real landing page component groups.
 * Add a component inside its group file (or add a new group file and list it here)
 * without touching showcase.tsx.
 */
export const SHOWCASE_GROUPS: ShowcaseGroup[] = [
  actionsGroup,
  formsGroup,
  surfacesGroup,
  contentGroup,
  chatGroup,
  origamiGroup,
];

/** Flatten groups into a single ordered array annotated with group metadata and flat index. */
export function flattenGroups(groups: readonly ShowcaseGroup[]): IndexedEntry[] {
  const flat: IndexedEntry[] = [];
  for (const group of groups) {
    for (const entry of group.entries) {
      flat.push({
        ...entry,
        tint: group.tint,
        groupId: group.id,
        groupName: group.name,
        index: flat.length,
      });
    }
  }
  return flat;
}

/** `#calendar` is the link the page writes; a component's registry name works too. */
export function hashOf(entry: Pick<ShowcaseEntry, "name">): string {
  return entry.name.trim().toLowerCase().replace(/\s+/g, "-");
}

/** Resolve a URL hash (`#calendar`, `#fold-calendar`, `#origami-figure`) to its flat index. */
export function findIndexByHash(entries: readonly Pick<ShowcaseEntry, "id" | "name">[], hash: string): number {
  const normalized = hash.trim().toLowerCase();
  if (!normalized || !normalized.startsWith("#")) return -1;
  return entries.findIndex(
    (entry) => normalized === `#${hashOf(entry)}` || normalized === `#${entry.id.toLowerCase()}`,
  );
}

/**
 * Match a component entry against a search query.
 * Returns 2 when the component's own name matches, 1 when an alternative name
 * matches, and 0 when nothing matches.
 */
export function matchEntry(
  entry: Pick<ShowcaseEntry, "name" | "aliases">,
  query: string,
): 0 | 1 | 2 {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!q) return 2;
  if (entry.name.toLowerCase().includes(q)) return 2;
  if (entry.aliases?.some((alias) => alias.toLowerCase().includes(q))) return 1;
  return 0;
}

/** Filter groups by component name and everyday aliases, ranking name matches first. */
export function filterGroups(
  groups: readonly ShowcaseGroup[],
  query: string,
): { groups: FilteredGroup[]; matchedCount: number; visibleIndices: number[] } {
  const searching = query.trim().length > 0;
  const matchedGroups: { group: FilteredGroup; bestRank: number }[] = [];
  let flatIndex = 0;

  for (const group of groups) {
    const ranked: { entry: IndexedEntry; rank: 1 | 2 }[] = [];
    for (const entry of group.entries) {
      const idx = flatIndex++;
      const rank = matchEntry(entry, query);
      if (rank !== 0) {
        ranked.push({
          rank,
          entry: {
            ...entry,
            tint: group.tint,
            groupId: group.id,
            groupName: group.name,
            index: idx,
          },
        });
      }
    }
    if (ranked.length > 0) {
      if (searching) ranked.sort((a, b) => b.rank - a.rank);
      matchedGroups.push({
        bestRank: ranked[0].rank,
        group: {
          id: group.id,
          name: group.name,
          tint: group.tint,
          totalCount: group.entries.length,
          entries: ranked.map((r) => r.entry),
        },
      });
    }
  }

  if (searching) matchedGroups.sort((a, b) => b.bestRank - a.bestRank);

  const filtered = matchedGroups.map((m) => m.group);
  const visibleIndices = filtered.flatMap((g) => g.entries.map((e) => e.index));
  return { groups: filtered, matchedCount: visibleIndices.length, visibleIndices };
}

/** Plain, screen-reader-friendly status text for search result counts. */
export function formatResultCount(matchedCount: number, totalCount: number, query: string): string {
  if (!query.trim()) return "";
  if (matchedCount === 0) return "No components match.";
  if (matchedCount === 1) return "1 component matches.";
  if (matchedCount === totalCount) return `All ${totalCount} components match.`;
  return `${matchedCount} components match.`;
}

/** Compute the target flat index for Arrow keys, Home, and End over visible entries. */
export function nextIndexForKey(
  visibleIndices: readonly number[],
  currentIndex: number,
  key: string,
): number | undefined {
  if (visibleIndices.length === 0) return undefined;
  const lastPos = visibleIndices.length - 1;
  const pos = visibleIndices.indexOf(currentIndex);

  switch (key) {
    case "Home":
      return visibleIndices[0];
    case "End":
      return visibleIndices[lastPos];
    case "ArrowDown":
    case "ArrowRight":
      if (pos < 0) return visibleIndices[0];
      return visibleIndices[pos === lastPos ? 0 : pos + 1];
    case "ArrowUp":
    case "ArrowLeft":
      if (pos < 0) return visibleIndices[lastPos];
      return visibleIndices[pos === 0 ? lastPos : pos - 1];
    default:
      return undefined;
  }
}

const loadedDemos = new Map<string, DemoComponent>();
const inflightDemos = new Map<string, Promise<DemoComponent>>();

/** Return a demo component synchronously if already cached or statically provided. */
export function getLoadedDemo(entry: ShowcaseEntry): DemoComponent | null {
  if (entry.initial) {
    loadedDemos.set(entry.id, entry.initial);
    return entry.initial;
  }
  return loadedDemos.get(entry.id) ?? null;
}

/** Dynamically load and cache a showcase demo on demand. */
export function loadDemo(entry: ShowcaseEntry): Promise<DemoComponent> {
  const cached = getLoadedDemo(entry);
  if (cached) return Promise.resolve(cached);
  const inflight = inflightDemos.get(entry.id);
  if (inflight) return inflight;

  const promise = entry
    .load()
    .then((mod) => {
      const Comp = mod.default;
      loadedDemos.set(entry.id, Comp);
      inflightDemos.delete(entry.id);
      return Comp;
    })
    .catch((err) => {
      inflightDemos.delete(entry.id);
      throw err;
    });
  inflightDemos.set(entry.id, promise);
  return promise;
}
