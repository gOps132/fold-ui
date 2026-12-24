"use client";

import { useState } from "react";

import { FoldCalendar } from "@/registry/fold-ui/fold-calendar/fold-calendar";

export default function Demo() {
  // Nothing is picked until the visitor picks, so today stands in for it.
  const [day, setDay] = useState(() => new Date());
  return <FoldCalendar value={day} onValueChange={setDay} grain={0} />;
}
