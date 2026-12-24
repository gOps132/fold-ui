"use client";

import { FoldCheckbox } from "@/registry/fold-ui/fold-checkbox/fold-checkbox";

const PAPERS = [["Kozo", "Long fibre, strong"], ["Gampi", "Thin, with a sheen"], ["Mitsumata", "Soft, takes ink well"]];

export default function Demo() {
  return (
    <fieldset className="grid gap-5">
      <legend className="sr-only">Papers in the sample pack</legend>
      {PAPERS.map(([name, detail], i) => (
        <FoldCheckbox grain={0} key={name} name="paper" value={name.toLowerCase()} label={<b className="d-m font-medium">{name}</b>} detail={detail} defaultChecked={i === 0} />
      ))}
    </fieldset>
  );
}
