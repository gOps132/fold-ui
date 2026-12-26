import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, render, React } from "./helpers/dom.mjs";

const { FoldBadge, foldBadgeVariants } = await import("@/registry/fold-ui/fold-badge/fold-badge");

afterEach(cleanup);
const h = React.createElement;

test("renders a span badge with variant data attribute, ref, and className", async () => {
  const ref = React.createRef();
  const box = await render(
    h(FoldBadge, { ref, variant: "secondary", className: "extra-tag" }, "In print"),
  );
  const el = box.querySelector('[data-slot="badge"]');
  assert.equal(el.tagName, "SPAN");
  assert.equal(ref.current, el);
  assert.equal(el.getAttribute("data-variant"), "secondary");
  assert.ok(el.classList.contains("fold-badge"));
  assert.ok(el.classList.contains("extra-tag"));
  assert.equal(el.textContent, "In print");
});

test("supports all shadcn variants and exports foldBadgeVariants", async () => {
  for (const variant of ["default", "secondary", "destructive", "outline", "ghost", "link"]) {
    const cls = foldBadgeVariants({ variant });
    assert.ok(cls.includes("fold-badge"), `variant ${variant} includes fold-badge`);
    const box = await render(h(FoldBadge, { variant }, variant));
    const el = box.querySelector('[data-slot="badge"]');
    assert.equal(el.getAttribute("data-variant"), variant);
    await cleanup();
  }
});

test("asChild merges props, className, and ref onto a link child", async () => {
  const badgeRef = React.createRef();
  const linkRef = React.createRef();
  let clicked = 0;
  const box = await render(
    h(
      FoldBadge,
      { ref: badgeRef, variant: "outline", asChild: true, className: "badge-extra" },
      h(
        "a",
        {
          ref: linkRef,
          href: "#paper",
          className: "link-extra",
          onClick: (e) => {
            e.preventDefault();
            clicked += 1;
          },
        },
        "120 gsm",
      ),
    ),
  );
  const link = box.querySelector("a");
  assert.ok(link);
  assert.equal(badgeRef.current, link);
  assert.equal(linkRef.current, link);
  assert.equal(link.getAttribute("data-slot"), "badge");
  assert.equal(link.getAttribute("data-variant"), "outline");
  assert.ok(link.classList.contains("fold-badge"));
  assert.ok(link.classList.contains("badge-extra"));
  assert.ok(link.classList.contains("link-extra"));
  link.click();
  assert.equal(clicked, 1);
});
