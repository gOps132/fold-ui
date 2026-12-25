import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, flush, render, wait, React, window } from "./helpers/dom.mjs";

const {
  FoldAvatar,
  FoldAvatarImage,
  FoldAvatarFallback,
  FoldAvatarBadge,
  FoldAvatarGroup,
  FoldAvatarGroupCount,
} = await import("@/registry/fold-ui/fold-avatar/fold-avatar");

afterEach(cleanup);
const h = React.createElement;

test("renders fallback when no image is provided and passes ref and className", async () => {
  const ref = React.createRef();
  const box = await render(
    h(
      FoldAvatar,
      { ref, size: "lg", className: "custom-avatar" },
      h(FoldAvatarFallback, null, "KM"),
    ),
  );
  const root = box.querySelector('[data-slot="avatar"]');
  assert.equal(ref.current, root);
  assert.ok(root.classList.contains("custom-avatar"));
  assert.equal(root.getAttribute("data-size"), "lg");
  assert.equal(box.querySelector('[data-slot="avatar-fallback"]').textContent, "KM");
});

test("swaps from fallback to image once the image loads, and returns to fallback on error", async () => {
  const statuses = [];
  const box = await render(
    h(
      FoldAvatar,
      null,
      h(FoldAvatarImage, {
        src: "/portrait.png",
        alt: "Kana Mori",
        onLoadingStatusChange: (s) => statuses.push(s),
      }),
      h(FoldAvatarFallback, null, "KM"),
    ),
  );

  // While loading, fallback is visible and image is hidden from assistive tech.
  assert.ok(box.querySelector('[data-slot="avatar-fallback"]'));
  const img = box.querySelector('img[data-slot="avatar-image"]');
  assert.ok(img);
  assert.equal(img.getAttribute("aria-hidden"), "true");

  // Image loads -> fallback hides, image becomes visible with alt.
  await flush(() => {
    img.dispatchEvent(new window.Event("load"));
  });
  assert.equal(box.querySelector('[data-slot="avatar-fallback"]'), null);
  assert.equal(img.getAttribute("aria-hidden"), null);
  assert.equal(img.getAttribute("alt"), "Kana Mori");
  assert.ok(statuses.includes("loaded"));

  // Image errors -> image removed, fallback returns.
  await flush(() => {
    img.dispatchEvent(new window.Event("error"));
  });
  assert.equal(box.querySelector('img[data-slot="avatar-image"]'), null);
  assert.equal(box.querySelector('[data-slot="avatar-fallback"]').textContent, "KM");
  assert.equal(statuses.at(-1), "error");
});

test("delayMs defers rendering the fallback until the delay elapses", async () => {
  const box = await render(
    h(
      FoldAvatar,
      null,
      h(FoldAvatarImage, { src: "/slow.png", alt: "Slow" }),
      h(FoldAvatarFallback, { delayMs: 40 }, "SL"),
    ),
  );
  assert.equal(box.querySelector('[data-slot="avatar-fallback"]'), null);
  await wait(60);
  assert.equal(box.querySelector('[data-slot="avatar-fallback"]').textContent, "SL");
});

test("renders badge, group, and group count with semantic roles", async () => {
  const box = await render(
    h(
      FoldAvatarGroup,
      { "aria-label": "Editors" },
      h(
        FoldAvatar,
        { size: "sm" },
        h(FoldAvatarFallback, null, "KM"),
        h(FoldAvatarBadge, { "aria-label": "Online" }),
      ),
      h(FoldAvatar, { size: "sm" }, h(FoldAvatarFallback, null, "RT")),
      h(FoldAvatarGroupCount, null, "+3"),
    ),
  );

  const group = box.querySelector('[data-slot="avatar-group"]');
  assert.equal(group.getAttribute("role"), "group");
  assert.equal(group.getAttribute("aria-label"), "Editors");
  const badge = box.querySelector('[data-slot="avatar-badge"]');
  assert.equal(badge.getAttribute("aria-label"), "Online");
  const count = box.querySelector('[data-slot="avatar-group-count"]');
  assert.equal(count.textContent, "+3");
});
