import type { Metadata } from "next";
import { Fixtures } from "./fixtures";

// Test-only route for scripts/e2e-foundation.mjs. Not linked from any navigation, not indexed.
export const metadata: Metadata = {
  title: "Fold Foundation test fixtures",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Fixtures />;
}
