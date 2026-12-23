/**
 * Turns markup typed by a visitor into one `<fold-origami>` that is safe to put on the page: only
 * paper and plain drawings get through, never scripts, event handlers or addresses elsewhere.
 */
const ELEMENTS = new Set([
  "fold-origami", "fold-step", "svg", "g", "defs", "symbol", "use", "title", "desc", "path", "rect", "circle",
  "ellipse", "line", "polyline", "polygon", "clippath", "mask", "marker", "lineargradient", "radialgradient", "stop",
]);

const keeps = ({ name, value }: Attr) =>
  !/^on/i.test(name) && (!/(^|:)href$/i.test(name) || value.trim().startsWith("#")) && !/url\(\s*['"]?(?!['"]?#)/i.test(value);

/** The first `<fold-origami>` in some markup, or nothing. */
export function parseMarkup(markup: string): Element | null {
  // A document of its own, where nothing runs or loads.
  const found = new DOMParser().parseFromString(markup, "text/html").querySelector("fold-origami");
  if (!found) return null;
  for (const el of [found, ...found.querySelectorAll("*")]) {
    if (!ELEMENTS.has(el.localName.toLowerCase())) el.remove();
    else for (const attribute of [...el.attributes]) if (!keeps(attribute)) el.removeAttributeNode(attribute);
  }
  return found;
}

/** Makes one element like another without replacing it, so its paper carries on from where it is. */
export function copyInto(from: Element, to: Element) {
  for (const { name } of [...to.attributes]) if (!from.hasAttribute(name)) to.removeAttribute(name);
  for (const { name, value } of from.attributes) if (to.getAttribute(name) !== value) to.setAttribute(name, value);
  to.replaceChildren(...[...from.childNodes].map((node) => document.importNode(node, true)));
}
