/** Folding as the page scrolls: where on the way a drawing is, read from its place in the view. */

/**
 * The scroll positions a fold begins and ends at. `top` is the track's distance from the start of
 * the scrolled content, `view` the height people see, `max` the furthest the content scrolls. A
 * `pinned` track that is clearly taller than the view lasts while it passes; anything else folds on
 * its way up to the middle of the view.
 */
export function scrollSpan(top: number, height: number, view: number, max: number, pinned = false): [number, number] {
  let [from, to] = [top, top + height - view];
  if (!pinned || height < view * 1.25) {
    to = top + height / 2 - view / 2;
    from = to - view / 2 + Math.min(height / 2, view / 4);
  }
  const least = (to - from) / 2;
  // Near either end the page cannot scroll the whole way, and the fold is still finished in time.
  if (to > max) [from, to] = [Math.min(from, max - least), max];
  if (from < 0) [from, to] = [0, Math.min(max, Math.max(to, least))];
  return [from, to];
}

/** The closest ancestor that matches, looking out of shadow roots too. */
export function enclosing(el: Element, selector: string): Element | undefined {
  try {
    for (let at: Element | undefined = el; at; ) {
      const found = at.closest(selector);
      if (found) return found;
      at = (at.getRootNode() as ShadowRoot).host;
    }
  } catch {
    // Not a selector.
  }
  return undefined;
}

const parentOf = (el: Element) => el.assignedSlot ?? el.parentElement ?? (el.getRootNode() as ShadowRoot).host;

function scrollerOf(el: Element) {
  const page = document.scrollingElement ?? document.documentElement;
  for (let at = parentOf(el); at && at !== page && at !== document.body; at = parentOf(at)) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight) return at;
  }
  return page;
}

/** How far along its way `canvas`, or the ancestor `within` names, has been scrolled: 0 to 1. */
export function scrolled(canvas: Element, within?: string) {
  const track = (within && enclosing(canvas, within)) || canvas;
  const scroller = scrollerOf(track);
  const page = scroller === document.scrollingElement || scroller === document.documentElement;
  const box = track.getBoundingClientRect();
  const view = scroller.clientHeight;
  const at = scroller.scrollTop;
  const top = at + box.top - (page ? 0 : scroller.getBoundingClientRect().top + scroller.clientTop);
  const [from, to] = scrollSpan(top, box.height, view, scroller.scrollHeight - view, track !== canvas);
  return to <= from ? 1 : Math.min(1, Math.max(0, (at - from) / (to - from)));
}

/** Calls `change` whenever the canvas may have moved in the view. Returns the way to stop. */
export function watchScroll(change: () => void) {
  // Scrolling inside an element does not bubble, but is seen on the way down.
  const how = { capture: true, passive: true };
  document.addEventListener("scroll", change, how);
  addEventListener("resize", change);
  const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(change);
  observer?.observe(document.documentElement);
  return () => {
    document.removeEventListener("scroll", change, how);
    removeEventListener("resize", change);
    observer?.disconnect();
  };
}
