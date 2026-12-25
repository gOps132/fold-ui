"use client";

import { FoldChart } from "@/registry/fold-ui/fold-chart/fold-chart";

const DATA = [
  { month: "Jan", sheets: 140, proofs: 92, target: 115 },
  { month: "Feb", sheets: 185, proofs: 124, target: 145 },
  { month: "Mar", sheets: 160, proofs: 138, target: 155 },
  { month: "Apr", sheets: 220, proofs: 170, target: 190 },
  { month: "May", sheets: 195, proofs: 152, target: 175 },
  { month: "Jun", sheets: 245, proofs: 198, target: 215 },
];

export default function Demo() {
  return (
    <FoldChart
      className="max-w-xl"
      title="Monthly press runs"
      description="Finished sheets, proofs, and target volume."
      categoryKey="month"
      categoryLabel="Month"
      defaultActiveIndex={3}
      data={DATA}
      series={[
        { key: "sheets", label: "Sheets", type: "bar" },
        { key: "proofs", label: "Proofs", type: "bar" },
        { key: "target", label: "Target", type: "line", color: "var(--fold-block-2)" },
      ]}
    />
  );
}
