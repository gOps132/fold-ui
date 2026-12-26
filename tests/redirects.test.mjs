import test from "node:test";
import assert from "node:assert/strict";
import config from "../next.config.ts";

test("/sdk now lives at /, so old links keep working", async () => {
  // A browser carries the #component hash across a redirect by itself.
  const rules = await config.redirects();
  assert.deepEqual(rules.find((rule) => rule.source === "/sdk"), { source: "/sdk", destination: "/", permanent: true });
});

test("/playground/editor redirects permanently to /playground", async () => {
  const rules = await config.redirects();
  assert.deepEqual(rules.find((rule) => rule.source === "/playground/editor"), {
    source: "/playground/editor",
    destination: "/playground",
    permanent: true,
  });
});
