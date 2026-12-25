import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { cleanup, click, render, setReducedMotion, wait, React } from "./helpers/dom.mjs";
const {
  FoldPagination,
  FoldPaginationContent,
  FoldPaginationItem,
  FoldPaginationLink,
  FoldPaginationPrevious,
  FoldPaginationNext,
  FoldPaginationEllipsis,
} = await import("@/registry/fold-ui/fold-pagination/fold-pagination");

afterEach(async () => { await cleanup(); setReducedMotion(false); });
const h = React.createElement;

test("pagination renders nav landmark, aria-current page, ellipsis sr text, and supports button or anchor links", async () => {
  const navRef = React.createRef();
  const seen = [];
  function Demo() {
    const [page, setPage] = React.useState(2);
    return h(
      FoldPagination,
      { ref: navRef, className: "my-pg" },
      h(
        FoldPaginationContent,
        null,
        h(FoldPaginationItem, null, h(FoldPaginationPrevious, { disabled: page === 1, onClick: () => setPage(page - 1) })),
        h(FoldPaginationItem, null, h(FoldPaginationLink, { isActive: page === 1, onClick: () => { seen.push(1); setPage(1); } }, "1")),
        h(FoldPaginationItem, null, h(FoldPaginationLink, { isActive: page === 2, onClick: () => { seen.push(2); setPage(2); } }, "2")),
        h(FoldPaginationItem, null, h(FoldPaginationEllipsis)),
        h(FoldPaginationItem, null, h(FoldPaginationLink, { href: "#page-5" }, "5")),
        h(FoldPaginationItem, null, h(FoldPaginationNext, { onClick: () => setPage(page + 1) })),
      ),
    );
  }

  const box = await render(h(Demo));
  const nav = box.querySelector('nav[aria-label="pagination"]');
  assert.ok(nav);
  assert.equal(navRef.current, nav);
  assert.ok(nav.className.includes("my-pg"));
  assert.equal(box.querySelector('[aria-current="page"]').textContent.trim(), "2");
  assert.equal(box.querySelector('a[href="#page-5"]').tagName, "A");
  assert.ok(box.textContent.includes("More pages"));

  const page1Btn = [...box.querySelectorAll("button")].find((b) => b.textContent.trim() === "1");
  await click(page1Btn);
  assert.equal(box.querySelector('[aria-current="page"]').textContent.trim(), "1");
  const prevBtn = [...box.querySelectorAll("button")].find((b) => b.textContent.includes("Previous"));
  assert.equal(prevBtn.disabled, true);
  assert.deepEqual(seen, [1]);
});

test("disabled anchor link blocks clicks and sets aria-disabled", async () => {
  let clicked = false;
  const box = await render(
    h(
      FoldPagination,
      null,
      h(
        FoldPaginationContent,
        null,
        h(FoldPaginationItem, null, h(FoldPaginationPrevious, { href: "#prev", disabled: true, onClick: () => { clicked = true; } })),
      ),
    ),
  );
  const a = box.querySelector("a");
  assert.equal(a.getAttribute("aria-disabled"), "true");
  assert.equal(a.tabIndex, -1);
  await click(a);
  assert.equal(clicked, false);
});

test("active page tile turns its paper flap and cross-fades under reduced motion", async () => {
  function Switcher() {
    const [p, setP] = React.useState(1);
    return h(
      FoldPagination,
      null,
      h(
        FoldPaginationContent,
        null,
        h(FoldPaginationItem, null, h(FoldPaginationLink, { isActive: p === 1, onClick: () => setP(1) }, "1")),
        h(FoldPaginationItem, null, h(FoldPaginationLink, { isActive: p === 2, onClick: () => setP(2) }, "2")),
      ),
    );
  }
  const box = await render(h(Switcher));
  const [, btn2] = box.querySelectorAll("button");
  const [, flap2] = box.querySelectorAll("[data-fold-paper]");
  assert.ok(flap2.closest('[aria-hidden="true"]'));
  await click(btn2);
  await wait(400);
  assert.match(flap2.style.transform, /rotateY\(/);
  await cleanup();

  setReducedMotion(true);
  const reduced = await render(
    h(
      FoldPagination,
      null,
      h(FoldPaginationContent, null, h(FoldPaginationItem, null, h(FoldPaginationLink, { isActive: true }, "1"))),
    ),
  );
  assert.doesNotMatch(reduced.innerHTML, /rotate/);
});
