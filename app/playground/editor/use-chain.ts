"use client";

import * as React from "react";
import type { ChainOptions, CompiledChain } from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import type { OrigamiTarget } from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import { chainLater, chainNow, flatChain } from "@/registry/fold-ui/lib/fold-ui/origami/solver";

/** Everything a chain is made from. A new object works it out again. */
export type ChainWork = { targets: OrigamiTarget[]; options: ChainOptions };

/**
 * The chain to show, without ever holding up the page. While it is worked out in the background,
 * `chain` is the one from before, or flat sheets (`blank`) when that one had other stops.
 */
export function useChain(work: ChainWork | null) {
  const now = React.useMemo(() => (work ? chainNow(work.targets, work.options) : undefined), [work]);
  const [late, setLate] = React.useState<{ work: ChainWork; chain: CompiledChain }>();
  React.useEffect(() => {
    if (work && !now) return chainLater(work.targets, work.options, (chain) => setLate({ work, chain }));
  }, [work, now]);

  const chain = now ?? (late?.work === work ? late?.chain : undefined);
  const [last, setLast] = React.useState(chain);
  if (chain && chain !== last) setLast(chain);

  const kept = last?.maxProgress === (work ? work.targets.length - 1 : 0) ? last : undefined;
  const flat = React.useMemo(
    () => (work && !chain && !kept ? flatChain(work.targets, work.options) : undefined),
    [work, chain, kept],
  );
  if (!work) return { chain: null, ready: true, blank: false };
  return { chain: chain ?? kept ?? flat!, ready: !!chain, blank: !chain && !kept };
}
