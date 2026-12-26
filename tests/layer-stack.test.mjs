// A layer opened inside a modal paints above that modal. Same scenes as /fixtures/nesting.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, focus, key, render, wait, React } from "./helpers/dom.mjs";
const { Nesting } = await import("@/app/fixtures/nesting/nesting");

afterEach(cleanup);
const $ = (selector) => document.querySelector(selector);

// jsdom loads no stylesheet: an inline z-index wins, otherwise both the modal
// overlays and these layers sit at 60 in fold-foundation.css.
const z = (el) => Number(el.style.zIndex || 60);

const LAYERS = {
  popover: { trigger: "[data-inner-trigger]", open: click, layer: '[data-slot="popover-panel"]' },
  "date-picker": { trigger: '[data-inner] [data-slot="date-picker-trigger"]', open: click, layer: '[data-slot="popover-panel"]' },
  combobox: { trigger: '[data-inner] input[role="combobox"]', open: (el) => key(el, "ArrowDown"), layer: '[data-slot="combobox-panel"]' },
  menubar: { trigger: '[data-inner] [data-slot="menubar-trigger"]', open: (el) => key(el, "Enter"), layer: '.fold-menubar-list[data-open="true"]' },
  "context-menu": { trigger: "[data-inner-trigger]", open: (el) => key(el, "F10", { shiftKey: true }), layer: '.fold-ctx-list[data-open="true"], .fold-ctx-list:not([inert])' },
};

for (const [outer, overlay] of [["alert-dialog", ".fold-alert-dialog-overlay"], ["command-dialog", ".fold-command-dialog-overlay"]]) {
  for (const [inner, spec] of Object.entries(LAYERS)) {
    test(`${inner} inside ${outer} is stacked above it`, async () => {
      await render(React.createElement(Nesting, { outer, inner }));
      await click($("[data-outer-trigger]"));
      await wait(30);
      await focus($(spec.trigger));
      await spec.open($(spec.trigger));
      await wait(60);
      assert.ok($(spec.layer), "the layer opened");
      assert.ok(z($(spec.layer)) > z($(overlay)), `${z($(spec.layer))} is above ${z($(overlay))}`);
    });
  }
}
