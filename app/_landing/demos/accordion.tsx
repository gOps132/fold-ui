"use client";

import { FoldAccordion } from "@/registry/fold-ui/fold-accordion/fold-accordion";

export default function Demo() {
  return (
    <FoldAccordion
      className="k-faq w-full max-w-xl"
      grain={0}
      defaultOpenId="side"
      items={[
        { id: "side", title: "Which side is the front?", pleats: [<p key="a" className="d-m">The smoother one.</p>, <p key="b">It dried pressed against the board.</p>] },
        { id: "print", title: "Can I print on it?", pleats: [<p key="a" className="d-m">Yes, on a flat feed.</p>, <p key="b">Test one sheet before you run the rest.</p>] },
        { id: "store", title: "How should I store it?", pleats: [<p key="a" className="d-m">Flat, dry and dark.</p>, <p key="b">Sunlight yellows it within a few months.</p>] },
      ]}
    />
  );
}
