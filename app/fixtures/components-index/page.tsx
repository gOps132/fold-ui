import type { Metadata } from "next";
import "@/app/paper.css";
import "@/app/_landing/landing.css";
import "@/app/_landing/stage.css";
import { ComponentsIndexFixture } from "./fixture";

// Test-only fixture with 70 temporary entries. Not linked from navigation and never indexed.
export const metadata: Metadata = {
  title: "Components index fixture (70 entries)",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ComponentsIndexFixture />;
}
