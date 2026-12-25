"use client";

import * as React from "react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";
import { Crease } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import {
  filterGroups,
  formatResultCount,
  nextIndexForKey,
  type IndexedEntry,
  type ShowcaseGroup,
} from "./entries";

const WIDE_QUERY = "(min-width: 52rem)";

function useIsWide(): boolean {
  return React.useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(WIDE_QUERY);
      mq.addEventListener("change", notify);
      return () => mq.removeEventListener("change", notify);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
}

export type ShowcaseIndexProps = {
  groups: readonly ShowcaseGroup[];
  entries: readonly IndexedEntry[];
  selected: number;
  onPick: (index: number, options?: { replaceHistory?: boolean }) => void;
  onPreload: (entry: IndexedEntry) => void;
};

/**
 * Grouped, searchable component index built from fold-ui primitives.
 * - Desktop: narrow left column with a compact FoldField filter and folded group chapters.
 * - Mobile: one FoldButton bar above the stage that unfolds the same index on a hinge crease.
 */
export function ShowcaseIndex({
  groups,
  entries,
  selected,
  onPick,
  onPreload,
}: ShowcaseIndexProps) {
  const wide = useIsWide();
  const activeEntry = entries[selected] ?? entries[0];
  const [query, setQuery] = React.useState("");
  const [openGroupId, setOpenGroupId] = React.useState<string | null>(
    activeEntry?.groupId ?? groups[0]?.id ?? null,
  );
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const searchRef = React.useRef<HTMLInputElement>(null);
  const mobileTriggerRef = React.useRef<HTMLButtonElement>(null);
  const tabRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const [focusRequest, setFocusRequest] = React.useState<{ index: number; seq: number } | null>(
    null,
  );
  const focusSeqRef = React.useRef(0);

  const requestTabFocus = React.useCallback((index: number) => {
    focusSeqRef.current += 1;
    setFocusRequest({ index, seq: focusSeqRef.current });
  }, []);

  const trimmedQuery = query.trim();
  const isSearching = trimmedQuery.length > 0;
  const { groups: visibleGroups, matchedCount, visibleIndices } = React.useMemo(
    () => filterGroups(groups, query),
    [groups, query],
  );
  const isEmpty = isSearching && matchedCount === 0;
  const statusText = formatResultCount(matchedCount, entries.length, query);

  // Keep the active component's group unfolded whenever selection moves across groups.
  const prevSelectedGroupRef = React.useRef(activeEntry?.groupId);
  React.useEffect(() => {
    const nextGroup = activeEntry?.groupId;
    if (nextGroup && nextGroup !== prevSelectedGroupRef.current) {
      prevSelectedGroupRef.current = nextGroup;
      setOpenGroupId(nextGroup);
    }
  }, [activeEntry?.groupId]);

  // Move focus to the target tab after Crease clears visibility in its own layout effect.
  // If a newly-opening Crease briefly hides visibility on frame 1, re-assert focus once visible
  // without stealing focus if the user has already moved to another interactive control.
  React.useLayoutEffect(() => {
    if (!focusRequest) return;
    const button = tabRefs.current[focusRequest.index];
    if (!button) return;

    const tryFocus = () => {
      if (document.activeElement === button) return true;
      button.focus({ preventScroll: true });
      return document.activeElement === button;
    };

    tryFocus();
    button.scrollIntoView({ block: "nearest", inline: "nearest" });

    let raf = 0;
    let remaining = 8;
    const ensure = () => {
      raf = 0;
      const active = document.activeElement;
      if (active !== button && (active === document.body || active === null)) {
        tryFocus();
      }
      remaining -= 1;
      if (remaining > 0) {
        const crease = button.closest<HTMLElement>('[data-fold-primitive="crease"]');
        const angle = crease?.dataset.foldAngle;
        const hidden = crease ? getComputedStyle(crease).visibility === "hidden" : false;
        if (hidden || (angle !== undefined && angle !== "0" && angle !== "0.0")) {
          raf = requestAnimationFrame(ensure);
        }
      }
    };
    raf = requestAnimationFrame(ensure);
    return () => cancelAnimationFrame(raf);
  }, [focusRequest]);

  const tabStopIndex = React.useMemo(() => {
    if (isSearching) {
      if (visibleIndices.includes(selected)) return selected;
      return visibleIndices[0] ?? -1;
    }
    if (!openGroupId) return -1;
    const openGroup = visibleGroups.find((g) => g.id === openGroupId);
    if (!openGroup || openGroup.entries.length === 0) return -1;
    if (openGroup.entries.some((entry) => entry.index === selected)) return selected;
    return openGroup.entries[0].index;
  }, [isSearching, openGroupId, selected, visibleGroups, visibleIndices]);

  function clearSearch() {
    setQuery("");
    if (activeEntry) setOpenGroupId(activeEntry.groupId);
    searchRef.current?.focus({ preventScroll: true });
  }

  function handleSelect(index: number, opts?: { replaceHistory?: boolean; focusTab?: boolean; closeMobile?: boolean }) {
    const target = entries[index];
    if (!target) return;
    prevSelectedGroupRef.current = target.groupId;
    setOpenGroupId(target.groupId);
    if (opts?.focusTab) {
      requestTabFocus(index);
    }
    onPick(index, { replaceHistory: opts?.replaceHistory });
    if (opts?.closeMobile && !wide) {
      setMobileOpen(false);
    }
  }

  function handleListKeyDown(event: React.KeyboardEvent, fromIndex: number) {
    if (event.key === "Escape") {
      if (isSearching) {
        event.preventDefault();
        clearSearch();
      } else if (!wide && mobileOpen) {
        event.preventDefault();
        setMobileOpen(false);
        mobileTriggerRef.current?.focus({ preventScroll: true });
      }
      return;
    }

    const target = nextIndexForKey(visibleIndices, fromIndex, event.key);
    if (target === undefined) return;
    event.preventDefault();
    handleSelect(target, { replaceHistory: true, focusTab: true });
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (query.length > 0) {
        event.preventDefault();
        clearSearch();
      } else if (!wide && mobileOpen) {
        event.preventDefault();
        setMobileOpen(false);
        mobileTriggerRef.current?.focus({ preventScroll: true });
      }
      return;
    }

    if (event.key === "ArrowDown" && visibleIndices.length > 0) {
      event.preventDefault();
      const targetIndex = !isSearching && tabStopIndex >= 0 ? tabStopIndex : visibleIndices[0];
      const entry = entries[targetIndex];
      if (entry) {
        setOpenGroupId(entry.groupId);
        requestTabFocus(targetIndex);
      }
      return;
    }

    if (event.key === "Enter" && visibleIndices.length > 0) {
      event.preventDefault();
      handleSelect(visibleIndices[0], { focusTab: wide, closeMobile: !wide });
    }
  }

  const indexContent = (
    <div className="d-index-body">
      <div className="d-search">
        <div className="d-search-row">
          <FoldField label="Filter components" className="d-search-field">
            {(ariaProps) => (
              <input
                {...ariaProps}
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Filter components"
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </FoldField>
          <Crease
            mode="hinge"
            edge="right"
            open={query.length > 0}
            creaseOpacity={0}
            className="d-search-clear-wrap"
          >
            <FoldButton
              variant="ghost"
              size="sm"
              className="d-search-clear"
              aria-label="Clear search"
              onClick={clearSearch}
            >
              Clear
            </FoldButton>
          </Crease>
        </div>

        <p role="status" aria-live="polite" aria-atomic="true" className="d-search-status sr-only">
          {statusText}
        </p>

        {isSearching && matchedCount > 0 && (
          <p className="d-index-count" aria-hidden="true">
            {matchedCount === 1 ? "1 match" : `${matchedCount} matches`}
          </p>
        )}
      </div>

      <Crease mode="hinge" edge="top" open={isEmpty} creaseOpacity={0} className="d-index-empty-wrap">
        <div className="d-index-empty">
          <p className="d-index-empty-text">No components match &ldquo;{trimmedQuery}&rdquo;.</p>
          <FoldButton
            variant="secondary"
            size="sm"
            className="d-index-empty-clear"
            onClick={clearSearch}
          >
            Clear search
          </FoldButton>
        </div>
      </Crease>

      {visibleGroups.length > 0 && (
        <div className="d-index-groups" data-searching={isSearching ? "true" : undefined}>
          {visibleGroups.map((group) => {
            const isOpen = isSearching || openGroupId === group.id;
            const hasSelected = activeEntry?.groupId === group.id;
            const panelId = `d-group-panel-${group.id}`;
            return (
              <div
                key={group.id}
                className="d-group"
                data-open={isOpen ? "true" : "false"}
                data-active-group={hasSelected ? "true" : undefined}
              >
                <FoldButton
                  variant="ghost"
                  size="sm"
                  className="d-group-toggle"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  style={{ "--fold-flap": group.tint } as React.CSSProperties}
                  onClick={() => {
                    if (isSearching) return;
                    setOpenGroupId((was) => (was === group.id ? null : group.id));
                  }}
                >
                  <span className="d-group-name">{group.name}</span>
                  <span className="d-group-meta">
                    <span className="d-group-count">{group.entries.length}</span>
                    <span
                      className="d-group-crease"
                      data-open={isOpen ? "true" : "false"}
                      aria-hidden="true"
                    />
                  </span>
                </FoldButton>

                <Crease
                  mode="hinge"
                  edge="top"
                  open={isOpen}
                  creaseOpacity={0}
                  className="d-group-drawer"
                >
                  <div
                    id={panelId}
                    role="tablist"
                    aria-label={`${group.name} components`}
                    aria-orientation="vertical"
                    className="d-group-list"
                  >
                    {group.entries.map((entry) => {
                      const isSelected = entry.index === selected;
                      return (
                        <button
                          key={entry.id}
                          ref={(el) => {
                            tabRefs.current[entry.index] = el;
                          }}
                          type="button"
                          role="tab"
                          id={`t-${entry.id}`}
                          aria-selected={isSelected}
                          aria-controls="stage"
                          tabIndex={entry.index === tabStopIndex ? 0 : -1}
                          className="d-item d-m"
                          onPointerEnter={() => onPreload(entry)}
                          onFocus={() => onPreload(entry)}
                          onPointerDown={() => onPreload(entry)}
                          onKeyDown={(event) => handleListKeyDown(event, entry.index)}
                          onClick={() => handleSelect(entry.index, { closeMobile: true })}
                        >
                          {entry.name}
                        </button>
                      );
                    })}
                  </div>
                </Crease>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="d-index" data-mobile-open={!wide && mobileOpen ? "true" : "false"}>
      <FoldButton
        ref={mobileTriggerRef}
        variant="secondary"
        className="d-picker-bar"
        aria-expanded={mobileOpen}
        aria-controls="d-index-sheet"
        style={{ "--fold-flap": activeEntry?.tint ?? "#a5c8d1" } as React.CSSProperties}
        onClick={() => setMobileOpen((was) => !was)}
      >
        <span className="d-picker-current">
          <span className="d-picker-group">{activeEntry?.groupName}</span>
          <span className="d-picker-name d-m">{activeEntry?.name}</span>
        </span>
        <span className="d-picker-meta">
          <span>{mobileOpen ? "Close" : `All ${entries.length}`}</span>
          <span
            className="d-group-crease"
            data-open={mobileOpen ? "true" : "false"}
            aria-hidden="true"
          />
        </span>
      </FoldButton>

      <Crease
        key={wide ? "wide" : "narrow"}
        mode="hinge"
        edge="top"
        open={wide || mobileOpen}
        creaseOpacity={0}
        className="d-index-sheet-wrap"
      >
        <div id="d-index-sheet" className="d-index-sheet">
          {indexContent}
        </div>
      </Crease>
    </div>
  );
}
